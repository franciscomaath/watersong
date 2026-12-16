package com.watersong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.watersong.support.ApiTest;
import java.nio.file.Files;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

class SchemaMigrationTest extends ApiTest {

    @Test
    void createsAllTablesWithSyncColumns() {
        List<String> tables = jdbc.queryForList("SELECT name FROM sqlite_master WHERE type = 'table'", String.class);
        assertThat(tables).contains("library_roots", "users", "app_settings", "sync_tokens", "artists", "albums",
                "tracks", "track_fts", "favorites", "playlists", "playlist_items", "plays", "SPRING_SESSION",
                "SPRING_SESSION_ATTRIBUTES");
        for (String table : List.of("favorites", "playlists", "playlist_items", "plays")) {
            List<String> columns = jdbc.queryForList("SELECT name FROM pragma_table_info('" + table + "')", String.class);
            assertThat(columns).contains("id", "user_id", "updated_at", "deleted", "device_id", "dirty");
        }
    }

    @Test
    void usesSqliteInTheDataDirWithWal() {
        assertThat(Files.exists(DATA_DIR.resolve("watersong.db"))).isTrue();
        assertThat(jdbc.queryForObject("PRAGMA journal_mode", String.class)).isEqualToIgnoringCase("wal");
        assertThat(jdbc.queryForObject("PRAGMA foreign_keys", Integer.class)).isEqualTo(1);
    }

    @Test
    void fts5IgnoresAccentsAndSupportsPrefixes() {
        jdbc.update("INSERT INTO track_fts (rowid, title, artist, album, genre) VALUES (-1, 'Zzórquestra de Março', 'Zzjoão', 'x', 'y')");
        try {
            assertThat(jdbc.queryForObject("SELECT count(*) FROM track_fts WHERE track_fts MATCH 'zzorquestra'", Integer.class)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM track_fts WHERE track_fts MATCH 'zzjo*'", Integer.class)).isEqualTo(1);
        } finally {
            jdbc.update("DELETE FROM track_fts WHERE rowid = -1");
        }
    }

    @Test
    void deviceIdIsGeneratedOnce() {
        String id = jdbc.queryForObject("SELECT value FROM app_settings WHERE key = 'device_id'", String.class);
        assertThat(java.util.UUID.fromString(id).version()).isEqualTo(7);
    }

    @Test
    void rejectsUnknownPlaySource() {
        jdbc.update("INSERT INTO users (id, username, password_hash, display_name) VALUES ('u-x', 'zz', 'h', 'Z') ON CONFLICT DO NOTHING");
        try {
            assertThatThrownBy(() -> jdbc.update("""
                    INSERT INTO plays (id, user_id, track_key, title, artist_name, started_at, source, updated_at, device_id)
                    VALUES ('p1', 'u-x', 'k', 't', 'a', 1, 'radio', 1, 'd')
                    """)).isInstanceOf(DataIntegrityViolationException.class);
        } finally {
            jdbc.update("DELETE FROM users WHERE id = 'u-x'");
        }
    }

    @Test
    void duplicateFavoriteKeyPerUserIsRejected() {
        jdbc.update("INSERT INTO users (id, username, password_hash, display_name) VALUES ('u-f', 'ff', 'h', 'F')");
        try {
            String sql = """
                    INSERT INTO favorites (id, user_id, track_key, title, artist_name, created_at, updated_at, device_id)
                    VALUES (?, 'u-f', 'k', 't', 'a', 1, 1, 'd')
                    """;
            jdbc.update(sql, "f1");
            assertThatThrownBy(() -> jdbc.update(sql, "f2")).isInstanceOf(DataIntegrityViolationException.class);
        } finally {
            jdbc.update("DELETE FROM favorites WHERE user_id = 'u-f'");
            jdbc.update("DELETE FROM users WHERE id = 'u-f'");
        }
    }
}
