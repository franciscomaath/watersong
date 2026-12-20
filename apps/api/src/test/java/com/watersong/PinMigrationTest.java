package com.watersong;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/** V4: perfis antigos (com senha) sobrevivem, sem PIN. */
class PinMigrationTest {

    @Test
    void oldPasswordProfilesKeepWorkingWithoutPin(@TempDir Path dir) {
        DriverManagerDataSource ds = new DriverManagerDataSource("jdbc:sqlite:" + dir.resolve("old.db"));
        Flyway.configure().dataSource(ds).locations("classpath:db/migration").target("3").load().migrate();
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        jdbc.update("INSERT INTO users (id, username, password_hash, display_name) VALUES ('u1', 'ana', '$2a$10$x', 'Ana')");

        Flyway.configure().dataSource(ds).locations("classpath:db/migration").load().migrate();

        assertThat(jdbc.queryForObject("SELECT display_name FROM users WHERE username = 'ana'", String.class)).isEqualTo("Ana");
        assertThat(jdbc.queryForObject("SELECT pin_hash FROM users WHERE username = 'ana'", String.class)).isNull();
        assertThat(jdbc.queryForList("SELECT name FROM pragma_table_info('users')", String.class))
                .contains("pin_hash").doesNotContain("password_hash");
    }
}
