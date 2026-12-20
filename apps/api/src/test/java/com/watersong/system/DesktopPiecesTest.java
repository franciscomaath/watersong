package com.watersong.system;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Peças do app instalado, testadas sem abrir janela, bandeja nem registro. */
class DesktopPiecesTest {

    private Path tmp() throws Exception {
        return Files.createDirectories(Path.of("target", "test-data", "desktop-" + UUID.randomUUID()).toAbsolutePath());
    }

    @Test
    void dataDirPrefersEnvThenInstalledLocalAppDataThenDotData() throws Exception {
        Path cwd = tmp();
        assertThat(Bootstrap.dataDir(Map.of("WATERSONG_DATA_DIR", cwd.resolve("x").toString()), true, cwd))
                .isEqualTo(cwd.resolve("x"));
        assertThat(Bootstrap.dataDir(Map.of("LOCALAPPDATA", "C:\\Fake\\Local"), true, cwd))
                .isEqualTo(Path.of("C:\\Fake\\Local", "Watersong").toAbsolutePath());
        assertThat(Bootstrap.dataDir(Map.of("LOCALAPPDATA", "C:\\Fake\\Local"), false, cwd)).isEqualTo(cwd.resolve(".data"));
        assertThat(Bootstrap.dataDir(Map.of(), true, cwd)).isEqualTo(cwd.resolve(".data"));
    }

    @Test
    void savedPortIsReadFromTheDatabaseAndValidated() throws Exception {
        Path dir = tmp();
        assertThat(Bootstrap.savedPort(dir)).isEmpty();
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + dir.resolve("watersong.db"));
                Statement s = c.createStatement()) {
            s.execute("CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT)");
            s.execute("INSERT INTO app_settings VALUES ('port', '9123')");
        }
        assertThat(Bootstrap.savedPort(dir)).contains(9123);
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + dir.resolve("watersong.db"));
                Statement s = c.createStatement()) {
            s.execute("UPDATE app_settings SET value = '80' WHERE key = 'port'");
        }
        assertThat(Bootstrap.savedPort(dir)).isEmpty();
    }

    @Test
    void secondInstanceDoesNotGetTheLock() throws Exception {
        Path dir = tmp();
        try (SingleInstance first = SingleInstance.acquire(dir).orElseThrow()) {
            first.publishPort(8123);
            assertThat(SingleInstance.acquire(dir)).isEmpty();
            assertThat(SingleInstance.runningPort(dir)).contains(8123);
            FakeAppWindow window = new FakeAppWindow();
            Bootstrap.openExisting(dir, window);
            assertThat(window.opened()).containsExactly("http://127.0.0.1:8123/");
        }
        try (SingleInstance again = SingleInstance.acquire(dir).orElse(null)) {
            assertThat(again).isNotNull(); // soltou ao fechar
        }
    }

    @Test
    void realCommandsAreBuiltButNeverRunHere() {
        assertThat(EdgeAppWindow.command("http://127.0.0.1:8090/"))
                .containsExactly("cmd", "/c", "start", "", "msedge", "--app=http://127.0.0.1:8090/");
        assertThat(WindowsAutostartRegistry.addCommand("\"C:\\W\\w.exe\" --background")).containsExactly("reg", "add",
                "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run", "/v", "Watersong", "/t", "REG_SZ", "/d",
                "\"C:\\W\\w.exe\" --background", "/f");
        assertThat(WindowsAutostartRegistry.deleteCommand()).startsWith("reg", "delete");
        assertThat(WindowsAutostartRegistry.queryCommand()).startsWith("reg", "query");
    }

    @Test
    void fakeTrayRunsTheMenuActions() {
        FakeTray tray = new FakeTray();
        int[] clicks = new int[3];
        tray.install(() -> clicks[0]++, () -> clicks[1]++, () -> clicks[2]++);
        assertThat(tray.installed()).isTrue();
        tray.clickOpen();
        tray.clickScanNow();
        tray.clickQuit();
        tray.remove();
        assertThat(tray.installed()).isFalse();
        assertThat(clicks).containsExactly(1, 1, 1);
    }

    @Test
    void trayMenuHasTheSpecItemsInOrder() {
        assertThat(AwtTray.MENU_LABELS).containsExactly("Abrir Watersong", "Ler biblioteca agora",
                "Sincronizar agora", "Sair");
    }

    @Test
    void sameBuildKeepsTheRunningInstance() throws Exception {
        Path dir = tmp();
        try (SingleInstance first = SingleInstance.acquire(dir).orElseThrow()) {
            first.publishPort(8123);
            assertThat(SingleInstance.runningIdentity(dir)).contains(BuildInfo.identity());
            assertThat(Bootstrap.takeOverIfOutdated(dir, BuildInfo.identity(), 200)).isEmpty();
            assertThat(dir.resolve("instance.quit")).doesNotExist(); // não pediu para sair
        }
    }

    @Test
    void newerBuildAsksTheOldInstanceToQuitAndTakesOver() throws Exception {
        Path dir = tmp();
        SingleInstance old = SingleInstance.acquire(dir).orElseThrow();
        old.publishPort(8123);
        java.util.concurrent.atomic.AtomicBoolean asked = new java.util.concurrent.atomic.AtomicBoolean();
        old.watchForShutdown(() -> {
            asked.set(true);
            try {
                old.close(); // o app antigo sai e solta a trava
            } catch (java.io.IOException e) {
                throw new java.io.UncheckedIOException(e);
            }
        }, 50);
        try (SingleInstance fresh = Bootstrap.takeOverIfOutdated(dir, "9.9.9@outra", 5000).orElse(null)) {
            assertThat(asked).isTrue();
            assertThat(fresh).isNotNull();
        }
    }

    @Test
    void oldInstanceThatNeverExitsIsLeftAloneAfterTheWait() throws Exception {
        Path dir = tmp();
        try (SingleInstance old = SingleInstance.acquire(dir).orElseThrow()) {
            old.publishPort(8123); // sem vigia: simula a 2.0.0, que não entende o pedido
            assertThat(Bootstrap.takeOverIfOutdated(dir, "9.9.9@outra", 600)).isEmpty();
        }
    }
}
