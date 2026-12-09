package com.watersong.library;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * TEMPORÁRIO (Tarefa 2): popula algumas faixas para o teste do iOS.
 * Remover na Tarefa 4, quando o scanner da biblioteca assumir isso.
 */
@Component
@Profile("dev")
class DevTrackSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevTrackSeeder.class);
    private static final int PER_FORMAT = 5;

    private final JdbcTemplate jdbc;
    private final LibraryProperties properties;

    DevTrackSeeder(JdbcTemplate jdbc, LibraryProperties properties) {
        this.jdbc = jdbc;
        this.properties = properties;
    }

    @Override
    public void run(ApplicationArguments args) throws IOException {
        Integer existing = jdbc.queryForObject("SELECT count(*) FROM tracks", Integer.class);
        if (existing != null && existing > 0) {
            return;
        }
        Path root = properties.absoluteRoot();
        if (!Files.isDirectory(root)) {
            log.warn("Pasta da biblioteca não existe: {}", root);
            return;
        }
        List<Path> files = Stream.concat(sample(root, ".mp3"), sample(root, ".flac")).toList();
        if (files.isEmpty()) {
            return;
        }

        long artistId = jdbc.queryForObject("""
                INSERT INTO artists (name, sort_name, name_normalized)
                VALUES ('Teste iOS', 'Teste iOS', 'teste ios') RETURNING id
                """, Long.class);
        long albumId = jdbc.queryForObject(
                "INSERT INTO albums (title, album_artist_id) VALUES ('Teste iOS', ?) RETURNING id",
                Long.class, artistId);

        int trackNo = 1;
        for (Path file : files) {
            String name = file.getFileName().toString();
            int dot = name.lastIndexOf('.');
            jdbc.update("""
                    INSERT INTO tracks (title, album_id, artist_id, track_no, rel_path, file_size, mtime, format)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    name.substring(0, dot), albumId, artistId, trackNo++,
                    root.relativize(file).toString().replace('\\', '/'),
                    Files.size(file),
                    Timestamp.from(Files.getLastModifiedTime(file).toInstant()),
                    name.substring(dot + 1).toLowerCase(Locale.ROOT));
        }
        log.info("DevTrackSeeder: {} faixas de teste inseridas", files.size());
    }

    private static Stream<Path> sample(Path root, String extension) throws IOException {
        try (Stream<Path> walk = Files.walk(root)) {
            return walk.filter(Files::isRegularFile)
                    .filter(p -> p.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(extension))
                    .sorted()
                    .limit(PER_FORMAT)
                    .toList()
                    .stream();
        }
    }
}
