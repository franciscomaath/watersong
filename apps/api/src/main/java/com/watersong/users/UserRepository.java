package com.watersong.users;

import com.watersong.common.Ids;
import java.util.List;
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
        return jdbc.sql("SELECT id, username, display_name FROM users WHERE username = :u")
                .param("u", username)
                .query((rs, n) -> new AuthenticatedUser(rs.getString("id"), rs.getString("username"),
                        rs.getString("display_name")))
                .optional();
    }

    /** Perfis na ordem de criação (o id é UUIDv7, ordenável no tempo). */
    List<ProfileInfo> list() {
        return jdbc.sql("SELECT id, username, display_name, pin_hash IS NOT NULL AS has_pin FROM users ORDER BY id")
                .query((rs, n) -> new ProfileInfo(rs.getString("id"), rs.getString("username"),
                        rs.getString("display_name"), rs.getInt("has_pin") != 0))
                .list();
    }

    Optional<AuthenticatedUser> findById(String id) {
        return jdbc.sql("SELECT id, username, display_name FROM users WHERE id = :id").param("id", id)
                .query((rs, n) -> new AuthenticatedUser(rs.getString("id"), rs.getString("username"),
                        rs.getString("display_name")))
                .optional();
    }

    /** Hash do PIN; vazio se o perfil não tem PIN (ou não existe). */
    Optional<String> pinHash(String id) {
        return jdbc.sql("SELECT pin_hash FROM users WHERE id = :id AND pin_hash IS NOT NULL").param("id", id)
                .query(String.class).optional();
    }

    /** @return {@code false} se o perfil não existe */
    boolean setPin(String id, String pinHash) {
        return jdbc.sql("UPDATE users SET pin_hash = :h WHERE id = :id").param("h", pinHash).param("id", id)
                .update() > 0;
    }

    long count() {
        return jdbc.sql("SELECT count(*) FROM users").query(Long.class).single();
    }

    boolean exists(String username) {
        return jdbc.sql("SELECT count(*) FROM users WHERE username = :u").param("u", username)
                .query(Long.class).single() > 0;
    }

    /** Cria o perfil, ou atualiza PIN e nome se o {@code username} já existe (o id não muda). */
    void upsert(String username, String pinHash, String displayName) {
        jdbc.sql("""
                INSERT INTO users (id, username, pin_hash, display_name) VALUES (:id, :u, :h, :d)
                ON CONFLICT (username) DO UPDATE SET pin_hash = excluded.pin_hash,
                                                    display_name = excluded.display_name
                """)
                .param("id", Ids.uuidV7()).param("u", username).param("h", pinHash).param("d", displayName)
                .update();
    }
}
