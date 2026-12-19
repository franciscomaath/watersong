package com.watersong.library;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Cadastro das pastas de música: adicionar (sem uma dentro da outra), remover com os dados lidos dela e
 * marcar como offline/online conforme a pasta exista. Pasta offline some do catálogo mas nada é apagado.
 */
@Service
public class RootsManager {

    private static final Logger log = LoggerFactory.getLogger(RootsManager.class);

    public record RootInfo(long id, String path, String label, boolean enabled, String status, String lastScanAt,
                           int trackCount, boolean scanning) {
    }

    private final JdbcClient jdbc;
    private final LibraryRoots roots;
    private final LibraryScanService scanService;
    private final CoverThumbnails thumbnails;
    private final SearchIndexVersion searchVersion;

    RootsManager(JdbcClient jdbc, LibraryRoots roots, LibraryScanService scanService, CoverThumbnails thumbnails,
            SearchIndexVersion searchVersion) {
        this.jdbc = jdbc;
        this.roots = roots;
        this.scanService = scanService;
        this.thumbnails = thumbnails;
        this.searchVersion = searchVersion;
    }

    public List<RootInfo> list() {
        refreshStatuses();
        Map<Long, Integer> counts = jdbc.sql("SELECT root_id, count(*) AS n FROM tracks GROUP BY root_id")
                .query((rs, n) -> Map.entry(rs.getLong("root_id"), rs.getInt("n"))).list().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
        return roots.all().stream().map(r -> new RootInfo(r.id(), r.path(), r.label(), r.enabled(), r.status(),
                isoOrNull(r.lastScanAt()), counts.getOrDefault(r.id(), 0), scanService.isScanning(r.id()))).toList();
    }

    /** ISO-8601 UTC, ou null enquanto a pasta não foi lida nenhuma vez. */
    static String isoOrNull(Long epochMillis) {
        return epochMillis == null || epochMillis <= 0 ? null : java.time.Instant.ofEpochMilli(epochMillis).toString();
    }

    public RootInfo get(long id) {
        return list().stream().filter(r -> r.id() == id).findFirst().orElseThrow(() -> notFound(id));
    }

    /**
     * Confere uma lista de pastas sem cadastrar nada (primeira execução): devolve o erro de cada índice com
     * problema (inexistente, repetida, uma dentro da outra ou já cadastrada).
     */
    public Map<Integer, String> check(List<String> rawPaths) {
        Map<Integer, String> errors = new java.util.LinkedHashMap<>();
        Map<Integer, Path> valid = new java.util.LinkedHashMap<>();
        for (int i = 0; i < rawPaths.size(); i++) {
            try {
                valid.put(i, canonical(rawPaths.get(i)));
            } catch (ResponseStatusException e) {
                errors.put(i, e.getReason());
            }
        }
        List<Integer> indexes = List.copyOf(valid.keySet());
        for (int a = 0; a < indexes.size(); a++) {
            String keyA = key(valid.get(indexes.get(a)));
            for (LibraryRoot other : roots.all()) {
                String keyO = key(Path.of(other.path()));
                if (keyO.equals(keyA) || isInside(keyA, keyO) || isInside(keyO, keyA)) {
                    errors.putIfAbsent(indexes.get(a), "Esta pasta coincide com outra já cadastrada: " + other.path());
                }
            }
            for (int b = a + 1; b < indexes.size(); b++) {
                String keyB = key(valid.get(indexes.get(b)));
                if (keyA.equals(keyB) || isInside(keyA, keyB) || isInside(keyB, keyA)) {
                    errors.putIfAbsent(indexes.get(b), "Esta pasta repete ou aninha outra da lista");
                }
            }
        }
        return errors;
    }

    /** Cadastra a pasta e já agenda a leitura. 400 se não existe, 409 se coincide ou aninha com outra. */
    public RootInfo add(String rawPath, String label) {
        Path real = canonical(rawPath);
        String key = key(real);
        for (LibraryRoot other : roots.all()) {
            Path otherPath = Path.of(other.path());
            String otherKey = key(otherPath);
            if (otherKey.equals(key)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Esta pasta já está na biblioteca");
            }
            if (isInside(key, otherKey)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Esta pasta está dentro de outra já adicionada: " + other.path());
            }
            if (isInside(otherKey, key)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Esta pasta contém outra já adicionada: " + other.path() + ". Remova a menor primeiro.");
            }
        }
        String name = label != null && !label.isBlank() ? label.trim()
                : real.getFileName() != null ? real.getFileName().toString() : real.toString();
        try {
            jdbc.sql("""
                    INSERT INTO library_roots (path, path_key, label, enabled, status)
                    VALUES (:path, :key, :label, 1, 'online')
                    """).param("path", real.toString()).param("key", key).param("label", name).update();
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Esta pasta já está na biblioteca");
        }
        long id = jdbc.sql("SELECT id FROM library_roots WHERE path_key = :key").param("key", key)
                .query(Long.class).single();
        searchVersion.bump();
        scanService.enqueueRoot(id);
        return get(id);
    }

    /** Remove a pasta e tudo que veio dela (faixas, álbuns e artistas sem faixa, capas). Favoritos ficam. */
    public void remove(long id) {
        roots.find(id).orElseThrow(() -> notFound(id));
        if (scanService.isScanning(id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A pasta está sendo lida agora; tente em instantes");
        }
        jdbc.sql("DELETE FROM library_roots WHERE id = :id").param("id", id).update();
        LibraryScanService.cleanupOrphans(jdbc, thumbnails);
        searchVersion.bump();
    }

    public void scan(long id) {
        roots.find(id).orElseThrow(() -> notFound(id));
        scanService.enqueueRoot(id);
    }

    /** Pastas que sumiram (pendrive, disco de rede) ficam offline; quando voltam, online. */
    public void refreshStatuses() {
        boolean changed = false;
        for (LibraryRoot root : roots.all()) {
            boolean exists = Files.isDirectory(Path.of(root.path()));
            String status = exists ? LibraryRoot.ONLINE : LibraryRoot.OFFLINE;
            if (!status.equals(root.status())) {
                roots.setStatus(root.id(), status);
                log.info("Pasta {} agora está {}", root.path(), status);
                changed = true;
            }
        }
        if (changed) {
            searchVersion.bump();
        }
    }

    private static Path canonical(String rawPath) {
        if (rawPath == null || rawPath.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o caminho da pasta");
        }
        try {
            Path path = Path.of(rawPath.trim());
            if (!path.isAbsolute()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O caminho da pasta deve ser absoluto");
            }
            if (!Files.isDirectory(path)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pasta não encontrada: " + rawPath);
            }
            return path.toRealPath();
        } catch (InvalidPathException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Caminho inválido");
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Não foi possível abrir a pasta: " + rawPath);
        }
    }

    /** Chave de comparação: minúsculas (o Windows não diferencia) e sem barra no fim. */
    static String key(Path path) {
        String text = path.toString().toLowerCase(Locale.ROOT);
        while (text.length() > 3 && (text.endsWith("\\") || text.endsWith("/"))) {
            text = text.substring(0, text.length() - 1);
        }
        return text;
    }

    /** {@code child} está dentro de {@code parent} (ambas já como chave). */
    static boolean isInside(String child, String parent) {
        if (child.equals(parent)) {
            return false;
        }
        String prefix = parent.endsWith("\\") || parent.endsWith("/") ? parent : parent + java.io.File.separator;
        return child.startsWith(prefix);
    }

    private static ResponseStatusException notFound(long id) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Pasta " + id + " não existe");
    }
}
