package com.watersong;

import com.watersong.system.AppWindow;
import com.watersong.system.Bootstrap;
import com.watersong.system.BuildInfo;
import com.watersong.system.EdgeAppWindow;
import com.watersong.system.SingleInstance;
import com.watersong.system.SingleInstanceHolder;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Map;
import java.util.Optional;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class WatersongApplication {

    public static void main(String[] args) throws IOException {
        // O instalador roda com -Dwatersong.installed=true: bandeja, janela do app, registro e seletor reais.
        boolean installed = Boolean.getBoolean("watersong.installed");
        Map<String, String> env = System.getenv();
        Path dataDir = Bootstrap.dataDir(env, installed, Path.of("").toAbsolutePath());
        System.setProperty("watersong.data-dir", dataDir.toString());

        if (installed) {
            System.setProperty("watersong.desktop", "true");
            if (env.get("WATERSONG_FAKE_SYSTEM") == null) {
                System.setProperty("watersong.fake-system", "false");
            }
            if (Arrays.asList(args).contains("--background")) {
                System.setProperty("watersong.desktop.open-window", "false");
            }
            // Spring Boot liga o modo headless por padrão e a bandeja some (BUG-018)
            System.setProperty("java.awt.headless", "false");
            Optional<SingleInstance> instance = SingleInstance.acquire(dataDir);
            if (instance.isEmpty()) { // outra versão rodando (atualização): pede que saia e assume (BUG-019)
                instance = Bootstrap.takeOverIfOutdated(dataDir, BuildInfo.identity(), 10_000);
            }
            if (instance.isEmpty()) { // já está rodando: só traz a janela dele
                AppWindow window = new EdgeAppWindow();
                if (!Arrays.asList(args).contains("--background")) {
                    Bootstrap.openExisting(dataDir, window);
                }
                return;
            }
            SingleInstanceHolder.set(instance.get());
        }
        if (env.get("WATERSONG_PORT") == null) {
            Bootstrap.savedPort(dataDir).ifPresent(port -> System.setProperty("server.port", Integer.toString(port)));
        }
        SpringApplication.run(WatersongApplication.class, args);
    }
}
