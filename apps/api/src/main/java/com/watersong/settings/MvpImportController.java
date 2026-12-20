package com.watersong.settings;

import com.watersong.catalog.TrackSnapshot;
import com.watersong.common.AppSettings;
import com.watersong.common.ValidationFailedException;
import com.watersong.library.TrackKey;
import com.watersong.playback.MvpPlayImporter;
import com.watersong.playlists.MvpDataImporter;
import com.watersong.users.AuthenticatedUser;
import com.watersong.users.UserAccounts;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Importa, uma única vez, favoritos, playlists e histórico exportados do MVP (contrato §3.7). A chave lógica é
 * calculada aqui, com a mesma regra do scanner; tudo entra pendente de envio ao hub.
 */
@RestController
@RequestMapping("/api/settings/import")
class MvpImportController {

    static final String FORMAT = "watersong-mvp-export";
    static final long MAX_BODY_BYTES = 50L * 1024 * 1024;
    static final String DONE_KEY = "mvp_import_done";

    record ExportUser(String username, String displayName) {
    }

    record ExportTrack(String username, String createdAt, String title, String artistName, String albumTitle,
                       Long durationMs) {
    }

    record ExportItem(String title, String artistName, String albumTitle, Long durationMs) {
    }

    record ExportPlaylist(String username, String name, String createdAt, List<ExportItem> items) {
    }

    record ExportPlay(String username, String startedAt, Long playedMs, String source, String title,
                      String artistName, String albumTitle, Long durationMs) {
    }

    record ExportFile(String format, Integer version, String exportedAt, List<ExportUser> users,
                      List<ExportTrack> favorites, List<ExportPlaylist> playlists, List<ExportPlay> plays) {
    }

    record Imported(int favorites, int playlists, int playlistItems, int plays) {
    }

    record Result(Imported imported, List<String> skippedUsers) {
    }

    private final UserAccounts accounts;
    private final AppSettings settings;
    private final MvpDataImporter data;
    private final MvpPlayImporter plays;
    private final TransactionTemplate tx;

    MvpImportController(UserAccounts accounts, AppSettings settings, MvpDataImporter data, MvpPlayImporter plays,
            TransactionTemplate tx) {
        this.accounts = accounts;
        this.settings = settings;
        this.data = data;
        this.plays = plays;
        this.tx = tx;
    }

    @PostMapping("/mvp")
    Result importMvp(@RequestBody ExportFile body, HttpServletRequest request) {
        if (request.getContentLengthLong() > MAX_BODY_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "O arquivo passa de 50 MB");
        }
        if (!FORMAT.equals(body.format()) || body.version() == null || body.version() != 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Arquivo inválido: esperado format \"" + FORMAT + "\" e version 1");
        }
        if (settings.get(DONE_KEY).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Os dados do MVP já foram importados");
        }
        Map<String, AuthenticatedUser> profiles = new LinkedHashMap<>();
        for (com.watersong.users.ProfileInfo u : accounts.profiles()) {
            profiles.put(u.username().toLowerCase(Locale.ROOT), accounts.find(u.username()).orElseThrow());
        }
        Plan plan = Plan.build(body, profiles);
        String deviceId = settings.deviceId();

        return tx.execute(status -> {
            if (settings.get(DONE_KEY).isPresent()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Os dados do MVP já foram importados");
            }
            int favorites = 0;
            int playlists = 0;
            int items = 0;
            for (Plan.Favorite f : plan.favorites) {
                if (data.importFavorite(f.user.id(), deviceId, f.snapshot, f.at)) {
                    favorites++;
                }
            }
            for (Plan.Playlist p : plan.playlists) {
                items += data.importPlaylist(p.user.id(), deviceId, p.name, p.at, p.items);
                playlists++;
            }
            for (Plan.Play p : plan.plays) {
                plays.importPlay(p.user.id(), deviceId, p.snapshot, p.at, p.playedMs, p.source);
            }
            settings.set(DONE_KEY, Instant.now().toString());
            return new Result(new Imported(favorites, playlists, items, plan.plays.size()),
                    List.copyOf(plan.skippedUsers));
        });
    }

    /** Arquivo já validado e convertido (chaves calculadas); nada é gravado antes de tudo estar certo. */
    private static final class Plan {

        record Favorite(AuthenticatedUser user, TrackSnapshot snapshot, long at) {
        }

        record Playlist(AuthenticatedUser user, String name, long at, List<TrackSnapshot> items) {
        }

        record Play(AuthenticatedUser user, TrackSnapshot snapshot, long at, long playedMs, String source) {
        }

        final List<Favorite> favorites = new ArrayList<>();
        final List<Playlist> playlists = new ArrayList<>();
        final List<Play> plays = new ArrayList<>();
        final Set<String> skippedUsers = new LinkedHashSet<>();
        private final Map<String, String> errors = new LinkedHashMap<>();

        static Plan build(ExportFile file, Map<String, AuthenticatedUser> profiles) {
            Plan plan = new Plan();
            List<ExportTrack> favs = file.favorites() == null ? List.of() : file.favorites();
            for (int i = 0; i < favs.size(); i++) {
                ExportTrack f = favs.get(i);
                AuthenticatedUser user = plan.user(f.username(), profiles);
                String path = "favorites[" + i + "]";
                TrackSnapshot s = plan.snapshot(path, f.title(), f.artistName(), f.albumTitle(), f.durationMs());
                Long at = plan.time(path + ".createdAt", f.createdAt());
                if (user != null && s != null && at != null) {
                    plan.favorites.add(new Favorite(user, s, at));
                }
            }
            List<ExportPlaylist> lists = file.playlists() == null ? List.of() : file.playlists();
            for (int i = 0; i < lists.size(); i++) {
                ExportPlaylist p = lists.get(i);
                AuthenticatedUser user = plan.user(p.username(), profiles);
                String path = "playlists[" + i + "]";
                if (p.name() == null || p.name().isBlank()) {
                    plan.errors.put(path + ".name", "obrigatório");
                }
                Long at = plan.time(path + ".createdAt", p.createdAt());
                List<TrackSnapshot> items = new ArrayList<>();
                List<ExportItem> raw = p.items() == null ? List.of() : p.items();
                for (int j = 0; j < raw.size(); j++) {
                    ExportItem it = raw.get(j);
                    TrackSnapshot s = plan.snapshot(path + ".items[" + j + "]", it.title(), it.artistName(),
                            it.albumTitle(), it.durationMs());
                    if (s != null) {
                        items.add(s);
                    }
                }
                if (user != null && at != null && p.name() != null && !p.name().isBlank()) {
                    plan.playlists.add(new Playlist(user, p.name().trim(), at, items));
                }
            }
            List<ExportPlay> played = file.plays() == null ? List.of() : file.plays();
            for (int i = 0; i < played.size(); i++) {
                ExportPlay p = played.get(i);
                AuthenticatedUser user = plan.user(p.username(), profiles);
                String path = "plays[" + i + "]";
                TrackSnapshot s = plan.snapshot(path, p.title(), p.artistName(), p.albumTitle(), p.durationMs());
                Long at = plan.time(path + ".startedAt", p.startedAt());
                if (user != null && s != null && at != null) {
                    plan.plays.add(new Play(user, s, at, p.playedMs() == null ? 0 : p.playedMs(), p.source()));
                }
            }
            if (!plan.errors.isEmpty()) {
                throw new ValidationFailedException(plan.errors);
            }
            return plan;
        }

        private AuthenticatedUser user(String username, Map<String, AuthenticatedUser> profiles) {
            if (username == null || username.isBlank()) {
                return null;
            }
            AuthenticatedUser user = profiles.get(username.trim().toLowerCase(Locale.ROOT));
            if (user == null) {
                skippedUsers.add(username.trim());
            }
            return user;
        }

        private TrackSnapshot snapshot(String path, String title, String artist, String album, Long duration) {
            if (title == null || title.isBlank()) {
                error(path + ".title", "obrigatório");
                return null;
            }
            if (artist == null || artist.isBlank()) {
                error(path + ".artistName", "obrigatório");
                return null;
            }
            return new TrackSnapshot(TrackKey.of(artist, title), title.trim(), artist.trim(),
                    album == null || album.isBlank() ? null : album.trim(), duration);
        }

        private Long time(String path, String text) {
            try {
                return Instant.parse(text).toEpochMilli();
            } catch (DateTimeParseException | NullPointerException e) {
                error(path, "data inválida (use o formato 2026-12-15T21:40:00.000Z)");
                return null;
            }
        }

        private void error(String path, String message) {
            if (errors.size() < 50) {
                errors.putIfAbsent(path, message);
            }
        }
    }
}
