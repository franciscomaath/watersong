package com.watersong.playback;

import com.watersong.catalog.TrackCatalog;
import com.watersong.catalog.TrackDto;
import com.watersong.users.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import java.util.Map;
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

    record PlayCreated(long id) {
    }

    record RecentPlay(Instant playedAt, String source, TrackDto track) {
    }

    private final PlayRepository plays;
    private final TrackCatalog catalog;

    PlaybackController(PlayRepository plays, TrackCatalog catalog) {
        this.plays = plays;
        this.catalog = catalog;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    PlayCreated record(@AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody PlayRequest body) {
        if (!catalog.exists(body.trackId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Faixa " + body.trackId() + " não existe");
        }
        Instant startedAt = body.startedAt() != null ? body.startedAt()
                : Instant.now().minusMillis(body.playedMs());
        return new PlayCreated(plays.insert(user.id(), body.trackId(), startedAt, body.playedMs(), body.source()));
    }

    @GetMapping("/recent")
    List<RecentPlay> recent(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "20") int limit) {
        if (limit < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "limit deve ser maior que 0");
        }
        List<PlayRepository.Recent> recent = plays.recent(user.id(), Math.min(limit, MAX_RECENT));
        Map<Long, TrackDto> tracks = catalog.tracks(user.id(), recent.stream().map(PlayRepository.Recent::trackId).toList());
        return recent.stream()
                .filter(r -> tracks.containsKey(r.trackId()))
                .map(r -> new RecentPlay(r.playedAt(), r.source(), tracks.get(r.trackId())))
                .toList();
    }
}
