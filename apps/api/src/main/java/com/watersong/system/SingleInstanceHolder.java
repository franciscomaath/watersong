package com.watersong.system;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.stereotype.Component;

/** Entrega ao Spring a trava de instância obtida no {@code main}. */
@Component
public class SingleInstanceHolder {

    private static final AtomicReference<SingleInstance> CURRENT = new AtomicReference<>();

    public static void set(SingleInstance instance) {
        CURRENT.set(instance);
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            try {
                instance.close();
            } catch (Exception e) {
                // saindo mesmo: o sistema libera a trava
            }
        }));
    }

    Optional<SingleInstance> get() {
        return Optional.ofNullable(CURRENT.get());
    }
}
