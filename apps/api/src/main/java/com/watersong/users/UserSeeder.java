package com.watersong.users;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Cria ou atualiza (por {@code username}) os perfis da configuração no boot. */
@Component
class UserSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(UserSeeder.class);

    private final UsersProperties properties;
    private final UserAccounts accounts;

    UserSeeder(UsersProperties properties, UserAccounts accounts) {
        this.properties = properties;
        this.accounts = accounts;
    }

    @Override
    public void run(ApplicationArguments args) {
        for (UsersProperties.UserSeed seed : properties.users()) {
            if (isBlank(seed.username())) {
                log.warn("Usuário da configuração ignorado: username é obrigatório");
                continue;
            }
            String pin = isBlank(seed.pin()) ? null : seed.pin().trim();
            if (pin != null && !pin.matches("\\d{4}")) {
                log.warn("Usuário '{}' ignorado: o PIN deve ter exatamente 4 dígitos", seed.username());
                continue;
            }
            String username = seed.username().trim();
            String displayName = isBlank(seed.displayName()) ? username : seed.displayName().trim();
            accounts.create(username, displayName, pin);
            log.info("Usuário '{}' pronto", username);
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
