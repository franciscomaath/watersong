package com.watersong.system;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Map;
import java.util.Optional;

/** Decisões de partida, antes do Spring: pasta de dados, porta salva. Funções puras (testáveis sem abrir nada). */
public final class Bootstrap {

    private Bootstrap() {
    }

    /**
     * WATERSONG_DATA_DIR vence; no app instalado é %LOCALAPPDATA%\Watersong; no desenvolvimento, ./.data.
     */
    public static Path dataDir(Map<String, String> env, boolean installed, Path workingDir) {
        String configured = env.get("WATERSONG_DATA_DIR");
        if (configured != null && !configured.isBlank()) {
            return Path.of(configured).toAbsolutePath().normalize();
        }
        String localAppData = env.get("LOCALAPPDATA");
        if (installed && localAppData != null && !localAppData.isBlank()) {
            return Path.of(localAppData, "Watersong").toAbsolutePath().normalize();
        }
        return workingDir.resolve(".data").toAbsolutePath().normalize();
    }

    /** Porta escolhida nas configurações (app_settings.port), lida direto do banco antes de subir o servidor. */
    public static Optional<Integer> savedPort(Path dataDir) {
        Path db = dataDir.resolve("watersong.db");
        if (!Files.isRegularFile(db)) {
            return Optional.empty();
        }
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + db);
                Statement s = c.createStatement();
                ResultSet rs = s.executeQuery("SELECT value FROM app_settings WHERE key = 'port'")) {
            if (rs.next()) {
                int port = Integer.parseInt(rs.getString(1).trim());
                return validPort(port) ? Optional.of(port) : Optional.empty();
            }
        } catch (SQLException | NumberFormatException e) {
            // banco ainda não criado ou sem a tabela: usa a porta padrão
        }
        return Optional.empty();
    }

    public static boolean validPort(int port) {
        return port >= 1024 && port <= 65535;
    }

    /**
     * Já há outra instância. Se for a mesma compilação, devolve vazio (só abra a janela dela). Se for outra
     * (atualização) pede que ela saia e espera a trava; devolve a instância nova se conseguiu assumir.
     */
    public static Optional<SingleInstance> takeOverIfOutdated(Path dataDir, String myIdentity, long waitMillis)
            throws IOException {
        if (SingleInstance.runningIdentity(dataDir).filter(myIdentity::equals).isPresent()) {
            return Optional.empty();
        }
        SingleInstance.requestShutdown(dataDir);
        long deadline = System.currentTimeMillis() + waitMillis;
        while (System.currentTimeMillis() < deadline) {
            Optional<SingleInstance> got = SingleInstance.acquire(dataDir);
            if (got.isPresent()) {
                return got;
            }
            try {
                Thread.sleep(250);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        return Optional.empty();
    }

    public static void openExisting(Path dataDir, AppWindow window) {
        SingleInstance.runningPort(dataDir).ifPresent(port -> window.open("http://127.0.0.1:" + port + "/"));
    }

    static void ensureDir(Path dir) throws IOException {
        Files.createDirectories(dir);
    }
}
