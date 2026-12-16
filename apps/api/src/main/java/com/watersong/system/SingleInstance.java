package com.watersong.system;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.channels.OverlappingFileLockException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Optional;

/** Instância única: trava de arquivo em {@code <dados>/instance.lock}; a porta fica em {@code instance.port}. */
public final class SingleInstance implements AutoCloseable {

    private final FileChannel channel;
    private final FileLock lock;
    private final Path portFile;

    private SingleInstance(FileChannel channel, FileLock lock, Path portFile) {
        this.channel = channel;
        this.lock = lock;
        this.portFile = portFile;
    }

    /** Vazio se já há outra instância rodando nesta pasta de dados. */
    public static Optional<SingleInstance> acquire(Path dataDir) throws IOException {
        Files.createDirectories(dataDir);
        FileChannel channel = FileChannel.open(dataDir.resolve("instance.lock"), StandardOpenOption.CREATE,
                StandardOpenOption.WRITE);
        try {
            FileLock lock = channel.tryLock();
            if (lock == null) {
                channel.close();
                return Optional.empty();
            }
            return Optional.of(new SingleInstance(channel, lock, dataDir.resolve("instance.port")));
        } catch (OverlappingFileLockException e) {
            channel.close();
            return Optional.empty();
        }
    }

    public void publishPort(int port) throws IOException {
        Files.writeString(portFile, Integer.toString(port), StandardCharsets.UTF_8);
    }

    /** Porta da instância que já está rodando, se ela a publicou. */
    public static Optional<Integer> runningPort(Path dataDir) {
        try {
            return Optional.of(Integer.parseInt(Files.readString(dataDir.resolve("instance.port")).trim()));
        } catch (IOException | NumberFormatException e) {
            return Optional.empty();
        }
    }

    @Override
    public void close() throws IOException {
        try {
            Files.deleteIfExists(portFile);
        } finally {
            try {
                lock.release();
            } finally {
                channel.close();
            }
        }
    }
}
