package com.watersong.users;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/** Cria ou atualiza (por {@code username}) os perfis da configuração no boot. */
@Component
class UserSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(UserSeeder.class);

    private final UsersProperties properties;
    private final UserRepository users;
    private final PasswordEncoder encoder;

    UserSeeder(UsersProperties properties, UserRepository users, PasswordEncoder encoder) {
        this.properties = properties;
        this.users = users;
        this.encoder = encoder;
    }

    @Override
    public void run(ApplicationArguments args) {
        for (UsersProperties.UserSeed seed : properties.users()) {
            if (isBlank(seed.username()) || isBlank(seed.password())) {
                log.warn("Usuário da configuração ignorado: username e password são obrigatórios");
                continue;
            }
            String username = seed.username().trim();
            String displayName = isBlank(seed.displayName()) ? username : seed.displayName().trim();
            users.upsert(username, encoder.encode(seed.password()), displayName);
            log.info("Usuário '{}' pronto", username);
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
