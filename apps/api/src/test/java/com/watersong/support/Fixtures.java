package com.watersong.support;

import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;

/** Fixtures do QA (tests/fixtures/library), copiadas para pastas temporárias. */
public final class Fixtures {

    public static final Path LIBRARY = Path.of("../../tests/fixtures/library").toAbsolutePath().normalize();

    private Fixtures() {
    }

    public static void copyTo(Path target) throws IOException {
        Files.walkFileTree(LIBRARY, new SimpleFileVisitor<>() {
            @Override
            public FileVisitResult preVisitDirectory(Path dir, BasicFileAttributes attrs) throws IOException {
                Files.createDirectories(target.resolve(LIBRARY.relativize(dir).toString()));
                return FileVisitResult.CONTINUE;
            }

            @Override
            public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                Files.copy(file, target.resolve(LIBRARY.relativize(file).toString()));
                return FileVisitResult.CONTINUE;
            }
        });
    }
}
