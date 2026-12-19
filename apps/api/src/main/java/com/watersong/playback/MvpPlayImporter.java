package com.watersong.playback;

import com.watersong.catalog.TrackSnapshot;
import com.watersong.common.Ids;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Serviço público do módulo {@code playback} para a importação do histórico do MVP (pendente de envio). */
@Service
public class MvpPlayImporter {

    private static final Set<String> SOURCES = Set.of("album", "playlist", "search", "artist", "queue");

    private final JdbcClient jdbc;

    MvpPlayImporter(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void importPlay(String userId, String deviceId, TrackSnapshot s, long startedAtMs, long playedMs,
            String source) {
        jdbc.sql("""
                INSERT INTO plays (id, user_id, track_key, title, artist_name, album_title, duration_ms,
                                   started_at, played_ms, source, updated_at, deleted, device_id, dirty)
                VALUES (:id, :u, :key, :title, :artist, :album, :duration, :at, :played, :source, :at, 0, :device, 1)
                """)
                .param("id", Ids.uuidV7(startedAtMs)).param("u", userId).param("key", s.trackKey())
                .param("title", s.title()).param("artist", s.artistName()).param("album", s.albumTitle())
                .param("duration", s.durationMs()).param("at", startedAtMs).param("played", Math.max(0, playedMs))
                .param("source", source != null && SOURCES.contains(source) ? source : "queue")
                .param("device", deviceId).update();
    }
}
