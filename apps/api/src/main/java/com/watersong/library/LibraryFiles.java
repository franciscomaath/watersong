package com.watersong.library;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.InvalidPathException;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Serviço público do módulo {@code library}: resolve o arquivo de uma faixa.
 * Outros módulos (ex.: {@code streaming}) usam este serviço, nunca o repositório.
 */
@Service
public class LibraryFiles {

    private final JdbcClient jdbc;

    LibraryFiles(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Caminho absoluto da faixa, ou vazio se não existe, a pasta está offline/desabilitada,
     * o caminho escapa da pasta ou o arquivo sumiu.
     */
    public Optional<AudioFile> resolve(long trackId) {
        return jdbc.sql("""
                SELECT r.path AS root_path, t.rel_path, t.format
                FROM visible_tracks t JOIN library_roots r ON r.id = t.root_id
                WHERE t.id = :id
                """).param("id", trackId)
                .query((rs, n) -> toAudioFile(rs.getString("root_path"), rs.getString("rel_path"), rs.getString("format")))
                .optional().flatMap(o -> o);
    }

    static Optional<AudioFile> toAudioFile(String rootPath, String relPath, String format) {
        try {
            Path root = Path.of(rootPath).toAbsolutePath().normalize();
            Path file = root.resolve(relPath).normalize();
            if (!file.startsWith(root) || !Files.isRegularFile(file)) {
                return Optional.empty();
            }
            return Optional.of(new AudioFile(file, format));
        } catch (InvalidPathException e) {
            return Optional.empty();
        }
    }
}
