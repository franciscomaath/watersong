package com.watersong.playback;

import com.watersong.catalog.TrackSnapshot;
import com.watersong.common.Ids;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Repositório interno do módulo {@code playback}. */
@Repository
class PlayRepository {

    record Recent(Instant playedAt, String source, TrackSnapshot snapshot) {
    }

    private final JdbcClient jdbc;

    PlayRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    String insert(String userId, String deviceId, TrackSnapshot snapshot, Instant startedAt, long playedMs,
            String source) {
        String id = Ids.uuidV7();
        long now = System.currentTimeMillis();
        jdbc.sql("""
                INSERT INTO plays (id, user_id, track_key, title, artist_name, album_title, duration_ms,
                                   started_at, played_ms, source, updated_at, deleted, device_id, dirty)
                VALUES (:id, :u, :key, :title, :artist, :album, :duration, :started, :played, :source, :now, 0,
                        :device, 1)
                """)
                .param("id", id).param("u", userId).param("key", snapshot.trackKey())
                .param("title", snapshot.title()).param("artist", snapshot.artistName())
                .param("album", snapshot.albumTitle()).param("duration", snapshot.durationMs())
                .param("started", startedAt.toEpochMilli()).param("played", playedMs).param("source", source)
                .param("now", now).param("device", deviceId)
                .update();
        return id;
    }

    /** Uma reprodução por chave (a mais recente), da mais nova para a mais velha. */
    List<Recent> recent(String userId, int limit) {
        return jdbc.sql("""
                SELECT p.started_at, p.source, p.track_key, p.title, p.artist_name, p.album_title, p.duration_ms
                FROM plays p
                WHERE p.user_id = :u AND p.deleted = 0
                  AND p.id = (SELECT p2.id FROM plays p2
                              WHERE p2.user_id = p.user_id AND p2.track_key = p.track_key AND p2.deleted = 0
                              ORDER BY p2.started_at DESC, p2.id DESC LIMIT 1)
                ORDER BY p.started_at DESC, p.id DESC
                LIMIT :limit
                """)
                .param("u", userId).param("limit", limit)
                .query((rs, n) -> new Recent(Instant.ofEpochMilli(rs.getLong("started_at")), rs.getString("source"),
                        new TrackSnapshot(rs.getString("track_key"), rs.getString("title"),
                                rs.getString("artist_name"), rs.getString("album_title"),
                                com.watersong.common.Rs.longOrNull(rs, "duration_ms"))))
                .list();
    }
}
