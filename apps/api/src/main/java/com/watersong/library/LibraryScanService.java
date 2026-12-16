package com.watersong.library;

import com.watersong.common.Text;
import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Scanner da biblioteca: várias pastas, uma por vez, em segundo plano. É incremental:
 * arquivo com o mesmo tamanho e mtime do banco é pulado sem ler as tags. Pasta inacessível
 * vira {@code offline} e nada é apagado; arquivo que sumiu de pasta online sai do catálogo.
 * Só grava caminhos relativos à pasta.
 */
@Service
public class LibraryScanService {

    private static final Logger log = LoggerFactory.getLogger(LibraryScanService.class);
    private static final List<String> COVER_NAMES = List.of("folder", "cover", "front");
    private static final List<String> COVER_EXTENSIONS = List.of("jpg", "jpeg", "png");

    private final LibraryRoots roots;
    private final JdbcClient jdbc;
    private final TagReader tags;
    private final CoverThumbnails thumbnails;
    private final SearchIndexVersion searchVersion;
    private final ExecutorService executor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "library-scan");
        t.setDaemon(true);
        return t;
    });
    private final Deque<Long> queue = new ArrayDeque<>();
    private ScanRun current;
    private volatile ScanStatusDto last = new ScanStatusDto(ScanStatusDto.IDLE, null, null, null, 0, 0, 0, 0, 0, null);

    LibraryScanService(LibraryRoots roots, JdbcClient jdbc, TagReader tags, CoverThumbnails thumbnails,
            SearchIndexVersion searchVersion) {
        this.roots = roots;
        this.jdbc = jdbc;
        this.tags = tags;
        this.thumbnails = thumbnails;
        this.searchVersion = searchVersion;
    }

    /** Lê todas as pastas habilitadas. Se já há uma leitura em andamento, devolve o status dela. */
    public synchronized ScanStatusDto start() {
        if (current == null) {
            roots.enabled().forEach(root -> queue.add(root.id()));
            launch();
        }
        return status();
    }

    /** Lê uma pasta. Se já há uma leitura em andamento, devolve o status dela. */
    public synchronized ScanStatusDto startRoot(long rootId) {
        if (current == null) {
            queue.add(rootId);
            launch();
        }
        return status();
    }

    /**
     * Pasta recém-cadastrada: lê já; se há leitura em andamento, entra na fila para ser lida em seguida.
     */
    public synchronized ScanStatusDto enqueueRoot(long rootId) {
        if (current == null) {
            return startRoot(rootId);
        }
        if (!queue.contains(rootId) && current.rootId != rootId) {
            queue.add(rootId);
        }
        return status();
    }

    public synchronized ScanStatusDto status() {
        return current != null ? current.snapshot() : last;
    }

    /** A pasta está sendo lida agora ou espera na fila. */
    public synchronized boolean isScanning(long rootId) {
        return current != null && (current.rootId == rootId || queue.contains(rootId));
    }

    private void launch() {
        if (queue.isEmpty()) {
            return;
        }
        ScanRun run = new ScanRun();
        current = run;
        executor.submit(() -> execute(run));
    }

    private void execute(ScanRun run) {
        String failure = null;
        while (true) {
            Long next;
            synchronized (this) {
                next = queue.poll();
                if (next == null) {
                    last = run.finish(failure == null ? ScanStatusDto.IDLE : ScanStatusDto.FAILED, failure);
                    current = null;
                    return;
                }
                run.rootId = next;
            }
            try {
                new Scan(run, next).run();
            } catch (Exception e) {
                log.error("Leitura da pasta {} falhou", next, e);
                failure = e.getMessage() != null ? e.getMessage() : e.toString();
            } finally {
                searchVersion.bump();
            }
        }
    }

    /** Contadores de uma execução (todas as pastas da fila). */
    private static final class ScanRun {
        private final Instant startedAt = Instant.now();
        private volatile long rootId = -1;
        private volatile int seen;
        private volatile int processed;
        private volatile int skipped;
        private volatile int removed;
        private volatile int errors;
        private volatile String lastError;

        ScanStatusDto snapshot() {
            return new ScanStatusDto(ScanStatusDto.RUNNING, rootId < 0 ? null : rootId, startedAt, null, seen,
                    processed, skipped, removed, errors, lastError);
        }

        ScanStatusDto finish(String state, String failure) {
            return new ScanStatusDto(state, null, startedAt, Instant.now(), seen, processed, skipped, removed,
                    errors, failure != null ? failure : lastError);
        }

        void error(String message) {
            errors++;
            lastError = message;
        }
    }

    private record Known(long id, long size, long mtime) {
    }

    private record AlbumRef(long id, boolean hasCover) {
    }

    private final class Scan {
        private final ScanRun run;
        private final long rootId;
        private Path root;
        private final Map<String, Known> known = new HashMap<>();
        private final Set<String> seenPaths = new HashSet<>();
        private final Map<String, Long> artists = new HashMap<>();
        private final Map<String, AlbumRef> albums = new HashMap<>();
        private final Set<Long> coveredAlbums = new HashSet<>();
        private final Map<Path, List<Path>> coverImagesByDir = new HashMap<>();

        Scan(ScanRun run, long rootId) {
            this.run = run;
            this.rootId = rootId;
        }

        void run() {
            LibraryRoot entry = roots.find(rootId).orElse(null);
            if (entry == null) {
                return; // a pasta foi removida enquanto esperava na fila
            }
            root = Path.of(entry.path()).toAbsolutePath().normalize();
            if (!Files.isDirectory(root)) {
                log.warn("Pasta {} inacessível: marcada como offline", root);
                roots.setStatus(rootId, LibraryRoot.OFFLINE);
                return; // nada é apagado
            }
            roots.setStatus(rootId, LibraryRoot.ONLINE);
            jdbc.sql("SELECT id, rel_path, file_size, mtime FROM tracks WHERE root_id = :r").param("r", rootId)
                    .query(rs -> {
                        known.put(rs.getString("rel_path"),
                                new Known(rs.getLong("id"), rs.getLong("file_size"), rs.getLong("mtime")));
                    });
            try {
                Files.walkFileTree(root, new SimpleFileVisitor<>() {
                    @Override
                    public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) {
                        if (attrs.isRegularFile() && TagReader.isSupported(file)) {
                            handle(file, attrs);
                        }
                        return FileVisitResult.CONTINUE;
                    }

                    @Override
                    public FileVisitResult visitFileFailed(Path file, IOException exc) {
                        run.error("Não foi possível acessar " + root.relativize(file) + ": " + exc.getMessage());
                        return FileVisitResult.CONTINUE;
                    }
                });
            } catch (IOException e) {
                run.error("Erro lendo a pasta " + root + ": " + e.getMessage());
                if (!Files.isDirectory(root)) {
                    roots.setStatus(rootId, LibraryRoot.OFFLINE);
                    return;
                }
            }
            removeVanished();
            roots.touchScan(rootId, System.currentTimeMillis());
        }

        private void handle(Path file, BasicFileAttributes attrs) {
            run.seen++;
            String rel = root.relativize(file).toString().replace('\\', '/');
            seenPaths.add(rel);
            long mtime = attrs.lastModifiedTime().toMillis();
            Known before = known.get(rel);
            if (before != null && before.size() == attrs.size() && before.mtime() == mtime) {
                run.skipped++;
                return;
            }
            try {
                AudioMetadata meta = tags.read(file);
                store(rel, file, attrs.size(), mtime, meta);
                run.processed++;
            } catch (Exception e) {
                log.warn("Erro lendo {}: {}", rel, e.toString());
                run.error(rel + ": " + e.getMessage());
            }
        }

        /** Arquivos que estavam no catálogo e não existem mais (a pasta está online). */
        private void removeVanished() {
            boolean removedAny = false;
            for (Map.Entry<String, Known> entry : known.entrySet()) {
                if (seenPaths.contains(entry.getKey()) || Files.exists(root.resolve(entry.getKey()))) {
                    continue; // visto agora, ou só ilegível neste momento
                }
                long id = entry.getValue().id();
                jdbc.sql("DELETE FROM track_fts WHERE rowid = :id").param("id", id).update();
                jdbc.sql("DELETE FROM tracks WHERE id = :id").param("id", id).update();
                run.removed++;
                removedAny = true;
            }
            if (removedAny) {
                cleanupOrphans(jdbc, thumbnails);
            }
        }

        private void store(String rel, Path file, long size, long mtime, AudioMetadata meta) {
            long artistId = artist(meta.artist());
            long albumArtistId = meta.albumArtist().equals(meta.artist()) ? artistId : artist(meta.albumArtist());
            AlbumRef album = album(meta.album(), albumArtistId, meta.year());

            long trackId = jdbc.sql("""
                    INSERT INTO tracks (root_id, rel_path, title, title_normalized, album_id, artist_id, track_no,
                                        disc_no, duration_ms, genre, year, file_size, mtime, format, bitrate,
                                        sample_rate, bit_depth, track_key)
                    VALUES (:root, :rel, :title, :titleNorm, :album, :artist, :trackNo, :discNo, :duration, :genre,
                            :year, :size, :mtime, :format, :bitrate, :sampleRate, :bitDepth, :key)
                    ON CONFLICT (root_id, rel_path) DO UPDATE SET
                        title = excluded.title, title_normalized = excluded.title_normalized,
                        album_id = excluded.album_id, artist_id = excluded.artist_id,
                        track_no = excluded.track_no, disc_no = excluded.disc_no,
                        duration_ms = excluded.duration_ms, genre = excluded.genre, year = excluded.year,
                        file_size = excluded.file_size, mtime = excluded.mtime, format = excluded.format,
                        bitrate = excluded.bitrate, sample_rate = excluded.sample_rate,
                        bit_depth = excluded.bit_depth, track_key = excluded.track_key
                    RETURNING id
                    """)
                    .param("root", rootId).param("rel", rel)
                    .param("title", meta.title()).param("titleNorm", Text.fold(meta.title()))
                    .param("album", album.id()).param("artist", artistId)
                    .param("trackNo", meta.trackNo()).param("discNo", meta.discNo())
                    .param("duration", meta.durationMs()).param("genre", meta.genre()).param("year", meta.year())
                    .param("size", size).param("mtime", mtime)
                    .param("format", meta.format()).param("bitrate", meta.bitrate())
                    .param("sampleRate", meta.sampleRate()).param("bitDepth", meta.bitDepth())
                    .param("key", TrackKey.of(meta.artist(), meta.title()))
                    .query(Long.class).single();

            jdbc.sql("DELETE FROM track_fts WHERE rowid = :id").param("id", trackId).update();
            jdbc.sql("""
                    INSERT INTO track_fts (rowid, title, artist, album, genre)
                    VALUES (:id, :title, :artist, :album, :genre)
                    """).param("id", trackId).param("title", meta.title()).param("artist", meta.artist())
                    .param("album", meta.album()).param("genre", meta.genre() == null ? "" : meta.genre()).update();

            if (!album.hasCover() && !coveredAlbums.contains(album.id())) {
                resolveCover(album, rel, file, meta);
            }
        }

        private long artist(String name) {
            return artists.computeIfAbsent(name, n -> jdbc.sql("""
                    INSERT INTO artists (name, sort_name, name_normalized) VALUES (:n, :sort, :norm)
                    ON CONFLICT (name_normalized) DO UPDATE SET name_normalized = excluded.name_normalized
                    RETURNING id
                    """).param("n", n).param("sort", Text.sortKey(n)).param("norm", Text.fold(n))
                    .query(Long.class).single());
        }

        private AlbumRef album(String title, long albumArtistId, Integer year) {
            String key = albumArtistId + "\u0000" + title;
            AlbumRef cached = albums.get(key);
            if (cached != null) {
                return cached;
            }
            AlbumRef ref = jdbc.sql("SELECT id, cover_path FROM albums WHERE title = :t AND album_artist_id = :a ORDER BY id LIMIT 1")
                    .param("t", title).param("a", albumArtistId)
                    .query((rs, n) -> new AlbumRef(rs.getLong("id"), rs.getString("cover_path") != null))
                    .optional()
                    .orElseGet(() -> new AlbumRef(jdbc.sql("""
                            INSERT INTO albums (title, title_normalized, album_artist_id, year)
                            VALUES (:t, :norm, :a, :y) RETURNING id
                            """).param("t", title).param("norm", Text.fold(title)).param("a", albumArtistId)
                            .param("y", year).query(Long.class).single(), false));
            if (year != null) {
                jdbc.sql("UPDATE albums SET year = :y WHERE id = :id AND year IS NULL")
                        .param("y", year).param("id", ref.id()).update();
            }
            albums.put(key, ref);
            return ref;
        }

        /** Capa embutida primeiro; senão folder/cover/front na pasta do arquivo. */
        private void resolveCover(AlbumRef album, String rel, Path file, AudioMetadata meta) {
            try {
                if (meta.embeddedCover() != null && meta.embeddedCover().length > 0) {
                    try {
                        thumbnails.generate(album.id(), meta.embeddedCover());
                        setCover(album, rel);
                        return;
                    } catch (IOException e) {
                        log.warn("Capa embutida ilegível em {}: {}", rel, e.getMessage());
                    }
                }
                Path image = folderCover(file.getParent());
                if (image != null) {
                    thumbnails.generate(album.id(), Files.readAllBytes(image));
                    setCover(album, root.relativize(image).toString().replace('\\', '/'));
                }
            } catch (IOException e) {
                log.warn("Capa não gerada para {}: {}", rel, e.getMessage());
            }
        }

        private void setCover(AlbumRef album, String coverPath) {
            jdbc.sql("UPDATE albums SET cover_path = :c, cover_root_id = :r WHERE id = :id")
                    .param("c", coverPath).param("r", rootId).param("id", album.id()).update();
            coveredAlbums.add(album.id());
        }

        private Path folderCover(Path dir) throws IOException {
            List<Path> images = coverImagesByDir.get(dir);
            if (images == null) {
                try (var list = Files.list(dir)) {
                    images = list.filter(Files::isRegularFile).toList();
                }
                coverImagesByDir.put(dir, images);
            }
            for (String name : COVER_NAMES) {
                for (Path candidate : images) {
                    String file = candidate.getFileName().toString().toLowerCase(Locale.ROOT);
                    for (String ext : COVER_EXTENSIONS) {
                        if (file.equals(name + "." + ext)) {
                            return candidate;
                        }
                    }
                }
            }
            return null;
        }
    }

    /** Remove álbuns e artistas que ficaram sem faixas (e as miniaturas dos álbuns). */
    static void cleanupOrphans(JdbcClient jdbc, CoverThumbnails thumbnails) {
        List<Long> orphanAlbums = jdbc.sql("SELECT id FROM albums WHERE id NOT IN (SELECT album_id FROM tracks)")
                .query(Long.class).list();
        for (Long id : orphanAlbums) {
            jdbc.sql("DELETE FROM albums WHERE id = :id").param("id", id).update();
            thumbnails.delete(id);
        }
        jdbc.sql("""
                DELETE FROM artists WHERE id NOT IN (SELECT artist_id FROM tracks)
                  AND id NOT IN (SELECT album_artist_id FROM albums)
                """).update();
    }
}
