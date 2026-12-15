package com.watersong.playlists;

import com.watersong.catalog.TrackCatalog;
import com.watersong.catalog.TrackDto;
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

/** Playlists manuais. Playlist de outro usuário responde 404, como se não existisse. */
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

    record PlaylistSummaryDto(long id, String name, Instant createdAt, int trackCount, long durationMs,
                              List<String> coverUrls) {
    }

    record PlaylistEntryDto(int position, TrackDto track) {
    }

    record PlaylistDetailDto(long id, String name, Instant createdAt, int trackCount, long durationMs,
                             List<String> coverUrls, List<PlaylistEntryDto> tracks) {
    }

    private static final int MAX_COVERS = 4;

    private final PlaylistRepository repository;
    private final TrackCatalog catalog;

    PlaylistController(PlaylistRepository repository, TrackCatalog catalog) {
        this.repository = repository;
        this.catalog = catalog;
    }

    @GetMapping
    List<PlaylistSummaryDto> list(@AuthenticationPrincipal AuthenticatedUser user) {
        List<PlaylistRepository.Playlist> playlists = repository.playlists(user.id());
        List<PlaylistRepository.Entry> entries = repository.entries(playlists.stream().map(PlaylistRepository.Playlist::id).toList());
        Map<Long, TrackDto> tracks = catalog.tracks(user.id(), entries.stream().map(PlaylistRepository.Entry::trackId).toList());
        Map<Long, List<PlaylistRepository.Entry>> byPlaylist = entries.stream()
                .collect(Collectors.groupingBy(PlaylistRepository.Entry::playlistId));
        return playlists.stream()
                .map(p -> summary(p, byPlaylist.getOrDefault(p.id(), List.of()), tracks))
                .toList();
    }

    @PostMapping
    ResponseEntity<PlaylistSummaryDto> create(@AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody NameRequest body) {
        PlaylistRepository.Playlist playlist = repository.create(user.id(), body.name());
        return ResponseEntity.created(URI.create("/api/playlists/" + playlist.id()))
                .body(summary(playlist, List.of(), Map.of()));
    }

    @GetMapping("/{id}")
    PlaylistDetailDto get(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long id) {
        return detail(user, repository.playlist(user.id(), id).orElseThrow(() -> notFound(id)));
    }

    @PatchMapping("/{id}")
    @Transactional
    PlaylistSummaryDto rename(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long id,
            @Valid @RequestBody NameRequest body) {
        PlaylistRepository.Playlist playlist = repository.playlist(user.id(), id).orElseThrow(() -> notFound(id));
        repository.rename(id, body.name());
        PlaylistRepository.Playlist renamed = new PlaylistRepository.Playlist(id, body.name(), playlist.createdAt());
        List<PlaylistRepository.Entry> entries = repository.entries(List.of(id));
        Map<Long, TrackDto> tracks = catalog.tracks(user.id(), entries.stream().map(PlaylistRepository.Entry::trackId).toList());
        return summary(renamed, entries, tracks);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long id) {
        repository.playlist(user.id(), id).orElseThrow(() -> notFound(id));
        repository.delete(id);
    }

    @PostMapping("/{id}/tracks")
    @Transactional
    PlaylistDetailDto addTracks(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long id,
            @Valid @RequestBody AddTracksRequest body) {
        PlaylistRepository.Playlist playlist = repository.lockPlaylist(user.id(), id).orElseThrow(() -> notFound(id));
        Set<Long> existing = catalog.existing(body.trackIds());
        for (Long trackId : new LinkedHashSet<>(body.trackIds())) {
            if (!existing.contains(trackId)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Faixa " + trackId + " não existe");
            }
        }
        int position = repository.nextPosition(id);
        for (Long trackId : body.trackIds()) {
            repository.addTrack(id, position++, trackId);
        }
        return detail(user, playlist);
    }

    @DeleteMapping("/{id}/tracks/{position}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void removeTrack(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long id,
            @PathVariable int position) {
        repository.lockPlaylist(user.id(), id).orElseThrow(() -> notFound(id));
        if (!repository.removeTrackAt(id, position)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "Posição " + position + " não existe na playlist " + id);
        }
    }

    private PlaylistDetailDto detail(AuthenticatedUser user, PlaylistRepository.Playlist playlist) {
        List<PlaylistRepository.Entry> entries = repository.entries(List.of(playlist.id()));
        Map<Long, TrackDto> tracks = catalog.tracks(user.id(), entries.stream().map(PlaylistRepository.Entry::trackId).toList());
        PlaylistSummaryDto summary = summary(playlist, entries, tracks);
        List<PlaylistEntryDto> items = entries.stream()
                .filter(e -> tracks.containsKey(e.trackId()))
                .map(e -> new PlaylistEntryDto(e.position(), tracks.get(e.trackId())))
                .toList();
        return new PlaylistDetailDto(summary.id(), summary.name(), summary.createdAt(), summary.trackCount(),
                summary.durationMs(), summary.coverUrls(), items);
    }

    private static PlaylistSummaryDto summary(PlaylistRepository.Playlist playlist,
            List<PlaylistRepository.Entry> entries, Map<Long, TrackDto> tracks) {
        long duration = 0;
        int count = 0;
        List<String> covers = new ArrayList<>();
        for (PlaylistRepository.Entry entry : entries) {
            TrackDto track = tracks.get(entry.trackId());
            if (track == null) {
                continue;
            }
            count++;
            duration += track.durationMs();
            if (track.coverUrl() != null && covers.size() < MAX_COVERS && !covers.contains(track.coverUrl())) {
                covers.add(track.coverUrl());
            }
        }
        return new PlaylistSummaryDto(playlist.id(), playlist.name(), playlist.createdAt(), count, duration, covers);
    }

    private static ResponseStatusException notFound(long id) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Playlist " + id + " não existe");
    }
}
