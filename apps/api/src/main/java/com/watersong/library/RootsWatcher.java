package com.watersong.library;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/** Confere de tempos em tempos se as pastas ainda existem (0 desliga; os testes chamam à mão). */
@Component
class RootsWatcher implements DisposableBean {

    private final RootsManager manager;
    private final int seconds;
    private ScheduledExecutorService executor;

    RootsWatcher(RootsManager manager, @Value("${watersong.library.watch-seconds:30}") int seconds) {
        this.manager = manager;
        this.seconds = seconds;
    }

    @EventListener(ApplicationReadyEvent.class)
    void start() {
        manager.refreshStatuses();
        if (seconds <= 0) {
            return;
        }
        executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread thread = new Thread(r, "roots-watcher");
            thread.setDaemon(true);
            return thread;
        });
        executor.scheduleWithFixedDelay(() -> {
            try {
                manager.refreshStatuses();
            } catch (RuntimeException ignored) {
                // tenta de novo no próximo ciclo
            }
        }, seconds, seconds, TimeUnit.SECONDS);
    }

    @Override
    public void destroy() {
        if (executor != null) {
            executor.shutdownNow();
        }
    }
}
