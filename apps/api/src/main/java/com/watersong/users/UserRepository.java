package com.watersong.users;

import com.watersong.common.Ids;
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
                .query((rs, n) -> new AuthenticatedUser(rs.getString("id"), rs.getString("username"),
                        rs.getString("display_name"), rs.getString("password_hash")))
                .optional();
    }

    java.util.List<AuthenticatedUser> list() {
        return jdbc.sql("SELECT id, username, display_name, password_hash FROM users ORDER BY id")
                .query((rs, n) -> new AuthenticatedUser(rs.getString("id"), rs.getString("username"),
                        rs.getString("display_name"), null))
                .list();
    }

    Optional<AuthenticatedUser> findById(String id) {
        return jdbc.sql("SELECT id, username, display_name FROM users WHERE id = :id").param("id", id)
                .query((rs, n) -> new AuthenticatedUser(rs.getString("id"), rs.getString("username"),
                        rs.getString("display_name"), null))
                .optional();
    }

    long count() {
        return jdbc.sql("SELECT count(*) FROM users").query(Long.class).single();
    }

    boolean exists(String username) {
        return jdbc.sql("SELECT count(*) FROM users WHERE username = :u").param("u", username)
                .query(Long.class).single() > 0;
    }

    /** Cria o perfil, ou atualiza senha e nome se o {@code username} já existe (o id não muda). */
    void upsert(String username, String passwordHash, String displayName) {
        jdbc.sql("""
                INSERT INTO users (id, username, password_hash, display_name) VALUES (:id, :u, :h, :d)
                ON CONFLICT (username) DO UPDATE SET password_hash = excluded.password_hash,
                                                    display_name = excluded.display_name
                """)
                .param("id", Ids.uuidV7()).param("u", username).param("h", passwordHash).param("d", displayName)
                .update();
    }
}
