package com.watersong.users;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Os perfis vêm da configuração: {@code WATERSONG_USERS_0_USERNAME}, {@code _PASSWORD},
 * {@code _DISPLAY_NAME} (e o mesmo com {@code _1_}).
 */
@ConfigurationProperties("watersong")
public record UsersProperties(List<UserSeed> users) {

    public UsersProperties {
        users = users == null ? List.of() : users;
    }

    public record UserSeed(String username, String password, String displayName) {
    }
}
