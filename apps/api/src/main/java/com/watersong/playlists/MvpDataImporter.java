package com.watersong.playlists;

import com.watersong.catalog.TrackSnapshot;
import com.watersong.common.FractionalIndex;
import com.watersong.common.Ids;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Serviço público do módulo {@code playlists} para a importação dos dados do MVP: grava favoritos e playlists
 * já com a chave lógica, tudo marcado como pendente de envio ({@code dirty = 1}).
 */
@Service
public class MvpDataImporter {

    private final JdbcClient jdbc;

    MvpDataImporter(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Devolve {@code true} se o favorito entrou; {@code false} se o perfil já tinha essa chave. */
    public boolean importFavorite(String userId, String deviceId, TrackSnapshot s, long createdAtMs) {
        return jdbc.sql("""
                INSERT INTO favorites (id, user_id, track_key, title, artist_name, album_title, duration_ms,
                                       created_at, updated_at, deleted, device_id, dirty)
                VALUES (:id, :u, :key, :title, :artist, :album, :duration, :at, :at, 0, :device, 1)
                ON CONFLICT (user_id, track_key) DO NOTHING
                """)
                .param("id", Ids.uuidV7(createdAtMs)).param("u", userId).param("key", s.trackKey())
                .param("title", s.title()).param("artist", s.artistName()).param("album", s.albumTitle())
                .param("duration", s.durationMs()).param("at", createdAtMs).param("device", deviceId)
                .update() > 0;
    }

    /** Cria a playlist com os itens na ordem recebida e devolve quantos itens entraram. */
    public int importPlaylist(String userId, String deviceId, String name, long createdAtMs, List<TrackSnapshot> items) {
        String playlistId = Ids.uuidV7(createdAtMs);
        jdbc.sql("""
                INSERT INTO playlists (id, user_id, name, created_at, updated_at, deleted, device_id, dirty)
                VALUES (:id, :u, :n, :at, :at, 0, :device, 1)
                """)
                .param("id", playlistId).param("u", userId).param("n", name).param("at", createdAtMs)
                .param("device", deviceId).update();
        String position = null;
        for (TrackSnapshot s : items) {
            position = FractionalIndex.between(position, null);
            jdbc.sql("""
                    INSERT INTO playlist_items (id, user_id, playlist_id, track_key, title, artist_name, album_title,
                                                duration_ms, position, updated_at, deleted, device_id, dirty)
                    VALUES (:id, :u, :p, :key, :title, :artist, :album, :duration, :pos, :at, 0, :device, 1)
                    """)
                    .param("id", Ids.uuidV7(createdAtMs)).param("u", userId).param("p", playlistId)
                    .param("key", s.trackKey()).param("title", s.title()).param("artist", s.artistName())
                    .param("album", s.albumTitle()).param("duration", s.durationMs()).param("pos", position)
                    .param("at", createdAtMs).param("device", deviceId).update();
        }
        return items.size();
    }
}
