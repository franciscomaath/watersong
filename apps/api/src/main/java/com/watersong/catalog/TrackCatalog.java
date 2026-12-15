package com.watersong.catalog;

import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * Serviço público do módulo {@code catalog} para os demais módulos (playback, playlists):
 * eles nunca acessam o repositório do catálogo.
 */
@Service
public class TrackCatalog {

    private final CatalogRepository repository;

    TrackCatalog(CatalogRepository repository) {
        this.repository = repository;
    }

    /** Faixas por id, com {@code favorite} do usuário. Ids inexistentes ficam de fora. */
    public Map<Long, TrackDto> tracks(long userId, Collection<Long> ids) {
        Map<Long, TrackDto> result = new LinkedHashMap<>();
        for (TrackDto track : repository.tracksByIds(userId, new HashSet<>(ids))) {
            result.put(track.id(), track);
        }
        return result;
    }

    public boolean exists(long trackId) {
        return !repository.existingTrackIds(Set.of(trackId)).isEmpty();
    }

    /** Dos ids recebidos, os que existem. */
    public Set<Long> existing(Collection<Long> ids) {
        return new HashSet<>(repository.existingTrackIds(new HashSet<>(ids)));
    }
}
