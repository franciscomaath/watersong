package com.watersong;

import static org.assertj.core.api.Assertions.assertThat;

import com.watersong.support.PostgresTestcontainer;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
@Import(PostgresTestcontainer.class)
class SchemaMigrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void createsAllTables() {
        List<String> tables = jdbc.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
                String.class);
        assertThat(tables).contains(
                "users", "artists", "albums", "tracks", "plays",
                "favorites", "playlists", "playlist_tracks");
    }

    @Test
    void installsSearchExtensions() {
        List<String> extensions = jdbc.queryForList("SELECT extname FROM pg_extension", String.class);
        assertThat(extensions).contains("pg_trgm", "unaccent");
    }

    @Test
    void normalizeIgnoresAccentsAndCase() {
        String normalized = jdbc.queryForObject("SELECT ws_normalize('João Correnteza')", String.class);
        assertThat(normalized).isEqualTo("joao correnteza");
    }

    @Test
    void rejectsUnknownPlaySource() {
        jdbc.update("INSERT INTO users (username, password_hash, display_name) VALUES ('u', 'h', 'U')");
        jdbc.update("INSERT INTO artists (name, sort_name, name_normalized) VALUES ('A', 'A', 'a')");
        jdbc.update("INSERT INTO albums (title, album_artist_id) SELECT 'Al', id FROM artists");
        jdbc.update("""
                INSERT INTO tracks (title, album_id, artist_id, rel_path, file_size, mtime, format)
                SELECT 'T', al.id, ar.id, 'a/t.mp3', 1, now(), 'mp3' FROM albums al, artists ar
                """);
        org.junit.jupiter.api.Assertions.assertThrows(
                org.springframework.dao.DataIntegrityViolationException.class,
                () -> jdbc.update("""
                        INSERT INTO plays (user_id, track_id, source)
                        SELECT u.id, t.id, 'radio' FROM users u, tracks t
                        """));
    }
}
