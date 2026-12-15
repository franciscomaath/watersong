package com.watersong.playback;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.Fixtures;
import com.watersong.support.PostgresTestcontainer;
import com.watersong.support.Scans;
import com.watersong.support.Sessions;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestcontainer.class)
class PlaybackTest {

    @TempDir
    static Path root;

    @TempDir
    static Path cache;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("watersong.library.root", () -> root.toString());
        registry.add("watersong.library.cover-cache", () -> cache.toString());
    }

    @BeforeAll
    static void copyFixtures() throws IOException {
        Fixtures.copyTo(root);
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    private Cookie ana;
    private Cookie beto;
    private long correnteza;
    private long remanso;

    @BeforeEach
    void setUp() throws Exception {
        ana = Sessions.login(mvc, Sessions.ANA);
        beto = Sessions.login(mvc, Sessions.BETO);
        if (jdbc.queryForObject("SELECT count(*) FROM tracks", Integer.class) == 0) {
            Scans.scanAndWait(mvc, ana);
        }
        jdbc.update("DELETE FROM plays");
        correnteza = jdbc.queryForObject("SELECT id FROM tracks WHERE title = 'Correnteza'", Long.class);
        remanso = jdbc.queryForObject("SELECT id FROM tracks WHERE title = 'Remanso'", Long.class);
    }

    private ResultActions play(Cookie who, long trackId, String source, long playedMs, String startedAt) throws Exception {
        String started = startedAt == null ? "" : ",\"startedAt\":\"" + startedAt + "\"";
        return mvc.perform(post("/api/plays").cookie(who).contentType(MediaType.APPLICATION_JSON)
                .content("{\"trackId\":%d,\"source\":\"%s\",\"playedMs\":%d%s}".formatted(trackId, source, playedMs, started)));
    }

    @Test
    void recordsPlayForTheSessionUser() throws Exception {
        play(ana, correnteza, "album", 183000, "2026-12-15T21:40:00Z")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.id").isNumber());
        Map<String, Object> row = jdbc.queryForMap("SELECT p.*, u.username FROM plays p JOIN users u ON u.id = p.user_id");
        assertThat(row).containsEntry("played_ms", 183000L).containsEntry("source", "album")
                .containsEntry("username", "ana").containsEntry("track_id", correnteza);
    }

    @Test
    void acceptsZeroPlayedMsAndDefaultsStartedAt() throws Exception {
        play(ana, correnteza, "queue", 0, null).andExpect(status().isCreated());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM plays WHERE started_at <= now()", Integer.class)).isEqualTo(1);
    }

    @Test
    void rejectsInvalidPlays() throws Exception {
        play(ana, correnteza, "radio", 10, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.source").exists());
        play(ana, correnteza, "album", -1, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.playedMs").exists());
        play(ana, 999_999, "album", 10, null).andExpect(status().isNotFound());
        mvc.perform(post("/api/plays").cookie(ana).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM plays", Integer.class)).isZero();
    }

    @Test
    void recentIsOnePerTrackNewestFirstAndPerUser() throws Exception {
        play(ana, correnteza, "album", 1000, "2026-12-15T10:00:00Z").andExpect(status().isCreated());
        play(ana, remanso, "search", 2000, "2026-12-15T11:00:00Z").andExpect(status().isCreated());
        play(ana, correnteza, "playlist", 3000, "2026-12-15T12:00:00Z").andExpect(status().isCreated());
        play(beto, remanso, "queue", 500, "2026-12-15T13:00:00Z").andExpect(status().isCreated());

        mvc.perform(get("/api/plays/recent").cookie(ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].track.title").value("Correnteza"))
                .andExpect(jsonPath("$[0].source").value("playlist"))
                .andExpect(jsonPath("$[0].playedAt").value("2026-12-15T12:00:00Z"))
                .andExpect(jsonPath("$[0].track.streamUrl").exists())
                .andExpect(jsonPath("$[1].track.title").value("Remanso"))
                .andExpect(jsonPath("$[1].source").value("search"));
        mvc.perform(get("/api/plays/recent").cookie(beto))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].source").value("queue"));
        mvc.perform(get("/api/plays/recent?limit=1").cookie(ana)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/plays/recent?limit=0").cookie(ana)).andExpect(status().isBadRequest());
    }

    @Test
    void requiresSession() throws Exception {
        mvc.perform(post("/api/plays").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/plays/recent")).andExpect(status().isUnauthorized());
    }
}
