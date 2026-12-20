package com.watersong.discover;

import com.watersong.catalog.AlbumSummaryDto;
import com.watersong.catalog.LibraryTrack;
import com.watersong.catalog.TrackCatalog;
import com.watersong.playback.PlayHistory;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.TreeMap;
import org.springframework.stereotype.Service;

/** Início vivo (contrato §3.10): tudo sorteado com semente de perfil + data local. */
@Service
class DiscoverService {

    static final int MIN_TRACKS = 10;
    static final int MAX_GENRES = 8;
    static final int MAX_ALBUMS = 12;
    private static final long DAY = 86_400_000L;

    private final TrackCatalog catalog;
    private final PlayHistory history;
    private volatile Clock clock = Clock.systemDefaultZone();

    DiscoverService(TrackCatalog catalog, PlayHistory history) {
        this.catalog = catalog;
        this.history = history;
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    Clock clock() {
        return clock;
    }

    DiscoverDtos.Home home(String userId) {
        LocalDate today = LocalDate.now(clock);
        long now = clock.millis();
        List<LibraryTrack> tracks = catalog.library(userId);
        if (tracks.isEmpty()) {
            return new DiscoverDtos.Home(today.toString(), null, List.of(), List.of(), List.of());
        }
        Map<String, PlayHistory.Stats> stats = history.stats(userId, now);

        // álbuns visíveis: sem tag nenhuma ainda aparecem em featured e rediscover
        Map<Long, Boolean> albumCover = new TreeMap<>();
        Map<Long, Long> albumLastPlay = new HashMap<>();
        for (LibraryTrack t : tracks) {
            albumCover.merge(t.albumId(), t.albumHasCover(), Boolean::logicalOr);
            PlayHistory.Stats s = stats.get(t.trackKey());
            if (s != null) {
                albumLastPlay.merge(t.albumId(), s.lastStartedAt(), Math::max);
            }
        }
        List<Long> albumIds = new ArrayList<>(albumCover.keySet());

        // gêneros: chave -> faixas, e grafias mais comuns
        Map<String, Set<Long>> genreAlbums = new TreeMap<>();
        Map<String, Integer> genreCount = new HashMap<>();
        Map<String, Map<String, Integer>> spellings = new HashMap<>();
        Map<Integer, Set<Long>> decadeAlbums = new TreeMap<>();
        Map<Integer, Integer> decadeCount = new HashMap<>();
        int currentYear = today.getYear();
        for (LibraryTrack t : tracks) {
            for (Map.Entry<String, String> g : Tags.genres(t.genre()).entrySet()) {
                genreAlbums.computeIfAbsent(g.getKey(), k -> new LinkedHashSet<>()).add(t.albumId());
                genreCount.merge(g.getKey(), 1, Integer::sum);
                spellings.computeIfAbsent(g.getKey(), k -> new HashMap<>()).merge(g.getValue(), 1, Integer::sum);
            }
            Integer decade = Tags.decade(t.year(), t.albumYear(), currentYear);
            if (decade != null) {
                decadeAlbums.computeIfAbsent(decade, k -> new LinkedHashSet<>()).add(t.albumId());
                decadeCount.merge(decade, 1, Integer::sum);
            }
        }

        long seed = seed(userId, today);
        List<String> genreKeys = new ArrayList<>(genreCount.keySet());
        genreKeys.removeIf(k -> genreCount.get(k) < MIN_TRACKS);
        Map<String, String> names = new HashMap<>();
        for (String key : genreKeys) {
            names.put(key, spellings.get(key).entrySet().stream()
                    .max(Comparator.<Map.Entry<String, Integer>>comparingInt(Map.Entry::getValue)
                            .thenComparing(Map.Entry::getKey, Comparator.reverseOrder()))
                    .orElseThrow().getKey());
        }
        genreKeys.sort(Comparator.<String>comparingInt(genreCount::get).reversed()
                .thenComparing(names::get).thenComparing(k -> k));

        Map<Long, AlbumSummaryDto> summaries;
        List<DiscoverDtos.GenreRow> genres = new ArrayList<>();
        Map<String, List<Long>> genrePicks = new LinkedHashMap<>();
        for (String key : genreKeys.subList(0, Math.min(MAX_GENRES, genreKeys.size()))) {
            genrePicks.put(key, pick(genreAlbums.get(key), new Random(seed ^ ("g:" + key).hashCode()), MAX_ALBUMS));
        }
        Map<Integer, List<Long>> decadePicks = new LinkedHashMap<>();
        for (Map.Entry<Integer, Integer> d : new TreeMap<>(decadeCount).entrySet()) {
            if (d.getValue() >= MIN_TRACKS) {
                decadePicks.put(d.getKey(), pick(decadeAlbums.get(d.getKey()),
                        new Random(seed ^ ("d:" + d.getKey()).hashCode()), MAX_ALBUMS));
            }
        }

        // featured: com capa e sem play em 30 dias; depois relaxa
        long recent30 = now - 30 * DAY;
        long recent90 = now - 90 * DAY;
        List<Long> fresh30 = albumIds.stream().filter(a -> albumLastPlay.getOrDefault(a, 0L) < recent30).toList();
        List<Long> pool = new ArrayList<>(fresh30.stream().filter(albumCover::get).toList());
        if (pool.isEmpty()) {
            pool = new ArrayList<>(fresh30);
        }
        if (pool.isEmpty()) {
            pool = new ArrayList<>(albumIds.stream().filter(albumCover::get).toList());
        }
        if (pool.isEmpty()) {
            pool = new ArrayList<>(albumIds);
        }
        Long featuredId = pool.get(new Random(seed ^ "featured".hashCode()).nextInt(pool.size()));

        List<Long> old90 = new ArrayList<>(albumIds.stream()
                .filter(a -> albumLastPlay.getOrDefault(a, 0L) < recent90 && !a.equals(featuredId)).toList());
        List<Long> rediscoverIds = pick(old90, new Random(seed ^ "rediscover".hashCode()), MAX_ALBUMS);

        Set<Long> needed = new LinkedHashSet<>();
        needed.add(featuredId);
        genrePicks.values().forEach(needed::addAll);
        decadePicks.values().forEach(needed::addAll);
        needed.addAll(rediscoverIds);
        summaries = catalog.albums(needed);

        for (Map.Entry<String, List<Long>> e : genrePicks.entrySet()) {
            genres.add(new DiscoverDtos.GenreRow(names.get(e.getKey()), genreCount.get(e.getKey()),
                    albums(summaries, e.getValue())));
        }
        List<DiscoverDtos.DecadeRow> decades = new ArrayList<>();
        for (Map.Entry<Integer, List<Long>> e : decadePicks.entrySet()) {
            decades.add(new DiscoverDtos.DecadeRow(e.getKey(), decadeCount.get(e.getKey()), albums(summaries, e.getValue())));
        }
        return new DiscoverDtos.Home(today.toString(), summaries.get(featuredId), genres, decades,
                albums(summaries, rediscoverIds));
    }

    private static List<AlbumSummaryDto> albums(Map<Long, AlbumSummaryDto> summaries, List<Long> ids) {
        return ids.stream().map(summaries::get).filter(java.util.Objects::nonNull).toList();
    }

    /** Sorteio estável: ordena os ids e embaralha com o gerador semeado. */
    private static List<Long> pick(java.util.Collection<Long> ids, Random random, int max) {
        List<Long> list = new ArrayList<>(ids);
        Collections.sort(list);
        Collections.shuffle(list, random);
        return new ArrayList<>(list.subList(0, Math.min(max, list.size())));
    }

    private static long seed(String userId, LocalDate date) {
        long h = 1125899906842597L;
        for (char c : (userId + "|" + date).toCharArray()) {
            h = 31 * h + c;
        }
        return h;
    }
}
