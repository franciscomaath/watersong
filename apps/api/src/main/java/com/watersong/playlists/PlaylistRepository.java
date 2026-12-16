package com.watersong.playlists;

import com.watersong.catalog.TrackSnapshot;
import com.watersong.common.Ids;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Repositório interno do módulo {@code playlists}: todo acesso filtra pelo dono. Excluir é
 * {@code deleted = 1} (nunca apaga linha sincronizada) e toda mudança marca {@code dirty = 1}.
 */
@Repository
class PlaylistRepository {

    record Favorite(String id, Instant addedAt, TrackSnapshot snapshot) {
    }

    record Playlist(String id, String name, Instant createdAt, Instant updatedAt) {
    }

    record Item(String id, String playlistId, String position, TrackSnapshot snapshot) {
    }

    private static final String ITEM_SELECT = """
            SELECT id, playlist_id, position, track_key, title, artist_name, album_title, duration_ms
            FROM playlist_items
            """;

    private final JdbcClient jdbc;

    PlaylistRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---- favoritos

    /** Favorita (ou reativa um excluído). Se já está ativo, não muda nada. */
    void addFavorite(String userId, String deviceId, TrackSnapshot s) {
        long now = System.currentTimeMillis();
        jdbc.sql("""
                INSERT INTO favorites (id, user_id, track_key, title, artist_name, album_title, duration_ms,
                                       created_at, updated_at, deleted, device_id, dirty)
                VALUES (:id, :u, :key, :title, :artist, :album, :duration, :now, :now, 0, :device, 1)
                ON CONFLICT (user_id, track_key) DO UPDATE SET
                    deleted = 0, title = excluded.title, artist_name = excluded.artist_name,
                    album_title = excluded.album_title, duration_ms = excluded.duration_ms,
                    created_at = excluded.created_at, updated_at = excluded.updated_at,
                    device_id = excluded.device_id, dirty = 1
                WHERE favorites.deleted = 1
                """)
                .param("id", Ids.uuidV7()).param("u", userId).param("key", s.trackKey()).param("title", s.title())
                .param("artist", s.artistName()).param("album", s.albumTitle()).param("duration", s.durationMs())
                .param("now", now).param("device", deviceId).update();
    }

    void removeFavorite(String userId, String deviceId, String trackKey) {
        jdbc.sql("""
                UPDATE favorites SET deleted = 1, updated_at = :now, device_id = :device, dirty = 1
                WHERE user_id = :u AND track_key = :key AND deleted = 0
                """)
                .param("now", System.currentTimeMillis()).param("device", deviceId)
                .param("u", userId).param("key", trackKey).update();
    }

    List<Favorite> favorites(String userId) {
        return jdbc.sql("""
                SELECT id, created_at, track_key, title, artist_name, album_title, duration_ms
                FROM favorites WHERE user_id = :u AND deleted = 0 ORDER BY created_at DESC, id DESC
                """)
                .param("u", userId)
                .query((rs, n) -> new Favorite(rs.getString("id"), Instant.ofEpochMilli(rs.getLong("created_at")),
                        snapshot(rs)))
                .list();
    }

    // ---- playlists

    List<Playlist> playlists(String userId) {
        return jdbc.sql("""
                SELECT id, name, created_at, updated_at FROM playlists
                WHERE user_id = :u AND deleted = 0 ORDER BY created_at DESC, id DESC
                """)
                .param("u", userId).query(this::playlist).list();
    }

    Optional<Playlist> playlist(String userId, String id) {
        return jdbc.sql("SELECT id, name, created_at, updated_at FROM playlists WHERE user_id = :u AND id = :id AND deleted = 0")
                .param("u", userId).param("id", id).query(this::playlist).optional();
    }

    Playlist create(String userId, String deviceId, String name) {
        String id = Ids.uuidV7();
        long now = System.currentTimeMillis();
        jdbc.sql("""
                INSERT INTO playlists (id, user_id, name, created_at, updated_at, deleted, device_id, dirty)
                VALUES (:id, :u, :n, :now, :now, 0, :device, 1)
                """)
                .param("id", id).param("u", userId).param("n", name).param("now", now).param("device", deviceId)
                .update();
        return new Playlist(id, name, Instant.ofEpochMilli(now), Instant.ofEpochMilli(now));
    }

    void rename(String id, String deviceId, String name) {
        jdbc.sql("UPDATE playlists SET name = :n, updated_at = :now, device_id = :d, dirty = 1 WHERE id = :id")
                .param("n", name).param("now", System.currentTimeMillis()).param("d", deviceId).param("id", id).update();
    }

    /** Marca a playlist como mexida (um item entrou, saiu ou mudou de lugar). */
    void touch(String id, String deviceId) {
        jdbc.sql("UPDATE playlists SET updated_at = :now, device_id = :d, dirty = 1 WHERE id = :id")
                .param("now", System.currentTimeMillis()).param("d", deviceId).param("id", id).update();
    }

    void delete(String id, String deviceId) {
        long now = System.currentTimeMillis();
        jdbc.sql("UPDATE playlist_items SET deleted = 1, updated_at = :now, device_id = :d, dirty = 1 WHERE playlist_id = :id AND deleted = 0")
                .param("now", now).param("d", deviceId).param("id", id).update();
        jdbc.sql("UPDATE playlists SET deleted = 1, updated_at = :now, device_id = :d, dirty = 1 WHERE id = :id")
                .param("now", now).param("d", deviceId).param("id", id).update();
    }

    // ---- itens

    List<Item> items(Collection<String> playlistIds) {
        if (playlistIds.isEmpty()) {
            return List.of();
        }
        return jdbc.sql(ITEM_SELECT + " WHERE playlist_id IN (:ids) AND deleted = 0 ORDER BY playlist_id, position, id")
                .param("ids", playlistIds).query(this::item).list();
    }

    Optional<Item> item(String playlistId, String itemId) {
        return jdbc.sql(ITEM_SELECT + " WHERE playlist_id = :p AND id = :id AND deleted = 0")
                .param("p", playlistId).param("id", itemId).query(this::item).optional();
    }

    void addItem(String userId, String deviceId, String playlistId, TrackSnapshot s, String position) {
        jdbc.sql("""
                INSERT INTO playlist_items (id, user_id, playlist_id, track_key, title, artist_name, album_title,
                                            duration_ms, position, updated_at, deleted, device_id, dirty)
                VALUES (:id, :u, :p, :key, :title, :artist, :album, :duration, :pos, :now, 0, :device, 1)
                """)
                .param("id", Ids.uuidV7()).param("u", userId).param("p", playlistId).param("key", s.trackKey())
                .param("title", s.title()).param("artist", s.artistName()).param("album", s.albumTitle())
                .param("duration", s.durationMs()).param("pos", position)
                .param("now", System.currentTimeMillis()).param("device", deviceId).update();
    }

    void moveItem(String itemId, String deviceId, String position) {
        jdbc.sql("UPDATE playlist_items SET position = :pos, updated_at = :now, device_id = :d, dirty = 1 WHERE id = :id")
                .param("pos", position).param("now", System.currentTimeMillis()).param("d", deviceId)
                .param("id", itemId).update();
    }

    boolean deleteItem(String playlistId, String itemId, String deviceId) {
        return jdbc.sql("""
                UPDATE playlist_items SET deleted = 1, updated_at = :now, device_id = :d, dirty = 1
                WHERE playlist_id = :p AND id = :id AND deleted = 0
                """)
                .param("now", System.currentTimeMillis()).param("d", deviceId)
                .param("p", playlistId).param("id", itemId).update() > 0;
    }

    private Playlist playlist(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new Playlist(rs.getString("id"), rs.getString("name"),
                Instant.ofEpochMilli(rs.getLong("created_at")), Instant.ofEpochMilli(rs.getLong("updated_at")));
    }

    private Item item(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new Item(rs.getString("id"), rs.getString("playlist_id"), rs.getString("position"), snapshot(rs));
    }

    private static TrackSnapshot snapshot(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new TrackSnapshot(rs.getString("track_key"), rs.getString("title"), rs.getString("artist_name"),
                rs.getString("album_title"), com.watersong.common.Rs.longOrNull(rs, "duration_ms"));
    }
}
