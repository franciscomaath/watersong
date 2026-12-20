package com.watersong.playback;

import java.util.HashMap;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Serviço público do módulo {@code playback}: o que o perfil tocou e pulou (para descobrir e rádio). */
@Service
public class PlayHistory {

    /** Limite de "pulou" (contrato §3.10): menos de 30 s tocados e menos de 50% da duração. */
    public static final long SKIP_MS = 30_000;

    /** Por faixa: reproduções completas nos últimos 90 dias, puladas nos últimos 30 e o último início. */
    public record Stats(int plays90, int skips30, long lastStartedAt) {
    }

    private static final long DAY = 86_400_000L;

    private final JdbcClient jdbc;

    PlayHistory(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Estatísticas por {@code trackKey} do perfil; {@code lastStartedAt} vale para qualquer época. */
    public Map<String, Stats> stats(String userId, long nowMs) {
        long since90 = nowMs - 90 * DAY;
        long since30 = nowMs - 30 * DAY;
        Map<String, int[]> counts = new HashMap<>();
        Map<String, Long> last = new HashMap<>();
        jdbc.sql("SELECT track_key, started_at, played_ms, duration_ms FROM plays WHERE user_id = :u AND deleted = 0")
                .param("u", userId)
                .query(rs -> {
                    String key = rs.getString("track_key");
                    long started = rs.getLong("started_at");
                    long played = rs.getLong("played_ms");
                    long duration = rs.getLong("duration_ms");
                    boolean durationKnown = !rs.wasNull() && duration > 0;
                    last.merge(key, started, Math::max);
                    int[] c = counts.computeIfAbsent(key, k -> new int[2]);
                    if (isSkip(played, durationKnown ? duration : null)) {
                        if (started >= since30) {
                            c[1]++;
                        }
                    } else if (started >= since90) {
                        c[0]++;
                    }
                });
        Map<String, Stats> result = new HashMap<>();
        last.forEach((key, started) -> {
            int[] c = counts.get(key);
            result.put(key, new Stats(c[0], c[1], started));
        });
        return result;
    }

    /** Pulou = tocou menos de 30 s e menos de 50% da duração (sem duração: só o limite de 30 s). */
    public static boolean isSkip(long playedMs, Long durationMs) {
        return playedMs < SKIP_MS && (durationMs == null || playedMs * 2 < durationMs);
    }
}
