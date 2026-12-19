package com.watersong.playback;

import com.watersong.catalog.ResolvedTrack;
import com.watersong.catalog.TrackCatalog;
import com.watersong.catalog.TrackDto;
import com.watersong.catalog.TrackResolver;
import com.watersong.catalog.TrackSnapshot;
import com.watersong.common.AppSettings;
import com.watersong.users.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Histórico de reprodução: um registro por reprodução, sempre do usuário da sessão. */
@RestController
@RequestMapping("/api/plays")
class PlaybackController {

    private static final int MAX_RECENT = 100;

    record PlayRequest(
            @NotNull(message = "obrigatório") Long trackId,
            @NotNull(message = "obrigatório")
            @Pattern(regexp = "album|playlist|search|artist|queue",
                    message = "deve ser album, playlist, search, artist ou queue") String source,
            Instant startedAt,
            @NotNull(message = "obrigatório") @Min(value = 0, message = "não pode ser negativo") Long playedMs) {
    }

    record PlayCreated(String id) {
    }

    record RecentPlay(Instant playedAt, String source, String trackKey, String title, String artistName,
                      String albumTitle, Long durationMs, boolean available, TrackDto track) {
    }

    private final PlayRepository plays;
    private final TrackCatalog catalog;
    private final AppSettings settings;

    PlaybackController(PlayRepository plays, TrackCatalog catalog, AppSettings settings) {
        this.plays = plays;
        this.catalog = catalog;
        this.settings = settings;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    PlayCreated record(@AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody PlayRequest body) {
        TrackDto track = catalog.track(user.id(), body.trackId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Faixa " + body.trackId() + " não existe"));
        Instant startedAt = body.startedAt() != null ? body.startedAt()
                : Instant.now().minusMillis(body.playedMs());
        return new PlayCreated(plays.insert(user.id(), settings.deviceId(), TrackSnapshot.of(track), startedAt,
                body.playedMs(), body.source()));
    }

    @GetMapping("/recent")
    List<RecentPlay> recent(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "20") int limit) {
        if (limit < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "limit deve ser maior que 0");
        }
        List<PlayRepository.Recent> recent = plays.recent(user.id(), Math.min(limit, MAX_RECENT));
        TrackResolver resolver = catalog.resolver(user.id(),
                recent.stream().map(r -> r.snapshot().trackKey()).toList());
        return recent.stream().map(r -> {
            ResolvedTrack item = resolver.resolve(r.snapshot());
            return new RecentPlay(r.playedAt(), r.source(), item.trackKey(), item.title(), item.artistName(),
                    item.albumTitle(), item.durationMs(), item.available(), item.track());
        }).toList();
    }
}
