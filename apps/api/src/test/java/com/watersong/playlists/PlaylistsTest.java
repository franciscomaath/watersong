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

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.watersong.support.ApiTest;
import jakarta.servlet.http.Cookie;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class PlaylistsTest extends ApiTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @BeforeEach
    void setUp() throws Exception {
        ensureLibrary();
        jdbc.update("DELETE FROM playlist_items");
        jdbc.update("DELETE FROM playlists");
        jdbc.update("DELETE FROM favorites");
    }

    private ResultActions json(MockHttpServletRequestBuilder b, Cookie who, String body) throws Exception {
        return mvc.perform(b.cookie(who).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String createPlaylist(Cookie who, String name) throws Exception {
        String body = json(post("/api/playlists"), who, "{\"name\":\"" + name + "\"}")
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JSON.readTree(body).get("id").asText();
    }

    private JsonNode addTracks(Cookie who, String playlist, long... ids) throws Exception {
        String list = java.util.Arrays.stream(ids).mapToObj(Long::toString).collect(Collectors.joining(","));
        String body = json(post("/api/playlists/{id}/items", playlist), who, "{\"trackIds\":[" + list + "]}")
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JSON.readTree(body);
    }

    private List<String> titles(Cookie who, String playlist) throws Exception {
        JsonNode items = JSON.readTree(mvc.perform(get("/api/playlists/{id}", playlist).cookie(who))
                .andReturn().getResponse().getContentAsString()).get("items");
        List<String> out = new ArrayList<>();
        items.forEach(i -> out.add(i.get("title").asText()));
        return out;
    }

    private List<String> itemIds(Cookie who, String playlist) throws Exception {
        JsonNode items = JSON.readTree(mvc.perform(get("/api/playlists/{id}", playlist).cookie(who))
                .andReturn().getResponse().getContentAsString()).get("items");
        List<String> out = new ArrayList<>();
        items.forEach(i -> out.add(i.get("id").asText()));
        return out;
    }

    // ---- favoritos

    @Test
    void favoritesAreByKeyIdempotentOrderedAndPerUser() throws Exception {
        String a = trackKey("Correnteza");
        String b = trackKey("Remanso");
        mvc.perform(put("/api/favorites/{k}", a).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(put("/api/favorites/{k}", a).cookie(ana)).andExpect(status().isNoContent());
        Thread.sleep(5);
        mvc.perform(put("/api/favorites/{k}", b).cookie(ana)).andExpect(status().isNoContent());

        mvc.perform(get("/api/favorites").cookie(ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].title").value("Remanso"))
                .andExpect(jsonPath("$[0].trackKey").value(b))
                .andExpect(jsonPath("$[0].available").value(true))
                .andExpect(jsonPath("$[0].track.favorite").value(true))
                .andExpect(jsonPath("$[0].addedAt").exists())
                .andExpect(jsonPath("$[1].title").value("Correnteza"));
        mvc.perform(get("/api/favorites").cookie(beto)).andExpect(jsonPath("$.length()").value(0));
        assertThat(UUID.fromString(jdbc.queryForObject("SELECT id FROM favorites LIMIT 1", String.class)).version())
                .isEqualTo(7);

        mvc.perform(delete("/api/favorites/{k}", a).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(delete("/api/favorites/{k}", a).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(get("/api/favorites").cookie(ana)).andExpect(jsonPath("$.length()").value(1));
        // a linha sincronizada nunca é apagada: fica deleted = 1
        assertThat(jdbc.queryForObject("SELECT deleted FROM favorites WHERE track_key = ?", Integer.class, a)).isEqualTo(1);

        // favoritar de novo reaproveita a linha
        mvc.perform(put("/api/favorites/{k}", a).cookie(ana)).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM favorites WHERE track_key = ?", Integer.class, a)).isEqualTo(1);
        mvc.perform(get("/api/favorites").cookie(ana)).andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void favoriteKeyValidationAndUnknownKey() throws Exception {
        mvc.perform(put("/api/favorites/{k}", "x".repeat(40)).cookie(ana)).andExpect(status().isBadRequest());
        mvc.perform(put("/api/favorites/{k}", "a".repeat(40)).cookie(ana)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/favorites/{k}", "curta").cookie(ana)).andExpect(status().isBadRequest());
    }

    @Test
    void favoriteWithoutTheFileOnThisDeviceKeepsItsCopy() throws Exception {
        String key = trackKey("Correnteza");
        mvc.perform(put("/api/favorites/{k}", key).cookie(ana)).andExpect(status().isNoContent());
        jdbc.update("UPDATE library_roots SET status = 'offline'");
        try {
            mvc.perform(get("/api/favorites").cookie(ana))
                    .andExpect(jsonPath("$[0].title").value("Correnteza"))
                    .andExpect(jsonPath("$[0].artistName").value("João Teste"))
                    .andExpect(jsonPath("$[0].albumTitle").value("Águas de Teste"))
                    .andExpect(jsonPath("$[0].durationMs").isNumber())
                    .andExpect(jsonPath("$[0].available").value(false))
                    .andExpect(jsonPath("$[0].track").doesNotExist());
            // dá para tirar o favorito mesmo sem a faixa aqui
            mvc.perform(delete("/api/favorites/{k}", key).cookie(ana)).andExpect(status().isNoContent());
            mvc.perform(get("/api/favorites").cookie(ana)).andExpect(jsonPath("$.length()").value(0));
        } finally {
            jdbc.update("UPDATE library_roots SET status = 'online'");
        }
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
    void addsItemsAtTheEndKeepingRepeats() throws Exception {
        String id = createPlaylist(ana, "Domingo");
        long c = track("Correnteza");
        addTracks(ana, id, c, track("Onda Longa"));
        JsonNode detail = addTracks(ana, id, c, track("Pausa"));

        assertThat(UUID.fromString(detail.get("id").asText()).version()).isEqualTo(7);
        assertThat(detail.get("trackCount").asInt()).isEqualTo(4);
        assertThat(detail.get("availableCount").asInt()).isEqualTo(4);
        assertThat(titles(ana, id)).containsExactly("Correnteza", "Onda Longa", "Correnteza", "Pausa");
        List<String> positions = new ArrayList<>();
        detail.get("items").forEach(i -> positions.add(i.get("position").asText()));
        assertThat(positions).isSorted().doesNotHaveDuplicates();
        assertThat(detail.get("items").get(0).get("trackKey").asText()).isEqualTo(trackKey("Correnteza"));
        assertThat(detail.get("items").get(0).get("track").get("title").asText()).isEqualTo("Correnteza");

        mvc.perform(get("/api/playlists/{id}", id).cookie(ana))
                .andExpect(jsonPath("$.durationMs").value(org.hamcrest.Matchers.greaterThan(20000)));
        mvc.perform(get("/api/playlists").cookie(ana)).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].trackCount").value(4));
    }

    @Test
    void coverUrlsAreAtMostFourDistinct() throws Exception {
        String id = createPlaylist(ana, "Capas");
        addTracks(ana, id, track("Correnteza"), track("Maré Alta"), track("Onda Longa"), track("Ressaca"));
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(jsonPath("$.coverUrls.length()").value(2))
                .andExpect(jsonPath("$.coverUrls[0]").value(org.hamcrest.Matchers.startsWith("/api/covers/")));
    }

    @Test
    void addItemsValidation() throws Exception {
        String id = createPlaylist(ana, "X");
        json(post("/api/playlists/{id}/items", id), ana, "{\"trackIds\":[]}").andExpect(status().isBadRequest());
        json(post("/api/playlists/{id}/items", id), ana, "{\"trackIds\":[" + track("Correnteza") + ",999999]}")
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(jsonPath("$.trackCount").value(0));
        json(post("/api/playlists/nao-existe/items"), ana, "{\"trackIds\":[1]}").andExpect(status().isNotFound());
    }

    @Test
    void itemWhoseFileIsGoneStaysAsNotOnThisDevice() throws Exception {
        String id = createPlaylist(ana, "Sumiu");
        addTracks(ana, id, track("Correnteza"), track("Remanso"));
        jdbc.update("UPDATE library_roots SET status = 'offline'");
        try {
            mvc.perform(get("/api/playlists/{id}", id).cookie(ana))
                    .andExpect(jsonPath("$.trackCount").value(2))
                    .andExpect(jsonPath("$.availableCount").value(0))
                    .andExpect(jsonPath("$.items[0].available").value(false))
                    .andExpect(jsonPath("$.items[0].title").value("Correnteza"))
                    .andExpect(jsonPath("$.items[0].track").doesNotExist())
                    .andExpect(jsonPath("$.durationMs").value(org.hamcrest.Matchers.greaterThan(0)));
        } finally {
            jdbc.update("UPDATE library_roots SET status = 'online'");
        }
    }

    @Test
    void movesAndRemovesItemsByItemId() throws Exception {
        String id = createPlaylist(ana, "Pos");
        addTracks(ana, id, track("Correnteza"), track("Maré Alta"), track("Remanso"), track("Cachoeira"));
        List<String> ids = itemIds(ana, id);

        // último para o começo
        json(patch("/api/playlists/{id}/items/{item}", id, ids.get(3)), ana, "{\"beforeItemId\":\"" + ids.get(0) + "\"}")
                .andExpect(status().isOk());
        assertThat(titles(ana, id)).containsExactly("Cachoeira", "Correnteza", "Maré Alta", "Remanso");

        // primeiro para o meio (entre Maré Alta e Remanso)
        List<String> now = itemIds(ana, id);
        json(patch("/api/playlists/{id}/items/{item}", id, now.get(0)), ana,
                "{\"afterItemId\":\"" + now.get(2) + "\",\"beforeItemId\":\"" + now.get(3) + "\"}")
                .andExpect(status().isOk());
        assertThat(titles(ana, id)).containsExactly("Correnteza", "Maré Alta", "Cachoeira", "Remanso");

        // vizinhos que não são consecutivos: 400
        now = itemIds(ana, id);
        json(patch("/api/playlists/{id}/items/{item}", id, now.get(0)), ana,
                "{\"afterItemId\":\"" + now.get(1) + "\",\"beforeItemId\":\"" + now.get(3) + "\"}")
                .andExpect(status().isBadRequest());
        json(patch("/api/playlists/{id}/items/{item}", id, "nao-existe"), ana, "{}").andExpect(status().isNotFound());

        // remover
        mvc.perform(delete("/api/playlists/{id}/items/{item}", id, now.get(1))).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/playlists/{id}/items/{item}", id, now.get(1)).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(delete("/api/playlists/{id}/items/{item}", id, now.get(1)).cookie(ana)).andExpect(status().isNotFound());
        assertThat(titles(ana, id)).containsExactly("Correnteza", "Cachoeira", "Remanso");
    }

    @Test
    void manyMovesNeverCollidePositions() throws Exception {
        String id = createPlaylist(ana, "Muitas");
        addTracks(ana, id, track("Correnteza"), track("Maré Alta"), track("Remanso"), track("Cachoeira"));
        for (int i = 0; i < 25; i++) {
            List<String> ids = itemIds(ana, id);
            // sempre põe o último logo depois do primeiro
            json(patch("/api/playlists/{id}/items/{item}", id, ids.get(3)), ana,
                    "{\"afterItemId\":\"" + ids.get(0) + "\",\"beforeItemId\":\"" + ids.get(1) + "\"}")
                    .andExpect(status().isOk());
        }
        List<String> positions = jdbc.queryForList(
                "SELECT position FROM playlist_items WHERE playlist_id = ? AND deleted = 0 ORDER BY position", String.class, id);
        assertThat(positions).hasSize(4).doesNotHaveDuplicates();
    }

    @Test
    void renamesAndDeletesSoftly() throws Exception {
        String id = createPlaylist(ana, "Domingo");
        addTracks(ana, id, track("Correnteza"));
        json(patch("/api/playlists/{id}", id), ana, "{\"name\":\"Domingo à tarde\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Domingo à tarde"))
                .andExpect(jsonPath("$.trackCount").value(1));
        json(patch("/api/playlists/{id}", id), ana, "{\"name\":\"\"}").andExpect(status().isBadRequest());

        mvc.perform(delete("/api/playlists/{id}", id).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/playlists/{id}", id).cookie(ana)).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT deleted FROM playlists WHERE id = ?", Integer.class, id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM playlist_items WHERE deleted = 0", Integer.class)).isZero();
    }

    @Test
    void anotherUsersPlaylistIs404ForEveryOperation() throws Exception {
        String id = createPlaylist(ana, "Da Ana");
        addTracks(ana, id, track("Correnteza"));
        String item = itemIds(ana, id).get(0);

        mvc.perform(get("/api/playlists/{id}", id).cookie(beto)).andExpect(status().isNotFound());
        json(patch("/api/playlists/{id}", id), beto, "{\"name\":\"Roubada\"}").andExpect(status().isNotFound());
        json(post("/api/playlists/{id}/items", id), beto, "{\"trackIds\":[" + track("Remanso") + "]}")
                .andExpect(status().isNotFound());
        json(patch("/api/playlists/{id}/items/{i}", id, item), beto, "{}").andExpect(status().isNotFound());
        mvc.perform(delete("/api/playlists/{id}/items/{i}", id, item).cookie(beto)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/playlists/{id}", id).cookie(beto)).andExpect(status().isNotFound());
        mvc.perform(get("/api/playlists").cookie(beto)).andExpect(jsonPath("$.length()").value(0));

        mvc.perform(get("/api/playlists/{id}", id).cookie(ana))
                .andExpect(jsonPath("$.name").value("Da Ana")).andExpect(jsonPath("$.trackCount").value(1));
    }

    @Test
    void playlistItemsCarryTheFavoriteFlagOfTheViewer() throws Exception {
        String id = createPlaylist(ana, "Fav");
        addTracks(ana, id, track("Correnteza"));
        mvc.perform(put("/api/favorites/{k}", trackKey("Correnteza")).cookie(ana)).andExpect(status().isNoContent());
        mvc.perform(get("/api/playlists/{id}", id).cookie(ana)).andExpect(jsonPath("$.items[0].track.favorite").value(true));
    }

    @Test
    void changesMarkRowsDirtyWithDeviceAndTimestamp() throws Exception {
        String id = createPlaylist(ana, "Sync");
        var row = jdbc.queryForMap("SELECT * FROM playlists WHERE id = ?", id);
        assertThat(row.get("dirty")).isEqualTo(1);
        assertThat(row.get("device_id")).isEqualTo(jdbc.queryForObject(
                "SELECT value FROM app_settings WHERE key = 'device_id'", String.class));
        assertThat((Long) row.get("updated_at")).isGreaterThan(0L);
    }

    @Test
    void requiresSession() throws Exception {
        mvc.perform(get("/api/playlists")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/favorites")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/favorites/" + "a".repeat(40))).andExpect(status().isUnauthorized());
    }
}
