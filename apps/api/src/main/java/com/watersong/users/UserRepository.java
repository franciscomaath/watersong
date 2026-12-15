package com.watersong.users;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Repositório interno do módulo {@code users}. */
@Repository
class UserRepository {

    private final JdbcClient jdbc;

    UserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Optional<AuthenticatedUser> findByUsername(String username) {
        return jdbc.sql("SELECT id, username, display_name, password_hash FROM users WHERE username = :u")
                .param("u", username)
                .query((rs, n) -> new AuthenticatedUser(rs.getLong("id"), rs.getString("username"),
                        rs.getString("display_name"), rs.getString("password_hash")))
                .optional();
    }

    void upsert(String username, String passwordHash, String displayName) {
        jdbc.sql("""
                INSERT INTO users (username, password_hash, display_name) VALUES (:u, :h, :d)
                ON CONFLICT (username) DO UPDATE SET password_hash = :h, display_name = :d
                """)
                .param("u", username).param("h", passwordHash).param("d", displayName)
                .update();
    }
}
