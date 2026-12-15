package com.watersong.library;

import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Scanner da biblioteca. Roda em segundo plano (uma execução por vez) e é incremental:
 * arquivo com o mesmo tamanho e mtime do banco é pulado sem ler as tags.
 * Só grava caminhos relativos à pasta raiz.
 */
@Service
public class LibraryScanService {

    private static final Logger log = LoggerFactory.getLogger(LibraryScanService.class);
    private static final List<String> COVER_NAMES = List.of("folder", "cover", "front");
    private static final List<String> COVER_EXTENSIONS = List.of("jpg", "jpeg", "png");

    private final LibraryProperties properties;
    private final JdbcClient jdbc;
    private final TagReader tags;
    private final CoverThumbnails thumbnails;
    private final ExecutorService executor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "library-scan");
        t.setDaemon(true);
        return t;
    });
    private final AtomicReference<ScanRun> current = new AtomicReference<>();
    private volatile ScanStatusDto last = new ScanStatusDto(ScanStatusDto.IDLE, null, null, 0, 0, 0, 0, null);

    LibraryScanService(LibraryProperties properties, JdbcClient jdbc, TagReader tags, CoverThumbnails thumbnails) {
        this.properties = properties;
        this.jdbc = jdbc;
        this.tags = tags;
        this.thumbnails = thumbnails;
    }

    /** Inicia um scan em segundo plano; se já há um rodando, devolve o status dele. */
    public synchronized ScanStatusDto start() {
        if (current.get() == null) {
            ScanRun run = new ScanRun();
            current.set(run);
            executor.submit(() -> execute(run));
        }
        return status();
    }

    public ScanStatusDto status() {
        ScanRun run = current.get();
        return run != null ? run.snapshot() : last;
    }

    private void execute(ScanRun run) {
        try {
            new Scan(run).run();
            last = run.finish(ScanStatusDto.IDLE, null);
        } catch (Exception e) {
            log.error("Scan falhou", e);
            last = run.finish(ScanStatusDto.FAILED, e.getMessage() != null ? e.getMessage() : e.toString());
        } finally {
            current.set(null);
        }
    }

    /** Contadores de uma execução. */
    private static final class ScanRun {
        private final Instant startedAt = Instant.now();
        private volatile int seen;
        private volatile int processed;
        private volatile int skipped;
        private volatile int errors;
        private volatile String lastError;

        ScanStatusDto snapshot() {
            return new ScanStatusDto(ScanStatusDto.RUNNING, startedAt, null, seen, processed, skipped, errors, lastError);
        }

        ScanStatusDto finish(String state, String failure) {
            return new ScanStatusDto(state, startedAt, Instant.now(), seen, processed, skipped, errors,
                    failure != null ? failure : lastError);
        }

        void error(String message) {
            errors++;
            lastError = message;
        }
    }

    private record Known(long size, Instant mtime) {
    }

    private record AlbumRef(long id, boolean hasCover) {
    }

    private final class Scan {
        private final ScanRun run;
        private final Path root = properties.absoluteRoot();
        private final Map<String, Known> known = new HashMap<>();
        private final Map<String, Long> artists = new HashMap<>();
        private final Map<String, AlbumRef> albums = new HashMap<>();
        private final Set<Long> coveredAlbums = new HashSet<>();
        private final Map<Path, List<Path>> coverImagesByDir = new HashMap<>();

        Scan(ScanRun run) {
            this.run = run;
        }

        void run() throws IOException {
            if (!Files.isDirectory(root)) {
                throw new IOException("Pasta da biblioteca não existe: " + root);
            }
            jdbc.sql("SELECT rel_path, file_size, mtime FROM tracks").query(rs -> {
                known.put(rs.getString("rel_path"),
                        new Known(rs.getLong("file_size"), rs.getTimestamp("mtime").toInstant()));
            });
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
        }

        private void handle(Path file, BasicFileAttributes attrs) {
            run.seen++;
            String rel = root.relativize(file).toString().replace('\\', '/');
            Instant mtime = attrs.lastModifiedTime().toInstant().truncatedTo(ChronoUnit.MILLIS);
            Known before = known.get(rel);
            if (before != null && before.size() == attrs.size() && before.mtime().equals(mtime)) {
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

        private void store(String rel, Path file, long size, Instant mtime, AudioMetadata meta) {
            long artistId = artist(meta.artist());
            long albumArtistId = meta.albumArtist().equals(meta.artist()) ? artistId : artist(meta.albumArtist());
            AlbumRef album = album(meta.album(), albumArtistId, meta.year());

            jdbc.sql("""
                    INSERT INTO tracks (title, album_id, artist_id, track_no, disc_no, duration_ms, genre, year,
                                        rel_path, file_size, mtime, format, bitrate, sample_rate, bit_depth)
                    VALUES (:title, :album, :artist, :trackNo, :discNo, :duration, :genre, :year,
                            :rel, :size, :mtime, :format, :bitrate, :sampleRate, :bitDepth)
                    ON CONFLICT (rel_path) DO UPDATE SET
                        title = EXCLUDED.title, album_id = EXCLUDED.album_id, artist_id = EXCLUDED.artist_id,
                        track_no = EXCLUDED.track_no, disc_no = EXCLUDED.disc_no,
                        duration_ms = EXCLUDED.duration_ms, genre = EXCLUDED.genre, year = EXCLUDED.year,
                        file_size = EXCLUDED.file_size, mtime = EXCLUDED.mtime, format = EXCLUDED.format,
                        bitrate = EXCLUDED.bitrate, sample_rate = EXCLUDED.sample_rate,
                        bit_depth = EXCLUDED.bit_depth
                    """)
                    .param("title", meta.title()).param("album", album.id()).param("artist", artistId)
                    .param("trackNo", meta.trackNo()).param("discNo", meta.discNo())
                    .param("duration", meta.durationMs()).param("genre", meta.genre()).param("year", meta.year())
                    .param("rel", rel).param("size", size).param("mtime", Timestamp.from(mtime))
                    .param("format", meta.format()).param("bitrate", meta.bitrate())
                    .param("sampleRate", meta.sampleRate()).param("bitDepth", meta.bitDepth())
                    .update();

            if (!album.hasCover() && !coveredAlbums.contains(album.id())) {
                resolveCover(album, rel, file, meta);
            }
        }

        private long artist(String name) {
            return artists.computeIfAbsent(name, n -> jdbc.sql("""
                    INSERT INTO artists (name, sort_name, name_normalized)
                    VALUES (:n, regexp_replace(ws_normalize(:n), '^the ', ''), ws_normalize(:n))
                    ON CONFLICT (name_normalized) DO UPDATE SET name_normalized = EXCLUDED.name_normalized
                    RETURNING id
                    """).param("n", n).query(Long.class).single());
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
                            INSERT INTO albums (title, album_artist_id, year) VALUES (:t, :a, :y) RETURNING id
                            """).param("t", title).param("a", albumArtistId).param("y", year)
                            .query(Long.class).single(), false));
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
            jdbc.sql("UPDATE albums SET cover_path = :c WHERE id = :id")
                    .param("c", coverPath).param("id", album.id()).update();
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
}
