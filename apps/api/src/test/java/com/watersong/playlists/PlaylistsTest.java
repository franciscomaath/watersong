package com.watersong.playlists;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.Fixtures;
import com.watersong.support.PostgresTestcontainer;
import com.watersong.support.Scans;
import com.watersong.support.Sessions;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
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
class PlaylistsTest {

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

    @BeforeEach
    void setUp() throws Exception {
        ana = Sessions.login(mvc, Sessions.ANA);
        beto = Sessions.login(mvc, Sessions.BETO);
        if (jdbc.queryForObject("SELECT count(*) FROM tracks", Integer.class) == 0) {
            Scans.scanAndWait(mvc, ana);
        }
        jdbc.update("DELETE FROM playlists"); // playlist_tracks cai em cascata
        jdbc.update("DELETE FROM favorites");
    }

    private long track(String title) {
        return jdbc.queryForObject("SELECT id FROM tracks WHERE title = ?", Long.class, title);
    }

    private ResultActions json(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder b,
            Cookie who, String body) throws Exception {
        return mvc.perform(b.cookie(who).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private long createPlaylist(Cookie who, String name) throws Exception {
        String body = json(post("/api/playlists"), who, "{\"name\":\"" + name + "\"}")
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        Matcher m = Pattern.compile("\"id\":(\\d+)").matcher(body);
        assertThat(m.find()).isTrue();
        return Long.parseLong(m.group(1));
    }

    private void addTracks(Cookie who, long playlist, long... ids) throws Exception {
        String list = java.util.Arrays.stream(ids).mapToObj(Long::toString).collect(java.util.stream.Collectors.joining(","));
        json(post("/api/playlists/{id}/tracks", playlist), who, "{\"trackIds\":[" + list + "]}").andExpect(status().isOk());
    }

    // ---- favoritos

    @Test
    void favoritesAreIdempotentOrderedAndPerUser() throws Exception {
        long a = track("Correnteza");
        long b = track("Remanso");
        mvc.perform(put("/api/favorites/{id}", a).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(put("/api/favorites/{id}", a).cookie(ana)).andExpect(status().isNoContent());
        Thread.sleep(5);
        mvc.perform(put("/api/favorites/{id}", b).cookie(ana)).andExpect(status().isNoContent());

        mvc.perform(get("/api/favorites").cookie(ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].track.title").value("Remanso"))
                .andExpect(jsonPath("$[0].track.favorite").value(true))
                .andExpect(jsonPath("$[0].addedAt").exists())
                .andExpect(jsonPath("$[1].track.title").value("Correnteza"));
        mvc.perform(get("/api/favorites").cookie(beto)).andExpect(jsonPath("$.length()").value(0));

        mvc.perform(delete("/api/favorites/{id}", a).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(delete("/api/favorites/{id}", a).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(get("/api/favorites").cookie(ana)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(put("/api/favorites/999999").cookie(ana)).andExpect(status().isNotFound());
    }

    // ---- playlists

    @Test
    void createsTrimsAndValidatesName() throws Exception {
        json(post("/api/playlists"), ana, "{\"name\":\"  Domingo  \"}")
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", org.hamcrest.Matchers.startsWith("/api/playlists/")))
                .andExpect(jsonPath("$.name").value("Domingo"))
                .andExpect(jsonPath("$.trackCount").value(0))
                .andExpect(jsonPath("$.durationMs").value(0))
                .andExpect(jsonPath("$.coverUrls.length()").value(0))
                .andExpect(jsonPath("$.createdAt").exists());
        json(post("/api/playlists"), ana, "{\"name\":\"   \"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.name").exists());
        json(post("/api/playlists"), ana, "{\"name\":\"" + "x".repeat(101) + "\"}").andExpect(status().isBadRequest());
        json(post("/api/playlists"), ana, "{\"name\":\"" + "x".repeat(100) + "\"}").andExpect(status().isCreated());
    }

    @Test
    void addsTracksAtTheEndKeepingRepeatsAndShowsSummary() throws Exception {
        long id = createPlaylist(ana, "Domingo");
        long c = track("Correnteza");
        long onda = track("Onda Longa");
        long pausa = track("Pausa");
        addTracks(ana, id, c, onda);
        addTracks(ana, id, c, pausa);

        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Domingo"))
                .andExpect(jsonPath("$.trackCount").value(4))
                .andExpect(jsonPath("$.durationMs").value(org.hamcrest.Matchers.greaterThan(20000)))
                .andExpect(jsonPath("$.tracks[0].position").value(0))
                .andExpect(jsonPath("$.tracks[0].track.title").value("Correnteza"))
                .andExpect(jsonPath("$.tracks[1].track.title").value("Onda Longa"))
                .andExpect(jsonPath("$.tracks[2].track.title").value("Correnteza"))
                .andExpect(jsonPath("$.tracks[3].position").value(3))
                .andExpect(jsonPath("$.coverUrls.length()").value(2)); // Pausa é de álbum sem capa; Correnteza repetida conta 1

        mvc.perform(get("/api/playlists").cookie(ana)).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].trackCount").value(4));
    }

    @Test
    void coverUrlsAreAtMostFourDistinct() throws Exception {
        long id = createPlaylist(ana, "Capas");
        // 2 álbuns com capa nas fixtures; nunca mais que 4 e sem repetição
        addTracks(ana, id, track("Correnteza"), track("Maré Alta"), track("Onda Longa"), track("Ressaca"));
        String body = mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andReturn().getResponse().getContentAsString();
        assertThat(body).contains("\"coverUrls\":[\"/api/covers/");
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(jsonPath("$.coverUrls.length()").value(2));
    }

    @Test
    void addTracksValidation() throws Exception {
        long id = createPlaylist(ana, "X");
        json(post("/api/playlists/{id}/tracks", id), ana, "{\"trackIds\":[]}").andExpect(status().isBadRequest());
        json(post("/api/playlists/{id}/tracks", id), ana, "{\"trackIds\":[" + track("Correnteza") + ",999999]}")
                .andExpect(status().isNotFound());
        // nada foi gravado quando uma faixa não existe
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(jsonPath("$.trackCount").value(0));
        json(post("/api/playlists/999999/tracks"), ana, "{\"trackIds\":[1]}").andExpect(status().isNotFound());
    }

    @Test
    void removingATrackShiftsFollowingPositions() throws Exception {
        long id = createPlaylist(ana, "Pos");
        addTracks(ana, id, track("Correnteza"), track("Maré Alta"), track("Remanso"), track("Cachoeira"));
        mvc.perform(delete("/api/playlists/{id}/tracks/{pos}", id, 1).cookie(ana)).andExpect(status().isNoContent());

        mvc.perform(get("/api/playlists/{id}", id).cookie(ana))
                .andExpect(jsonPath("$.trackCount").value(3))
                .andExpect(jsonPath("$.tracks[0].track.title").value("Correnteza"))
                .andExpect(jsonPath("$.tracks[1].position").value(1))
                .andExpect(jsonPath("$.tracks[1].track.title").value("Remanso"))
                .andExpect(jsonPath("$.tracks[2].position").value(2))
                .andExpect(jsonPath("$.tracks[2].track.title").value("Cachoeira"));
        assertThat(jdbc.queryForList("SELECT position FROM playlist_tracks WHERE playlist_id = ? ORDER BY position",
                Integer.class, id)).isEqualTo(List.of(0, 1, 2));
        mvc.perform(delete("/api/playlists/{id}/tracks/{pos}", id, 3).cookie(ana)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/playlists/{id}/tracks/{pos}", id, 2).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(delete("/api/playlists/{id}/tracks/{pos}", id, 0).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(jsonPath("$.tracks[0].track.title").value("Remanso"));
    }

    @Test
    void renamesAndDeletes() throws Exception {
        long id = createPlaylist(ana, "Domingo");
        addTracks(ana, id, track("Correnteza"));
        json(patch("/api/playlists/{id}", id), ana, "{\"name\":\"Domingo à tarde\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Domingo à tarde"))
                .andExpect(jsonPath("$.trackCount").value(1));
        json(patch("/api/playlists/{id}", id), ana, "{\"name\":\"\"}").andExpect(status().isBadRequest());

        mvc.perform(delete("/api/playlists/{id}", id).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/playlists/{id}", id).cookie(ana)).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM playlist_tracks", Integer.class)).isZero();
    }

    @Test
    void anotherUsersPlaylistIs404ForEveryOperation() throws Exception {
        long id = createPlaylist(ana, "Da Ana");
        addTracks(ana, id, track("Correnteza"));

        mvc.perform(get("/api/playlists/{id}", id).cookie(beto)).andExpect(status().isNotFound());
        json(patch("/api/playlists/{id}", id), beto, "{\"name\":\"Roubada\"}").andExpect(status().isNotFound());
        json(post("/api/playlists/{id}/tracks", id), beto, "{\"trackIds\":[" + track("Remanso") + "]}")
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/playlists/{id}/tracks/{pos}", id, 0).cookie(beto)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/playlists/{id}", id).cookie(beto)).andExpect(status().isNotFound());
        mvc.perform(get("/api/playlists").cookie(beto)).andExpect(jsonPath("$.length()").value(0));

        // continua intacta para a dona
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana))
                .andExpect(jsonPath("$.name").value("Da Ana")).andExpect(jsonPath("$.trackCount").value(1));
    }

    @Test
    void playlistTracksCarryTheFavoriteFlagOfTheViewer() throws Exception {
        long id = createPlaylist(ana, "Fav");
        long c = track("Correnteza");
        addTracks(ana, id, c);
        mvc.perform(put("/api/favorites/{id}", c).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(jsonPath("$.tracks[0].track.favorite").value(true));
    }

    @Test
    void requiresSession() throws Exception {
        mvc.perform(get("/api/playlists")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/favorites")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/favorites/1")).andExpect(status().isUnauthorized());
    }
}
