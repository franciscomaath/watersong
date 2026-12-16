package com.watersong.users;

import com.watersong.common.AppSettings;
import org.springframework.stereotype.Component;

/**
 * Primeira execução: a configuração inicial está completa quando foi marcada ou quando já existem perfis
 * (instalações de desenvolvimento semeiam perfis pela configuração).
 */
@Component
public class SetupState {

    private final AppSettings settings;
    private final UserRepository users;

    SetupState(AppSettings settings, UserRepository users) {
        this.settings = settings;
        this.users = users;
    }

    public boolean completed() {
        return settings.get(AppSettings.SETUP_COMPLETED).map("true"::equals).orElse(false) || users.count() > 0;
    }

    public void markCompleted() {
        settings.set(AppSettings.SETUP_COMPLETED, "true");
    }
}
