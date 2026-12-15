package com.watersong.playlists;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Repositório interno do módulo {@code playlists}: todo acesso filtra pelo dono. */
@Repository
class PlaylistRepository {

    record Favorite(long trackId, Instant addedAt) {
    }

    record Playlist(long id, String name, Instant createdAt) {
    }

    record Entry(long playlistId, int position, long trackId) {
    }

    private final JdbcClient jdbc;

    PlaylistRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---- favoritos

    void addFavorite(long userId, long trackId) {
        jdbc.sql("INSERT INTO favorites (user_id, track_id) VALUES (:u, :t) ON CONFLICT DO NOTHING")
                .param("u", userId).param("t", trackId).update();
    }

    void removeFavorite(long userId, long trackId) {
        jdbc.sql("DELETE FROM favorites WHERE user_id = :u AND track_id = :t")
                .param("u", userId).param("t", trackId).update();
    }

    List<Favorite> favorites(long userId) {
        return jdbc.sql("SELECT track_id, created_at FROM favorites WHERE user_id = :u ORDER BY created_at DESC, track_id DESC")
                .param("u", userId)
                .query((rs, n) -> new Favorite(rs.getLong("track_id"), rs.getTimestamp("created_at").toInstant()))
                .list();
    }

    // ---- playlists

    List<Playlist> playlists(long ownerId) {
        return jdbc.sql("SELECT id, name, created_at FROM playlists WHERE owner_id = :o ORDER BY created_at DESC, id DESC")
                .param("o", ownerId).query(this::playlist).list();
    }

    Optional<Playlist> playlist(long ownerId, long id) {
        return jdbc.sql("SELECT id, name, created_at FROM playlists WHERE owner_id = :o AND id = :id")
                .param("o", ownerId).param("id", id).query(this::playlist).optional();
    }

    /** Trava a linha da playlist (serializa alterações nas posições). */
    Optional<Playlist> lockPlaylist(long ownerId, long id) {
        return jdbc.sql("SELECT id, name, created_at FROM playlists WHERE owner_id = :o AND id = :id FOR UPDATE")
                .param("o", ownerId).param("id", id).query(this::playlist).optional();
    }

    Playlist create(long ownerId, String name) {
        return jdbc.sql("INSERT INTO playlists (owner_id, name) VALUES (:o, :n) RETURNING id, name, created_at")
                .param("o", ownerId).param("n", name).query(this::playlist).single();
    }

    void rename(long id, String name) {
        jdbc.sql("UPDATE playlists SET name = :n WHERE id = :id").param("n", name).param("id", id).update();
    }

    void delete(long id) {
        jdbc.sql("DELETE FROM playlists WHERE id = :id").param("id", id).update();
    }

    List<Entry> entries(Collection<Long> playlistIds) {
        if (playlistIds.isEmpty()) {
            return List.of();
        }
        return jdbc.sql("SELECT playlist_id, position, track_id FROM playlist_tracks WHERE playlist_id IN (:ids) ORDER BY playlist_id, position")
                .param("ids", playlistIds)
                .query((rs, n) -> new Entry(rs.getLong("playlist_id"), rs.getInt("position"), rs.getLong("track_id")))
                .list();
    }

    int nextPosition(long playlistId) {
        return jdbc.sql("SELECT coalesce(max(position) + 1, 0) FROM playlist_tracks WHERE playlist_id = :p")
                .param("p", playlistId).query(Integer.class).single();
    }

    void addTrack(long playlistId, int position, long trackId) {
        jdbc.sql("INSERT INTO playlist_tracks (playlist_id, track_id, position) VALUES (:p, :t, :pos)")
                .param("p", playlistId).param("t", trackId).param("pos", position).update();
    }

    boolean removeTrackAt(long playlistId, int position) {
        int removed = jdbc.sql("DELETE FROM playlist_tracks WHERE playlist_id = :p AND position = :pos")
                .param("p", playlistId).param("pos", position).update();
        if (removed == 0) {
            return false;
        }
        // reposiciona em dois passos (via negativos) para não violar a chave primária no meio
        jdbc.sql("UPDATE playlist_tracks SET position = -position WHERE playlist_id = :p AND position > :pos")
                .param("p", playlistId).param("pos", position).update();
        jdbc.sql("UPDATE playlist_tracks SET position = -position - 1 WHERE playlist_id = :p AND position < 0")
                .param("p", playlistId).update();
        return true;
    }

    private Playlist playlist(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        Timestamp created = rs.getTimestamp("created_at");
        return new Playlist(rs.getLong("id"), rs.getString("name"), created.toInstant());
    }
}
