package com.watersong.library;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Entrega a miniatura de uma capa; se o cache foi apagado, regenera a partir da origem. */
@Service
class CoverService {

    private final JdbcClient jdbc;
    private final CoverThumbnails thumbnails;
    private final TagReader tags;

    CoverService(JdbcClient jdbc, CoverThumbnails thumbnails, TagReader tags) {
        this.jdbc = jdbc;
        this.thumbnails = thumbnails;
        this.tags = tags;
    }

    Optional<Path> find(long albumId, int size) {
        record Source(String rootPath, String coverPath) {
        }
        Optional<Source> source0 = jdbc.sql("""
                SELECT r.path AS root_path, a.cover_path
                FROM albums a LEFT JOIN library_roots r ON r.id = a.cover_root_id
                WHERE a.id = :id AND a.cover_path IS NOT NULL
                """).param("id", albumId)
                .query((rs, n) -> new Source(rs.getString("root_path"), rs.getString("cover_path"))).optional();
        if (source0.isEmpty()) {
            return Optional.empty();
        }
        Path file = thumbnails.file(albumId, size);
        if (Files.isRegularFile(file)) {
            return Optional.of(file);
        }
        if (source0.get().rootPath() == null) {
            return Optional.empty();
        }
        try {
            Path root = Path.of(source0.get().rootPath()).toAbsolutePath().normalize();
            Path source = root.resolve(source0.get().coverPath()).normalize();
            if (!source.startsWith(root) || !Files.isRegularFile(source)) {
                return Optional.empty();
            }
            String name = source.getFileName().toString().toLowerCase(Locale.ROOT);
            byte[] image = name.matches(".*\\.(jpg|jpeg|png)$") ? Files.readAllBytes(source) : tags.readEmbeddedCover(source);
            if (image == null) {
                return Optional.empty();
            }
            thumbnails.generate(albumId, image);
            return Optional.of(file);
        } catch (IOException e) {
            return Optional.empty();
        } catch (Exception e) {
            return Optional.empty();
        }
    }
}
