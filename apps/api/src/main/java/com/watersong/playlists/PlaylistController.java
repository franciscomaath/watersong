package com.watersong.playlists;

import com.watersong.catalog.ResolvedTrack;
import com.watersong.catalog.TrackCatalog;
import com.watersong.catalog.TrackDto;
import com.watersong.catalog.TrackResolver;
import com.watersong.catalog.TrackSnapshot;
import com.watersong.common.AppSettings;
import com.watersong.common.FractionalIndex;
import com.watersong.users.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Playlists manuais. Itens guardam {@code trackKey} + cópia e ficam em ordem por índice fracionário.
 * Playlist de outro usuário responde 404, como se não existisse.
 */
@RestController
@RequestMapping("/api/playlists")
class PlaylistController {

    record NameRequest(@NotBlank(message = "não pode ser vazio")
                       @Size(max = 100, message = "no máximo 100 caracteres") String name) {

        NameRequest {
            name = name == null ? null : name.trim();
        }
    }

    record AddTracksRequest(@NotEmpty(message = "não pode ser vazio") List<@NotNull Long> trackIds) {
    }

    record MoveRequest(String afterItemId, String beforeItemId) {
    }

    record PlaylistSummaryDto(String id, String name, Instant createdAt, Instant updatedAt, int trackCount,
                              int availableCount, long durationMs, List<String> coverUrls) {
    }

    record PlaylistItemDto(String id, String position, String trackKey, String title, String artistName,
                           String albumTitle, Long durationMs, boolean available, TrackDto track) {
    }

    record PlaylistDetailDto(String id, String name, Instant createdAt, Instant updatedAt, int trackCount,
                             int availableCount, long durationMs, List<String> coverUrls,
                             List<PlaylistItemDto> items) {
    }

    private static final int MAX_COVERS = 4;

    private final PlaylistRepository repository;
    private final TrackCatalog catalog;
    private final AppSettings settings;

    PlaylistController(PlaylistRepository repository, TrackCatalog catalog, AppSettings settings) {
        this.repository = repository;
        this.catalog = catalog;
        this.settings = settings;
    }

    @GetMapping
    List<PlaylistSummaryDto> list(@AuthenticationPrincipal AuthenticatedUser user) {
        List<PlaylistRepository.Playlist> playlists = repository.playlists(user.id());
        List<PlaylistRepository.Item> items = repository.items(playlists.stream().map(PlaylistRepository.Playlist::id).toList());
        TrackResolver resolver = resolver(user, items);
        Map<String, List<PlaylistRepository.Item>> byPlaylist = items.stream()
                .collect(Collectors.groupingBy(PlaylistRepository.Item::playlistId));
        return playlists.stream()
                .map(p -> summary(p, resolve(byPlaylist.getOrDefault(p.id(), List.of()), resolver)))
                .toList();
    }

    @PostMapping
    ResponseEntity<PlaylistSummaryDto> create(@AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody NameRequest body) {
        PlaylistRepository.Playlist playlist = repository.create(user.id(), settings.deviceId(), body.name());
        return ResponseEntity.created(URI.create("/api/playlists/" + playlist.id()))
                .body(summary(playlist, List.of()));
    }

    @GetMapping("/{id}")
    PlaylistDetailDto get(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id) {
        return detail(user, repository.playlist(user.id(), id).orElseThrow(() -> notFound(id)));
    }

    @PatchMapping("/{id}")
    @Transactional
    PlaylistSummaryDto rename(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id,
            @Valid @RequestBody NameRequest body) {
        repository.playlist(user.id(), id).orElseThrow(() -> notFound(id));
        repository.rename(id, settings.deviceId(), body.name());
        PlaylistRepository.Playlist renamed = repository.playlist(user.id(), id).orElseThrow(() -> notFound(id));
        List<PlaylistRepository.Item> items = repository.items(List.of(id));
        return summary(renamed, resolve(items, resolver(user, items)));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void delete(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id) {
        repository.playlist(user.id(), id).orElseThrow(() -> notFound(id));
        repository.delete(id, settings.deviceId());
    }

    @PostMapping("/{id}/items")
    @Transactional
    PlaylistDetailDto addItems(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id,
            @Valid @RequestBody AddTracksRequest body) {
        PlaylistRepository.Playlist playlist = repository.playlist(user.id(), id).orElseThrow(() -> notFound(id));
        Set<Long> distinct = new LinkedHashSet<>(body.trackIds());
        Map<Long, TrackDto> tracks = catalog.tracks(user.id(), distinct);
        for (Long trackId : distinct) {
            if (!tracks.containsKey(trackId)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Faixa " + trackId + " não existe");
            }
        }
        List<PlaylistRepository.Item> current = repository.items(List.of(id));
        String last = current.isEmpty() ? null : current.get(current.size() - 1).position();
        for (Long trackId : body.trackIds()) {
            last = FractionalIndex.between(last, null);
            repository.addItem(user.id(), settings.deviceId(), id, TrackSnapshot.of(tracks.get(trackId)), last);
        }
        repository.touch(id, settings.deviceId());
        return detail(user, repository.playlist(user.id(), playlist.id()).orElseThrow());
    }

    @PatchMapping("/{id}/items/{itemId}")
    @Transactional
    PlaylistDetailDto move(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id,
            @PathVariable String itemId, @RequestBody MoveRequest body) {
        PlaylistRepository.Playlist playlist = repository.playlist(user.id(), id).orElseThrow(() -> notFound(id));
        repository.item(id, itemId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item " + itemId + " não existe"));
        // ordem atual sem o item que vai mudar de lugar
        List<PlaylistRepository.Item> others = repository.items(List.of(id)).stream()
                .filter(i -> !i.id().equals(itemId)).toList();
        int afterIndex = indexOf(others, body.afterItemId(), "afterItemId");
        int beforeIndex = indexOf(others, body.beforeItemId(), "beforeItemId");
        boolean consecutive = switch ((afterIndex >= 0 ? 1 : 0) + (beforeIndex >= 0 ? 2 : 0)) {
            case 0 -> others.isEmpty();
            case 1 -> afterIndex == others.size() - 1;
            case 2 -> beforeIndex == 0;
            default -> beforeIndex == afterIndex + 1;
        };
        if (!consecutive) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "afterItemId e beforeItemId devem ser vizinhos na ordem atual da playlist");
        }
        String position = FractionalIndex.between(
                afterIndex >= 0 ? others.get(afterIndex).position() : null,
                beforeIndex >= 0 ? others.get(beforeIndex).position() : null);
        repository.moveItem(itemId, settings.deviceId(), position);
        repository.touch(id, settings.deviceId());
        return detail(user, repository.playlist(user.id(), playlist.id()).orElseThrow());
    }

    @DeleteMapping("/{id}/items/{itemId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void removeItem(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id,
            @PathVariable String itemId) {
        repository.playlist(user.id(), id).orElseThrow(() -> notFound(id));
        if (!repository.deleteItem(id, itemId, settings.deviceId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Item " + itemId + " não existe na playlist " + id);
        }
        repository.touch(id, settings.deviceId());
    }

    private static int indexOf(List<PlaylistRepository.Item> items, String itemId, String field) {
        if (itemId == null) {
            return -1;
        }
        for (int i = 0; i < items.size(); i++) {
            if (items.get(i).id().equals(itemId)) {
                return i;
            }
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                field + " não é um item desta playlist (ou é o próprio item movido)");
    }

    private TrackResolver resolver(AuthenticatedUser user, List<PlaylistRepository.Item> items) {
        return catalog.resolver(user.id(), items.stream().map(i -> i.snapshot().trackKey()).toList());
    }

    private record Entry(PlaylistRepository.Item item, ResolvedTrack resolved) {
    }

    private static List<Entry> resolve(List<PlaylistRepository.Item> items, TrackResolver resolver) {
        return items.stream().map(i -> new Entry(i, resolver.resolve(i.snapshot()))).toList();
    }

    private PlaylistDetailDto detail(AuthenticatedUser user, PlaylistRepository.Playlist playlist) {
        List<PlaylistRepository.Item> items = repository.items(List.of(playlist.id()));
        List<Entry> entries = resolve(items, resolver(user, items));
        PlaylistSummaryDto summary = summary(playlist, entries);
        List<PlaylistItemDto> dtos = entries.stream()
                .map(e -> new PlaylistItemDto(e.item().id(), e.item().position(), e.resolved().trackKey(),
                        e.resolved().title(), e.resolved().artistName(), e.resolved().albumTitle(),
                        e.resolved().durationMs(), e.resolved().available(), e.resolved().track()))
                .toList();
        return new PlaylistDetailDto(summary.id(), summary.name(), summary.createdAt(), summary.updatedAt(),
                summary.trackCount(), summary.availableCount(), summary.durationMs(), summary.coverUrls(), dtos);
    }

    private static PlaylistSummaryDto summary(PlaylistRepository.Playlist playlist, List<Entry> entries) {
        long duration = 0;
        int available = 0;
        List<String> covers = new ArrayList<>();
        for (Entry entry : entries) {
            if (entry.resolved().durationMs() != null) {
                duration += entry.resolved().durationMs();
            }
            TrackDto track = entry.resolved().track();
            if (track == null) {
                continue;
            }
            available++;
            if (track.coverUrl() != null && covers.size() < MAX_COVERS && !covers.contains(track.coverUrl())) {
                covers.add(track.coverUrl());
            }
        }
        return new PlaylistSummaryDto(playlist.id(), playlist.name(), playlist.createdAt(), playlist.updatedAt(),
                entries.size(), available, duration, covers);
    }

    private static ResponseStatusException notFound(String id) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Playlist " + id + " não existe");
    }
}
