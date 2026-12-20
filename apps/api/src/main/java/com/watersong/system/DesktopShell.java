package com.watersong.system;

import com.watersong.library.LibraryScanService;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ApplicationContext;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/** Só no app instalado ({@code watersong.desktop=true}): ícone na bandeja e janela do app. */
@Component
class DesktopShell {

    private static final Logger log = LoggerFactory.getLogger(DesktopShell.class);

    private final TraySupport tray;
    private final AppWindow window;
    private final boolean desktop;
    private final boolean openWindow;
    private final ApplicationContext context;
    private final SingleInstanceHolder holder;
    private final LibraryScanService scans;

    DesktopShell(TraySupport tray, AppWindow window, ApplicationContext context, SingleInstanceHolder holder, LibraryScanService scans,
            @Value("${watersong.desktop:false}") boolean desktop,
            @Value("${watersong.desktop.open-window:true}") boolean openWindow) {
        this.tray = tray;
        this.window = window;
        this.context = context;
        this.holder = holder;
        this.scans = scans;
        this.desktop = desktop;
        this.openWindow = openWindow;
    }

    @EventListener
    void onReady(ApplicationReadyEvent event) {
        if (!desktop) {
            return;
        }
        int port = ((WebServerApplicationContext) context).getWebServer().getPort();
        String url = "http://127.0.0.1:" + port + "/";
        holder.get().ifPresent(instance -> {
            try {
                instance.publishPort(port);
                instance.watchForShutdown(this::quit, 1000);
            } catch (IOException e) {
                log.warn("Não foi possível publicar a porta: {}", e.getMessage());
            }
        });
        tray.install(() -> window.open(url), scans::start, this::quit);
        if (openWindow) {
            window.open(url);
        }
        log.info("Watersong pronto em {}", url);
    }

    private void quit() {
        tray.remove();
        int code = org.springframework.boot.SpringApplication.exit(context, () -> 0);
        System.exit(code);
    }
}
