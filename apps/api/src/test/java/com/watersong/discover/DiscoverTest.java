package com.watersong.discover;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.watersong.support.Sessions;
import jakarta.servlet.http.Cookie;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.random.RandomGenerator;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** Início vivo e rádio (contrato §3.10) sobre uma biblioteca sintética própria (banco separado dos outros testes). */
@SpringBootTest
@AutoConfigureMockMvc
class DiscoverTest {

    private static final Path DATA = Path.of("target", "test-data", UUID.randomUUID().toString(), "data").toAbsolutePath();
    private static final Instant BASE = Instant.parse("2030-06-15T12:00:00Z");
    private static boolean seeded;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("watersong.data-dir", DATA::toString);
    }

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    DiscoverService discover;
    @Autowired
    RadioService radio;

    Cookie ana;
    String anaId;

    @BeforeEach
    void setUp() throws Exception {
        synchronized (DiscoverTest.class) {
            if (!seeded) {
                seedLibrary();
                seeded = true;
            }
        }
        discover.useClock(Clock.fixed(BASE, ZoneOffset.UTC));
        radio.useRandom(java.util.concurrent.ThreadLocalRandom::current);
        jdbc.update("DELETE FROM plays");
        jdbc.update("DELETE FROM favorites");
        jdbc.update("UPDATE library_roots SET enabled = 1, status = 'online'");
        ana = Sessions.login(mvc, Sessions.ANA);
        anaId = Sessions.idOf(mvc, Sessions.ANA);
    }

    @AfterEach
    void tearDown() {
        discover.useClock(Clock.systemDefaultZone());
        jdbc.update("UPDATE library_roots SET enabled = 1, status = 'online'");
    }

    // ---- dados

    private long artist(String name) {
        jdbc.update("INSERT OR IGNORE INTO artists (name, sort_name, name_normalized) VALUES (?, ?, ?)",
                name, name.toLowerCase(), name.toLowerCase());
        return jdbc.queryForObject("SELECT id FROM artists WHERE name = ?", Long.class, name);
    }

    private long album(long artistId, String title, Integer year, boolean cover) {
        jdbc.update("INSERT INTO albums (title, title_normalized, album_artist_id, year, cover_root_id, cover_path) "
                + "VALUES (?, ?, ?, ?, 1, ?)", title, title.toLowerCase(), artistId, year, cover ? "c/" + title + ".jpg" : null);
        return jdbc.queryForObject("SELECT max(id) FROM albums", Long.class);
    }

    private void tracks(String artist, String album, Integer albumYear, boolean cover, int count, String genre,
            Integer trackYear) {
        long a = artist(artist);
        long al = album(a, album, albumYear, cover);
        for (int i = 1; i <= count; i++) {
            String title = album + " " + i;
            jdbc.update("""
                    INSERT INTO tracks (root_id, rel_path, title, title_normalized, album_id, artist_id, track_no,
                                        duration_ms, genre, year, file_size, mtime, format, track_key)
                    VALUES (1, ?, ?, ?, ?, ?, ?, 200000, ?, ?, 1, 1, 'mp3', ?)
                    """, album + "/" + i + ".mp3", title, title.toLowerCase(), al, a, i, genre, trackYear, "key-" + title);
        }
    }

    private void seedLibrary() {
        jdbc.update("INSERT INTO library_roots (id, path, path_key, label, enabled, status) "
                + "VALUES (1, 'X:/fake', 'x:/fake', 'Fake', 1, 'online')");
        tracks("Alfa", "A1", 1985, true, 6, "Rock", null);
        tracks("Alfa", "A2", 1987, false, 6, "rock; Pop", null);
        tracks("Beta", "B1", 1995, true, 12, "Róck;(17)", 1993);
        tracks("Gama", "G1", 2005, false, 11, "MPB", null);
        tracks("Zeta", "Z1", 1999, true, 10, "Rock", 1999);
        tracks("Eps", "E1", 1985, false, 10, "Pop", null);
        tracks("Delta", "D1", null, false, 3, null, 3000); // ano fora do limite, sem gênero
    }

    private void play(String trackKey, long startedAt, long playedMs) {
        jdbc.update("""
                INSERT INTO plays (id, user_id, track_key, title, artist_name, duration_ms, started_at, played_ms,
                                   source, updated_at, deleted, device_id, dirty)
                VALUES (?, ?, ?, 't', 'a', 200000, ?, ?, 'queue', 1, 0, 'd', 0)
                """, UUID.randomUUID().toString(), anaId, trackKey, startedAt, playedMs);
    }

    private long daysAgo(int days) {
        return BASE.minus(days, ChronoUnit.DAYS).toEpochMilli();
    }

    // ---- home

    private String home(Cookie user) throws Exception {
        return mvc.perform(get("/api/discover/home").cookie(user)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }

    @Test
    void homeGroupsGenresAndDecadesWithMinimumTracks() throws Exception {
        String json = home(ana);
        assertThat(JsonPath.<String>read(json, "$.date")).isEqualTo("2030-06-15");
        assertThat(JsonPath.<List<String>>read(json, "$.genres[*].name")).containsExactly("Rock", "Pop", "MPB");
        assertThat(JsonPath.<List<Integer>>read(json, "$.genres[*].trackCount")).containsExactly(34, 16, 11);
        assertThat(JsonPath.<List<Integer>>read(json, "$.decades[*].decade")).containsExactly(1980, 1990, 2000);
        assertThat(JsonPath.<List<Integer>>read(json, "$.decades[*].trackCount")).containsExactly(22, 22, 11);
        // Pop = A2 (6) + E1 (10); álbuns são os que têm faixa do gênero
        List<String> popAlbums = JsonPath.read(json, "$.genres[1].albums[*].title");
        assertThat(popAlbums).containsExactlyInAnyOrder("A2", "E1");
        assertThat(JsonPath.<Object>read(json, "$.featured")).isNotNull();
    }

    @Test
    void genresAreLimitedToEightAndAlbumsToTwelve() throws Exception {
        for (int g = 1; g <= 9; g++) {
            tracks("Mix" + g, "M" + g, 2010, false, 10, "Gen" + g, 2010);
        }
        for (int i = 1; i <= 14; i++) {
            tracks("Many" + i, "Many" + i, 2012, false, 1, "Gen1", 2012);
        }
        try {
            String json = home(ana);
            assertThat(JsonPath.<List<Object>>read(json, "$.genres")).hasSize(8);
            assertThat(JsonPath.<List<Integer>>read(json, "$.genres[?(@.name=='Gen1')].albums.length()")).containsExactly(12);
            assertThat(JsonPath.<List<Object>>read(json, "$.rediscover")).hasSizeLessThanOrEqualTo(12);
        } finally {
            jdbc.update("DELETE FROM tracks WHERE title LIKE 'M%' OR title LIKE 'Many%'");
            jdbc.update("DELETE FROM albums WHERE title LIKE 'M%' OR title LIKE 'Many%'");
        }
    }

    @Test
    void sameProfileAndDaySameAnswerNextDayDifferent() throws Exception {
        String today = home(ana);
        assertThat(home(ana)).isEqualTo(today);
        boolean differs = false;
        for (int day = 1; day <= 6 && !differs; day++) {
            discover.useClock(Clock.fixed(BASE.plus(day, ChronoUnit.DAYS), ZoneOffset.UTC));
            String other = home(ana);
            differs = !strip(other).equals(strip(today));
        }
        assertThat(differs).as("algum dia seguinte sorteia diferente").isTrue();
        discover.useClock(Clock.fixed(BASE.plus(1, ChronoUnit.DAYS), ZoneOffset.UTC));
        assertThat(JsonPath.<String>read(home(ana), "$.date")).isEqualTo("2030-06-16");
    }

    @Test
    void differentProfilesDrawDifferently() throws Exception {
        Cookie beto = Sessions.login(mvc, Sessions.BETO);
        boolean differs = false;
        for (int day = 0; day < 6 && !differs; day++) {
            discover.useClock(Clock.fixed(BASE.plus(day, ChronoUnit.DAYS), ZoneOffset.UTC));
            differs = !strip(home(ana)).equals(strip(home(beto)));
        }
        assertThat(differs).isTrue();
    }

    private static String strip(String json) {
        return json.replaceAll("\"date\":\"[^\"]*\",?", "");
    }

    @Test
    void featuredPrefersAlbumsWithCoverAndWithoutRecentPlays() throws Exception {
        for (int i = 1; i <= 6; i++) {
            play("key-A1 " + i, daysAgo(1), 200000);
        }
        Set<String> featured = new HashSet<>();
        for (int day = 0; day < 15; day++) {
            discover.useClock(Clock.fixed(BASE.plus(day, ChronoUnit.DAYS), ZoneOffset.UTC));
            // A1 tocado há 1 dia: só sai do filtro de 30 dias depois do dia 29, então nunca no teste
            featured.add(JsonPath.read(home(ana), "$.featured.title"));
        }
        assertThat(featured).isSubsetOf("B1", "Z1").isNotEmpty();
    }

    @Test
    void rediscoverHasOnlyAlbumsNotPlayedIn90DaysAndNotFeatured() throws Exception {
        play("key-E1 1", daysAgo(10), 200000);
        play("key-G1 1", daysAgo(100), 200000);
        String json = home(ana);
        List<String> titles = JsonPath.read(json, "$.rediscover[*].title");
        String featured = JsonPath.read(json, "$.featured.title");
        assertThat(titles).doesNotContain("E1", featured).contains("G1");
        assertThat(titles).doesNotHaveDuplicates();
    }

    @Test
    void emptyLibraryReturnsEmptyListsAndNullFeatured() throws Exception {
        jdbc.update("UPDATE library_roots SET enabled = 0");
        mvc.perform(get("/api/discover/home").cookie(ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.featured").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.genres.length()").value(0))
                .andExpect(jsonPath("$.decades.length()").value(0))
                .andExpect(jsonPath("$.rediscover.length()").value(0))
                .andExpect(jsonPath("$.date").value("2030-06-15"));
        mvc.perform(post("/api/radio/next").cookie(ana).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void discoverRoutesNeedSession() throws Exception {
        mvc.perform(get("/api/discover/home")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/radio/next").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }

    // ---- rádio

    private List<Map<String, Object>> next(String body) throws Exception {
        String json = mvc.perform(post("/api/radio/next").cookie(ana).contentType(MediaType.APPLICATION_JSON)
                        .content(body)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$");
    }

    private static List<String> keys(List<Map<String, Object>> tracks) {
        return tracks.stream().map(t -> (String) t.get("trackKey")).toList();
    }

    @SuppressWarnings("unchecked")
    private static long artistId(Map<String, Object> track) {
        return ((Number) ((Map<String, Object>) track.get("artist")).get("id")).longValue();
    }

    @Test
    void radioDefaultsToTwentyAndNeverRepeatsTracks() throws Exception {
        List<Map<String, Object>> tracks = next("{}");
        assertThat(tracks).hasSize(20);
        assertThat(keys(tracks)).doesNotHaveDuplicates();
        assertThat(next("{\"limit\":50}")).hasSize(50);
        assertThat(next("{\"limit\":1}")).hasSize(1);
        // pode vir menos quando não sobra nada
        assertThat(next("{\"limit\":50,\"genre\":\"mpb\"}")).hasSize(11);
    }

    @Test
    void radioFiltersByGenreIgnoringCaseAndAccentsAndByDecade() throws Exception {
        for (String genre : new String[] {"rock", "ROCK", "Róck"}) {
            List<Map<String, Object>> tracks = next("{\"limit\":50,\"genre\":\"" + genre + "\"}");
            assertThat(tracks).hasSize(34); // todas as de Rock, e só elas
            assertThat(tracks).allSatisfy(t -> assertThat(String.valueOf(t.get("genre")).toLowerCase())
                    .matches(".*r[oó]ck.*"));
        }
        List<Map<String, Object>> eighties = next("{\"limit\":50,\"decade\":1980}");
        assertThat(eighties).hasSize(22);
        assertThat(eighties).allSatisfy(t -> assertThat(t.get("album").toString()).containsAnyOf("A1", "A2", "E1"));
        assertThat(next("{\"limit\":50,\"genre\":\"pop\",\"decade\":1980}")).hasSize(16);
        assertThat(next("{\"genre\":\"inexistente\"}")).isEmpty();
        assertThat(next("{\"decade\":1950}")).isEmpty();
    }

    @Test
    void radioNeverReturnsExcludedTracks() throws Exception {
        String excludeJson = "[\"key-A1 1\",\"key-A1 2\",\"key-A1 3\",\"key-B1 1\",\"key-B1 2\"]";
        for (int i = 0; i < 15; i++) {
            List<String> got = keys(next("{\"limit\":50,\"excludeTrackKeys\":" + excludeJson + "}"));
            assertThat(got).doesNotContain("key-A1 1", "key-A1 2", "key-A1 3", "key-B1 1", "key-B1 2");
        }
    }

    @Test
    void radioExcludesSeedsToo() throws Exception {
        for (int i = 0; i < 10; i++) {
            assertThat(keys(next("{\"seedTrackKeys\":[\"key-A1 1\"],\"limit\":50}"))).doesNotContain("key-A1 1");
        }
    }

    @Test
    void radioNeverPlaysSameArtistTwiceInARowIncludingTheLastSeed() throws Exception {
        for (int i = 0; i < 20; i++) {
            List<Map<String, Object>> tracks = next("{\"seedTrackKeys\":[\"key-E1 1\",\"key-A1 1\"],\"limit\":20}");
            long seedArtist = jdbc.queryForObject("SELECT artist_id FROM tracks WHERE track_key = 'key-A1 1'", Long.class);
            assertThat(artistId(tracks.get(0))).isNotEqualTo(seedArtist);
            for (int j = 1; j < tracks.size(); j++) {
                assertThat(artistId(tracks.get(j))).as("posição %d", j).isNotEqualTo(artistId(tracks.get(j - 1)));
            }
        }
    }

    @Test
    void radioKeepsSeedArtistToThirtyPercent() throws Exception {
        long alfa = jdbc.queryForObject("SELECT id FROM artists WHERE name = 'Alfa'", Long.class);
        for (int i = 0; i < 40; i++) {
            List<Map<String, Object>> tracks = next("{\"seedTrackKeys\":[\"key-A1 1\"],\"limit\":12}");
            long fromSeedArtist = tracks.stream().filter(t -> artistId(t) == alfa).count();
            assertThat(fromSeedArtist).isLessThanOrEqualTo(3);
        }
        // com limit 10: no máximo 3
        for (int i = 0; i < 20; i++) {
            long n = next("{\"seedTrackKeys\":[\"key-A1 1\"],\"limit\":10}").stream().filter(t -> artistId(t) == alfa).count();
            assertThat(n).isLessThanOrEqualTo(3);
        }
    }

    @Test
    void radioTakesAtMostThreeTracksFromAnyOtherArtist() throws Exception {
        long gama = jdbc.queryForObject("SELECT id FROM artists WHERE name = 'Gama'", Long.class);
        for (int i = 0; i < 40; i++) {
            for (String body : new String[] {"{\"limit\":15}", "{\"seedTrackKeys\":[\"key-G1 1\"],\"limit\":15}"}) {
                Map<Long, Long> perArtist = next(body).stream()
                        .collect(java.util.stream.Collectors.groupingBy(DiscoverTest::artistId, java.util.stream.Collectors.counting()));
                perArtist.forEach((artist, n) -> {
                    if (artist != gama || !body.contains("seed")) {
                        assertThat(n).isLessThanOrEqualTo(3L);
                    }
                });
            }
        }
    }

    @Test
    void seedsFavorTheirArtistGenreAndDecade() throws Exception {
        // sementes Gama (MPB, 2000) e, por último, Eps: a 1ª faixa não pode ser de Eps; Gama pesa 7 contra ~1 a 4 dos outros
        long gama = jdbc.queryForObject("SELECT id FROM artists WHERE name = 'Gama'", Long.class);
        int fromGama = 0;
        for (int i = 0; i < 100; i++) {
            if (artistId(next("{\"seedTrackKeys\":[\"key-G1 1\",\"key-E1 1\"],\"limit\":5}").get(0)) == gama) {
                fromGama++;
            }
        }
        assertThat(fromGama).isGreaterThan(40); // esperado ~53; sem pesos seria ~21
    }

    @Test
    void radioAvoidsTracksSkippedTwiceInThirtyDaysUnlessNothingElseIsLeft() throws Exception {
        play("key-E1 1", daysAgo(3), 5_000);
        play("key-E1 1", daysAgo(10), 8_000);
        play("key-E1 2", daysAgo(3), 5_000); // pulada só uma vez: pode voltar
        play("key-E1 3", daysAgo(40), 5_000);
        play("key-E1 3", daysAgo(50), 5_000); // antigas: não contam
        boolean secondSeen = false;
        for (int i = 0; i < 30; i++) {
            List<String> got = keys(next("{\"limit\":50}"));
            assertThat(got).doesNotContain("key-E1 1");
            secondSeen |= got.contains("key-E1 2");
        }
        assertThat(secondSeen).isTrue();
        // só ela sobra: volta
        StringBuilder popRest = new StringBuilder();
        for (int n = 1; n <= 6; n++) {
            popRest.append("\"key-A2 ").append(n).append("\",");
        }
        for (int n = 2; n <= 10; n++) {
            popRest.append("\"key-E1 ").append(n).append("\",");
        }
        popRest.setLength(popRest.length() - 1);
        assertThat(keys(next("{\"genre\":\"pop\",\"excludeTrackKeys\":[" + popRest + "]}"))).containsExactly("key-E1 1");
    }

    @Test
    void longPlaysAndFullListensDoNotCountAsSkips() throws Exception {
        play("key-E1 4", daysAgo(3), 100_000);
        play("key-E1 4", daysAgo(4), 190_000);
        boolean seen = false;
        for (int i = 0; i < 30 && !seen; i++) {
            seen = keys(next("{\"limit\":50}")).contains("key-E1 4");
        }
        assertThat(seen).isTrue();
    }

    @Test
    void withoutSeedsFavoritesWeighTwice() throws Exception {
        for (int i = 1; i <= 6; i++) {
            jdbc.update("INSERT INTO favorites (id, user_id, track_key, title, artist_name, created_at, updated_at, "
                    + "deleted, device_id, dirty) VALUES (?, ?, ?, 't', 'a', 1, 1, 0, 'd', 0)",
                    UUID.randomUUID().toString(), anaId, (i <= 3 ? "key-A1 " : "key-Z1 ") + (i <= 3 ? i : i - 3));
        }
        int favorites = 0;
        int total = 0;
        for (int i = 0; i < 80; i++) {
            for (Map<String, Object> t : next("{\"limit\":5}")) {
                total++;
                if (Boolean.TRUE.equals(t.get("favorite"))) {
                    favorites++;
                }
            }
        }
        // 6 favoritas em 68 faixas (~9%) com peso dobrado: ~16%; sem peso ficaria ~9% (limite: > 11%)
        assertThat((double) favorites / total).isGreaterThan(0.13);
    }

    @Test
    void radioWithFixedRandomIsReproducible() throws Exception {
        radio.useRandom(() -> fixed(7));
        List<String> a = keys(next("{\"limit\":10}"));
        List<String> b = keys(next("{\"limit\":10}"));
        assertThat(a).isEqualTo(b);
    }

    private static RandomGenerator fixed(long seed) {
        return new java.util.SplittableRandom(seed);
    }

    @Test
    void radioOnlyReturnsVisibleTracks() throws Exception {
        jdbc.update("UPDATE library_roots SET status = 'offline'");
        assertThat(next("{\"limit\":50}")).isEmpty();
    }

    @Test
    void unknownSeedsAreIgnored() throws Exception {
        assertThat(next("{\"seedTrackKeys\":[\"nao-existe\"],\"limit\":10}")).hasSize(10);
    }

    @Test
    void radioValidatesLimitsWith400() throws Exception {
        List<String> bad = new ArrayList<>(List.of(
                "{\"limit\":0}", "{\"limit\":51}", "{\"limit\":-1}", "{\"decade\":1985}", "{\"decade\":-10}",
                "{\"seedTrackKeys\":[\"a\",\"b\",\"c\",\"d\",\"e\",\"f\"]}", "{\"limit\":\"vinte\"}",
                "{\"decade\":\"1980\"}", "não é json"));
        StringBuilder many = new StringBuilder("{\"excludeTrackKeys\":[");
        for (int i = 0; i < 501; i++) {
            many.append(i == 0 ? "" : ",").append("\"k").append(i).append('"');
        }
        bad.add(many.append("]}").toString());
        for (String body : bad) {
            mvc.perform(post("/api/radio/next").cookie(ana).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(post("/api/radio/next").cookie(ana).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"limit\":51}"))
                .andExpect(jsonPath("$.errors.limit").exists());
        mvc.perform(post("/api/radio/next").cookie(ana).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decade\":1985}"))
                .andExpect(jsonPath("$.errors.decade").exists());
        // limites exatos passam
        assertThat(next("{\"limit\":50,\"seedTrackKeys\":[\"a\",\"b\",\"c\",\"d\",\"e\"],\"decade\":1980}")).isNotNull();
    }
}
