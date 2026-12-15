package com.watersong.playlists;

import com.watersong.catalog.TrackCatalog;
import com.watersong.catalog.TrackDto;
import com.watersong.users.AuthenticatedUser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/favorites")
class FavoriteController {

    record FavoriteDto(Instant addedAt, TrackDto track) {
    }

    private final PlaylistRepository repository;
    private final TrackCatalog catalog;

    FavoriteController(PlaylistRepository repository, TrackCatalog catalog) {
        this.repository = repository;
        this.catalog = catalog;
    }

    @PutMapping("/{trackId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void add(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long trackId) {
        if (!catalog.exists(trackId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Faixa " + trackId + " não existe");
        }
        repository.addFavorite(user.id(), trackId);
    }

    @DeleteMapping("/{trackId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long trackId) {
        if (!catalog.exists(trackId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Faixa " + trackId + " não existe");
        }
        repository.removeFavorite(user.id(), trackId);
    }

    @GetMapping
    List<FavoriteDto> list(@AuthenticationPrincipal AuthenticatedUser user) {
        List<PlaylistRepository.Favorite> favorites = repository.favorites(user.id());
        Map<Long, TrackDto> tracks = catalog.tracks(user.id(),
                favorites.stream().map(PlaylistRepository.Favorite::trackId).toList());
        return favorites.stream()
                .filter(f -> tracks.containsKey(f.trackId()))
                .map(f -> new FavoriteDto(f.addedAt(), tracks.get(f.trackId())))
                .toList();
    }
}
