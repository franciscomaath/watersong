package com.watersong.playback;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Repositório interno do módulo {@code playback}. */
@Repository
class PlayRepository {

    record Recent(long trackId, Instant playedAt, String source) {
    }

    private final JdbcClient jdbc;

    PlayRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    long insert(long userId, long trackId, Instant startedAt, long playedMs, String source) {
        return jdbc.sql("""
                INSERT INTO plays (user_id, track_id, started_at, played_ms, source)
                VALUES (:u, :t, :s, :p, :src) RETURNING id
                """)
                .param("u", userId).param("t", trackId).param("s", Timestamp.from(startedAt))
                .param("p", playedMs).param("src", source)
                .query(Long.class).single();
    }

    /** Uma reprodução por faixa (a mais recente), da mais nova para a mais velha. */
    List<Recent> recent(long userId, int limit) {
        return jdbc.sql("""
                SELECT track_id, started_at, source FROM (
                    SELECT DISTINCT ON (track_id) id, track_id, started_at, source
                    FROM plays WHERE user_id = :u
                    ORDER BY track_id, started_at DESC, id DESC
                ) latest
                ORDER BY started_at DESC, id DESC
                LIMIT :limit
                """)
                .param("u", userId).param("limit", limit)
                .query((rs, n) -> new Recent(rs.getLong("track_id"),
                        rs.getTimestamp("started_at").toInstant(), rs.getString("source")))
                .list();
    }
}
