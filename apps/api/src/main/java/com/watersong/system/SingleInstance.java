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

    static final String QUIT_FILE = "instance.quit";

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

    /** Linha 1: porta; linha 2: identidade da compilação (para a próxima instância saber se é a mesma). */
    public void publishPort(int port) throws IOException {
        Files.writeString(portFile, port + "\n" + BuildInfo.identity(), StandardCharsets.UTF_8);
    }

    /** Identidade da instância em execução; vazio se ela é antiga (2.0.0) e não publicou. */
    public static Optional<String> runningIdentity(Path dataDir) {
        try {
            String[] lines = Files.readString(dataDir.resolve("instance.port")).split("\\R");
            return lines.length > 1 && !lines[1].isBlank() ? Optional.of(lines[1].trim()) : Optional.empty();
        } catch (IOException e) {
            return Optional.empty();
        }
    }

    /** Pede à instância em execução que saia (ela vigia este arquivo). Só a pasta de dados do usuário. */
    public static void requestShutdown(Path dataDir) throws IOException {
        Files.writeString(dataDir.resolve(QUIT_FILE), "quit", StandardCharsets.UTF_8);
    }

    /** Vigia o pedido de saída de uma instância mais nova (atualização) e chama {@code onRequest}. */
    public void watchForShutdown(Runnable onRequest, long pollMillis) {
        Path quit = portFile.resolveSibling(QUIT_FILE);
        Thread watcher = new Thread(() -> {
            try {
                while (true) {
                    if (Files.deleteIfExists(quit)) {
                        onRequest.run();
                        return;
                    }
                    Thread.sleep(pollMillis);
                }
            } catch (IOException | InterruptedException e) {
                // parou
            }
        }, "watersong-quit-watcher");
        watcher.setDaemon(true);
        watcher.start();
    }

    /** Porta da instância que já está rodando, se ela a publicou. */
    public static Optional<Integer> runningPort(Path dataDir) {
        try {
            return Optional.of(Integer.parseInt(Files.readString(dataDir.resolve("instance.port")).split("\\R")[0].trim()));
        } catch (IOException | NumberFormatException e) {
            return Optional.empty();
        }
    }

    @Override
    public void close() throws IOException {
        try {
            Files.deleteIfExists(portFile);
            Files.deleteIfExists(portFile.resolveSibling(QUIT_FILE));
        } finally {
            try {
                lock.release();
            } finally {
                channel.close();
            }
        }
    }
}
