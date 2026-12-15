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
    private final LibraryProperties properties;
    private final CoverThumbnails thumbnails;
    private final TagReader tags;

    CoverService(JdbcClient jdbc, LibraryProperties properties, CoverThumbnails thumbnails, TagReader tags) {
        this.jdbc = jdbc;
        this.properties = properties;
        this.thumbnails = thumbnails;
        this.tags = tags;
    }

    Optional<Path> find(long albumId, int size) {
        Optional<String> coverPath = jdbc.sql("SELECT cover_path FROM albums WHERE id = :id")
                .param("id", albumId).query(String.class).optional();
        if (coverPath.isEmpty()) {
            return Optional.empty();
        }
        Path file = thumbnails.file(albumId, size);
        if (Files.isRegularFile(file)) {
            return Optional.of(file);
        }
        try {
            Path source = properties.absoluteRoot().resolve(coverPath.get()).normalize();
            if (!source.startsWith(properties.absoluteRoot()) || !Files.isRegularFile(source)) {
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
