package com.watersong.playlists;

import com.watersong.catalog.ResolvedTrack;
import com.watersong.catalog.TrackCatalog;
import com.watersong.catalog.TrackDto;
import com.watersong.catalog.TrackResolver;
import com.watersong.catalog.TrackSnapshot;
import com.watersong.common.AppSettings;
import com.watersong.users.AuthenticatedUser;
import java.time.Instant;
import java.util.List;
import java.util.regex.Pattern;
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

/** Favoritos por {@code trackKey}, com cópia do título/artista (valem mesmo sem o arquivo no aparelho). */
@RestController
@RequestMapping("/api/favorites")
class FavoriteController {

    private static final Pattern KEY = Pattern.compile("[0-9a-f]{40}");

    record FavoriteDto(String id, Instant addedAt, String trackKey, String title, String artistName,
                       String albumTitle, Long durationMs, boolean available, TrackDto track) {
    }

    private final PlaylistRepository repository;
    private final TrackCatalog catalog;
    private final AppSettings settings;

    FavoriteController(PlaylistRepository repository, TrackCatalog catalog, AppSettings settings) {
        this.repository = repository;
        this.catalog = catalog;
        this.settings = settings;
    }

    @PutMapping("/{trackKey}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void add(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String trackKey) {
        checkKey(trackKey);
        TrackDto track = catalog.byKey(user.id(), trackKey, null)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Nenhuma faixa deste aparelho tem a chave " + trackKey));
        repository.addFavorite(user.id(), settings.deviceId(), TrackSnapshot.of(track));
    }

    /** Funciona mesmo sem a faixa no aparelho: é assim que se tira um favorito "não está neste aparelho". */
    @DeleteMapping("/{trackKey}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String trackKey) {
        checkKey(trackKey);
        repository.removeFavorite(user.id(), settings.deviceId(), trackKey);
    }

    @GetMapping
    List<FavoriteDto> list(@AuthenticationPrincipal AuthenticatedUser user) {
        List<PlaylistRepository.Favorite> favorites = repository.favorites(user.id());
        TrackResolver resolver = catalog.resolver(user.id(),
                favorites.stream().map(f -> f.snapshot().trackKey()).toList());
        return favorites.stream().map(f -> {
            ResolvedTrack item = resolver.resolve(f.snapshot());
            return new FavoriteDto(f.id(), f.addedAt(), item.trackKey(), item.title(), item.artistName(),
                    item.albumTitle(), item.durationMs(), item.available(), item.track());
        }).toList();
    }

    private static void checkKey(String trackKey) {
        if (!KEY.matcher(trackKey).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "trackKey deve ter 40 caracteres hexadecimais");
        }
    }
}
