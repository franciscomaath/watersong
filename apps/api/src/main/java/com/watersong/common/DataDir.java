package com.watersong.common;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Pasta de dados do app ({@code WATERSONG_DATA_DIR}): banco, capas, logs e trava de instância.
 * No dev fica em {@code .data/} do worktree.
 */
@Component
public class DataDir {

    private final Path path;

    DataDir(@Value("${watersong.data-dir}") String dir) {
        this.path = Path.of(dir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(path);
        } catch (IOException e) {
            throw new UncheckedIOException("Não foi possível criar a pasta de dados " + path, e);
        }
    }

    public Path path() {
        return path;
    }

    public Path database() {
        return path.resolve("watersong.db");
    }

    /** Miniaturas das capas. */
    public Path covers() {
        return path.resolve("covers");
    }
}
