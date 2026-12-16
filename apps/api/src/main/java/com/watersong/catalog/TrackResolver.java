package com.watersong.catalog;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Resolve chaves em faixas locais. Havendo mais de uma faixa com a mesma chave, vale a de duração
 * mais próxima da cópia (empate: menor id).
 */
public final class TrackResolver {

    private final Map<String, List<TrackDto>> byKey;

    TrackResolver(Map<String, List<TrackDto>> byKey) {
        this.byKey = byKey;
    }

    public Optional<TrackDto> find(String trackKey, Long durationMs) {
        List<TrackDto> candidates = byKey.getOrDefault(trackKey, List.of());
        TrackDto best = null;
        for (TrackDto candidate : candidates) {
            if (best == null || closer(candidate, best, durationMs)) {
                best = candidate;
            }
        }
        return Optional.ofNullable(best);
    }

    public ResolvedTrack resolve(TrackSnapshot snapshot) {
        return ResolvedTrack.of(snapshot, find(snapshot.trackKey(), snapshot.durationMs()).orElse(null));
    }

    private static boolean closer(TrackDto candidate, TrackDto best, Long durationMs) {
        long dc = durationMs == null ? 0 : Math.abs(candidate.durationMs() - durationMs);
        long db = durationMs == null ? 0 : Math.abs(best.durationMs() - durationMs);
        return dc < db || (dc == db && candidate.id() < best.id());
    }
}
