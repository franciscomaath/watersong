package com.watersong.playback;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.ApiTest;
import jakarta.servlet.http.Cookie;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class PlaybackTest extends ApiTest {

    private long correnteza;
    private long remanso;

    @BeforeEach
    void setUp() throws Exception {
        ensureLibrary();
        jdbc.update("DELETE FROM plays");
        correnteza = track("Correnteza");
        remanso = track("Remanso");
    }

    private ResultActions play(Cookie who, long trackId, String source, long playedMs, String startedAt) throws Exception {
        String started = startedAt == null ? "" : ",\"startedAt\":\"" + startedAt + "\"";
        return mvc.perform(post("/api/plays").cookie(who).contentType(MediaType.APPLICATION_JSON)
                .content("{\"trackId\":%d,\"source\":\"%s\",\"playedMs\":%d%s}".formatted(trackId, source, playedMs, started)));
    }

    @Test
    void recordsPlayWithSnapshotAndUuidV7() throws Exception {
        String body = play(ana, correnteza, "album", 183000, "2026-12-15T21:40:00Z")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.id").isString())
                .andReturn().getResponse().getContentAsString();
        String id = body.replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");
        assertThat(UUID.fromString(id).version()).isEqualTo(7);

        Map<String, Object> row = jdbc.queryForMap("SELECT p.*, u.username FROM plays p JOIN users u ON u.id = p.user_id");
        assertThat(row).containsEntry("played_ms", 183000).containsEntry("source", "album")
                .containsEntry("username", "ana").containsEntry("track_key", trackKey("Correnteza"))
                .containsEntry("title", "Correnteza").containsEntry("artist_name", "João Teste")
                .containsEntry("dirty", 1);
    }

    @Test
    void acceptsZeroPlayedMsAndDefaultsStartedAt() throws Exception {
        long before = System.currentTimeMillis();
        play(ana, correnteza, "queue", 0, null).andExpect(status().isCreated());
        assertThat(jdbc.queryForObject("SELECT started_at FROM plays", Long.class)).isBetween(before - 1000, before + 5000);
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
    void recentIsOnePerKeyNewestFirstAndPerUser() throws Exception {
        play(ana, correnteza, "album", 1000, "2026-12-15T10:00:00Z").andExpect(status().isCreated());
        play(ana, remanso, "search", 2000, "2026-12-15T11:00:00Z").andExpect(status().isCreated());
        play(ana, correnteza, "playlist", 3000, "2026-12-15T12:00:00Z").andExpect(status().isCreated());
        play(beto, remanso, "queue", 500, "2026-12-15T13:00:00Z").andExpect(status().isCreated());

        mvc.perform(get("/api/plays/recent").cookie(ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].trackKey").value(trackKey("Correnteza")))
                .andExpect(jsonPath("$[0].title").value("Correnteza"))
                .andExpect(jsonPath("$[0].available").value(true))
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
    void playOfAFileThatIsNoLongerHereKeepsTheCopyAndIsUnavailable() throws Exception {
        play(ana, correnteza, "album", 1000, "2026-12-15T10:00:00Z").andExpect(status().isCreated());
        jdbc.update("UPDATE library_roots SET status = 'offline'");
        try {
            mvc.perform(get("/api/plays/recent").cookie(ana))
                    .andExpect(jsonPath("$[0].title").value("Correnteza"))
                    .andExpect(jsonPath("$[0].artistName").value("João Teste"))
                    .andExpect(jsonPath("$[0].available").value(false))
                    .andExpect(jsonPath("$[0].track").doesNotExist());
        } finally {
            jdbc.update("UPDATE library_roots SET status = 'online'");
        }
    }

    @Test
    void requiresSession() throws Exception {
        mvc.perform(post("/api/plays").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/plays/recent")).andExpect(status().isUnauthorized());
    }
}
