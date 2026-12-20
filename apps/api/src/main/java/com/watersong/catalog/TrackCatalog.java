package com.watersong.catalog;

import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * Serviço público do módulo {@code catalog} para os demais módulos (playback, playlists):
 * eles nunca acessam o repositório do catálogo. Só enxerga faixas de pastas online e habilitadas.
 */
@Service
public class TrackCatalog {

    private final CatalogRepository repository;

    TrackCatalog(CatalogRepository repository) {
        this.repository = repository;
    }

    /** Faixas por id, com {@code favorite} do usuário. Ids inexistentes ficam de fora. */
    public Map<Long, TrackDto> tracks(String userId, Collection<Long> ids) {
        Map<Long, TrackDto> result = new LinkedHashMap<>();
        for (TrackDto track : repository.tracksByIds(userId, new HashSet<>(ids))) {
            result.put(track.id(), track);
        }
        return result;
    }

    public Optional<TrackDto> track(String userId, long id) {
        return Optional.ofNullable(tracks(userId, List.of(id)).get(id));
    }

    /** Todas as faixas visíveis, por id (ordem estável), com o favorito do usuário. */
    public List<LibraryTrack> library(String userId) {
        return repository.library(userId);
    }

    /** Resumo dos álbuns pedidos (só os que têm faixa visível). */
    public Map<Long, AlbumSummaryDto> albums(Collection<Long> ids) {
        Map<Long, AlbumSummaryDto> result = new LinkedHashMap<>();
        for (AlbumSummaryDto album : repository.albumsByIds(new HashSet<>(ids))) {
            result.put(album.id(), album);
        }
        return result;
    }

    /** Dos ids recebidos, os que existem. */
    public Set<Long> existing(Collection<Long> ids) {
        return new HashSet<>(repository.existingTrackIds(new HashSet<>(ids)));
    }

    /** Faixa local (a de duração mais próxima, se houver mais de uma) de uma chave. */
    public Optional<TrackDto> byKey(String userId, String trackKey, Long durationMs) {
        return resolver(userId, List.of(trackKey)).find(trackKey, durationMs);
    }

    public TrackResolver resolver(String userId, Collection<String> keys) {
        Map<String, List<TrackDto>> byKey = repository.tracksByKeys(userId, new HashSet<>(keys)).stream()
                .collect(Collectors.groupingBy(TrackDto::trackKey));
        return new TrackResolver(byKey);
    }
}
