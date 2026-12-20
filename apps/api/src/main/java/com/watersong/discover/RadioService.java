package com.watersong.discover;

import com.watersong.catalog.LibraryTrack;
import com.watersong.catalog.TrackCatalog;
import com.watersong.catalog.TrackDto;
import com.watersong.playback.PlayHistory;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Supplier;
import java.util.random.RandomGenerator;
import org.springframework.stereotype.Service;

/** Rádio infinita (contrato §3.10): pontuação simples + sorteio ponderado + regras de variedade. */
@Service
class RadioService {

    static final double ARTIST_SHARE = 0.30;
    /** Máximo de faixas de qualquer outro artista numa resposta. */
    static final int OTHER_ARTIST_MAX = 3;
    private static final long DAY = 86_400_000L;

    private final TrackCatalog catalog;
    private final PlayHistory history;
    private final DiscoverService discover;
    private volatile Supplier<RandomGenerator> random = ThreadLocalRandom::current;

    RadioService(TrackCatalog catalog, PlayHistory history, DiscoverService discover) {
        this.catalog = catalog;
        this.history = history;
        this.discover = discover;
    }

    void useRandom(Supplier<RandomGenerator> random) {
        this.random = random;
    }

    List<TrackDto> next(String userId, List<String> seedKeys, List<String> excludeKeys, String genre, Integer decade,
            int limit) {
        Clock clock = discover.clock();
        long now = clock.millis();
        int currentYear = java.time.LocalDate.now(clock).getYear();
        List<LibraryTrack> library = catalog.library(userId);
        Map<String, PlayHistory.Stats> stats = history.stats(userId, now);

        // sementes que existem aqui (a última da lista é a mais recente)
        Map<String, LibraryTrack> byKey = new HashMap<>();
        for (LibraryTrack t : library) {
            byKey.putIfAbsent(t.trackKey(), t);
        }
        List<LibraryTrack> seeds = new ArrayList<>();
        for (String key : seedKeys) {
            LibraryTrack t = byKey.get(key);
            if (t != null) {
                seeds.add(t);
            }
        }
        Set<Long> seedArtists = new HashSet<>();
        Set<String> seedGenres = new HashSet<>();
        Set<Integer> seedDecades = new HashSet<>();
        for (LibraryTrack s : seeds) {
            seedArtists.add(s.artistId());
            seedGenres.addAll(Tags.genres(s.genre()).keySet());
            Integer d = Tags.decade(s.year(), s.albumYear(), currentYear);
            if (d != null) {
                seedDecades.add(d);
            }
        }
        Long lastArtist = seeds.isEmpty() ? null : seeds.get(seeds.size() - 1).artistId();

        Set<String> excluded = new HashSet<>(excludeKeys);
        excluded.addAll(seedKeys);
        String genreKey = genre == null || genre.isBlank() ? null : Tags.genreKey(genre);
        boolean plain = seeds.isEmpty() && genreKey == null && decade == null;

        List<Candidate> preferred = new ArrayList<>();
        List<Candidate> fallback = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (LibraryTrack t : library) {
            if (excluded.contains(t.trackKey())) {
                continue;
            }
            Set<String> genreKeys = Tags.genres(t.genre()).keySet();
            Integer d = Tags.decade(t.year(), t.albumYear(), currentYear);
            if (genreKey != null && !genreKeys.contains(genreKey)) {
                continue;
            }
            if (decade != null && !decade.equals(d)) {
                continue;
            }
            if (!seen.add(t.trackKey())) {
                continue; // mesma faixa em duas pastas: vale uma só
            }
            PlayHistory.Stats s = stats.get(t.trackKey());
            double weight;
            if (plain) {
                weight = t.favorite() ? 2 : 1;
            } else {
                weight = 0.25;
                if (seedArtists.contains(t.artistId())) {
                    weight += 3;
                }
                if (genreKeys.stream().anyMatch(seedGenres::contains)) {
                    weight += 3;
                }
                if (d != null && seedDecades.contains(d)) {
                    weight += 1;
                }
                if (t.favorite()) {
                    weight += 1;
                }
                if (s != null && s.plays90() >= 3) {
                    weight += 0.5;
                }
            }
            Candidate c = new Candidate(t, weight, seedArtists.contains(t.artistId()));
            if (s != null && s.skips30() >= 2) {
                fallback.add(c);
            } else {
                preferred.add(c);
            }
        }

        int cap = (int) Math.floor(limit * ARTIST_SHARE);
        Picker picker = new Picker(random.get(), cap, lastArtist);
        List<LibraryTrack> picked = new ArrayList<>(picker.take(preferred, limit));
        if (picked.size() < limit) {
            picked.addAll(picker.take(fallback, limit - picked.size()));
        }
        Map<Long, TrackDto> dtos = catalog.tracks(userId, picked.stream().map(LibraryTrack::id).toList());
        List<TrackDto> result = new ArrayList<>();
        for (LibraryTrack t : picked) {
            TrackDto dto = dtos.get(t.id());
            if (dto != null) {
                result.add(dto);
            }
        }
        return result;
    }

    private record Candidate(LibraryTrack track, double weight, boolean seedArtist) {
    }

    /** Sorteio ponderado sem repetição, mantendo o estado (último artista, contagem do artista das sementes). */
    private static final class Picker {
        private final RandomGenerator random;
        private final int cap;
        private Long lastArtist;
        private final Map<Long, Integer> counts = new HashMap<>();

        Picker(RandomGenerator random, int cap, Long lastArtist) {
            this.random = random;
            this.cap = cap;
            this.lastArtist = lastArtist;
        }

        List<LibraryTrack> take(List<Candidate> candidates, int count) {
            List<Candidate> remaining = new ArrayList<>(candidates);
            List<LibraryTrack> out = new ArrayList<>();
            while (out.size() < count && !remaining.isEmpty()) {
                List<Candidate> eligible = eligible(remaining);
                double total = 0;
                for (Candidate c : eligible) {
                    total += c.weight();
                }
                double r = random.nextDouble() * total;
                Candidate chosen = eligible.get(eligible.size() - 1);
                for (Candidate c : eligible) {
                    r -= c.weight();
                    if (r < 0) {
                        chosen = c;
                        break;
                    }
                }
                remaining.remove(chosen);
                out.add(chosen.track());
                lastArtist = chosen.track().artistId();
                counts.merge(chosen.track().artistId(), 1, Integer::sum);
            }
            return out;
        }

        /** Aplica as regras de variedade; só relaxa quando não sobra outra opção. */
        private List<Candidate> eligible(List<Candidate> remaining) {
            List<Candidate> list = remaining;
            List<Candidate> withinCaps = list.stream().filter(c -> counts.getOrDefault(c.track().artistId(), 0)
                    < (c.seedArtist() ? cap : OTHER_ARTIST_MAX)).toList();
            if (!withinCaps.isEmpty()) {
                list = withinCaps;
            }
            if (lastArtist != null) {
                List<Candidate> different = list.stream().filter(c -> c.track().artistId() != lastArtist).toList();
                if (!different.isEmpty()) {
                    list = different;
                } else {
                    // só resta o mesmo artista nesta faixa de candidatas: procura outro artista fora do corte do 30%
                    List<Candidate> any = remaining.stream().filter(c -> c.track().artistId() != lastArtist).toList();
                    if (!any.isEmpty()) {
                        list = any;
                    }
                }
            }
            return list;
        }
    }
}
