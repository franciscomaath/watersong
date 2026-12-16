package com.watersong.system;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Registro de mentira (WATERSONG_FAKE_SYSTEM=true): guarda só na memória, nunca toca no registro do Windows. */
@Component
@ConditionalOnProperty(name = "watersong.fake-system", havingValue = "true", matchIfMissing = true)
public class FakeAutostartRegistry implements AutostartRegistry {

    private volatile String command;

    @Override
    public boolean isEnabled() {
        return command != null;
    }

    @Override
    public void enable(String command) {
        this.command = command;
    }

    @Override
    public void disable() {
        this.command = null;
    }

    public String command() {
        return command;
    }
}
