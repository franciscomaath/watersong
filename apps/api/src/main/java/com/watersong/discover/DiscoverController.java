package com.watersong.discover;

import com.watersong.catalog.TrackDto;
import com.watersong.common.ValidationFailedException;
import com.watersong.users.AuthenticatedUser;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class DiscoverController {

    private final DiscoverService discover;
    private final RadioService radio;

    DiscoverController(DiscoverService discover, RadioService radio) {
        this.discover = discover;
        this.radio = radio;
    }

    @GetMapping("/api/discover/home")
    DiscoverDtos.Home home(@AuthenticationPrincipal AuthenticatedUser user) {
        return discover.home(user.id());
    }

    @PostMapping("/api/radio/next")
    List<TrackDto> next(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestBody(required = false) DiscoverDtos.RadioRequest body) {
        DiscoverDtos.RadioRequest request = body == null
                ? new DiscoverDtos.RadioRequest(null, null, null, null, null) : body;
        List<String> seeds = request.seedTrackKeys() == null ? List.of() : request.seedTrackKeys();
        List<String> excludes = request.excludeTrackKeys() == null ? List.of() : request.excludeTrackKeys();
        int limit = request.limit() == null ? 20 : request.limit();
        Map<String, String> errors = new LinkedHashMap<>();
        if (seeds.size() > 5) {
            errors.put("seedTrackKeys", "no máximo 5 faixas");
        }
        if (excludes.size() > 500) {
            errors.put("excludeTrackKeys", "no máximo 500 faixas");
        }
        if (limit < 1 || limit > 50) {
            errors.put("limit", "de 1 a 50");
        }
        if (request.decade() != null && (request.decade() < 0 || request.decade() % 10 != 0)) {
            errors.put("decade", "deve ser múltiplo de 10 (ex.: 1980)");
        }
        if (seeds.stream().anyMatch(java.util.Objects::isNull) || excludes.stream().anyMatch(java.util.Objects::isNull)) {
            errors.put("seedTrackKeys", "chaves não podem ser nulas");
        }
        if (!errors.isEmpty()) {
            throw new ValidationFailedException(errors);
        }
        return radio.next(user.id(), seeds, excludes, request.genre(), request.decade(), limit);
    }
}
