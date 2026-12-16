package com.watersong.system;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Chave HKCU\Software\Microsoft\Windows\CurrentVersion\Run, valor "Watersong" (só no app instalado). */
@Component
@ConditionalOnProperty(name = "watersong.fake-system", havingValue = "false")
public class WindowsAutostartRegistry implements AutostartRegistry {

    static final String KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    static final String VALUE = "Watersong";
    private static final Logger log = LoggerFactory.getLogger(WindowsAutostartRegistry.class);

    @Override
    public boolean isEnabled() {
        return run(queryCommand()) == 0;
    }

    @Override
    public void enable(String command) {
        if (run(addCommand(command)) != 0) {
            throw new IllegalStateException("Não foi possível ativar 'Abrir com o Windows'");
        }
    }

    @Override
    public void disable() {
        if (isEnabled() && run(deleteCommand()) != 0) {
            throw new IllegalStateException("Não foi possível desativar 'Abrir com o Windows'");
        }
    }

    static List<String> queryCommand() {
        return List.of("reg", "query", KEY, "/v", VALUE);
    }

    static List<String> addCommand(String command) {
        return List.of("reg", "add", KEY, "/v", VALUE, "/t", "REG_SZ", "/d", command, "/f");
    }

    static List<String> deleteCommand() {
        return List.of("reg", "delete", KEY, "/v", VALUE, "/f");
    }

    private static int run(List<String> command) {
        try {
            Process process = new ProcessBuilder(command).redirectErrorStream(true).start();
            process.getInputStream().readAllBytes();
            if (!process.waitFor(10, TimeUnit.SECONDS)) {
                process.destroyForcibly();
                return -1;
            }
            return process.exitValue();
        } catch (IOException e) {
            log.warn("reg.exe falhou: {}", e.getMessage());
            return -1;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return -1;
        }
    }
}
