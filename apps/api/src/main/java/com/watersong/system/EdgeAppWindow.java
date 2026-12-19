package com.watersong.system;

import java.io.IOException;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** {@code msedge --app=URL}: janela sem abas nem barra de endereço (o Edge vem com o Windows). */
@Component
@ConditionalOnProperty(name = "watersong.fake-system", havingValue = "false")
public class EdgeAppWindow implements AppWindow {

    private static final Logger log = LoggerFactory.getLogger(EdgeAppWindow.class);

    @Override
    public void open(String url) {
        try {
            new ProcessBuilder(command(url)).start();
        } catch (IOException e) {
            log.warn("Não foi possível abrir o Edge: {}", e.getMessage());
        }
    }

    static List<String> command(String url) {
        return List.of("cmd", "/c", "start", "", "msedge", "--app=" + url);
    }
}
