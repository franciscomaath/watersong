package com.watersong.settings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.library.TrackKey;
import com.watersong.support.Sessions;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Importação única dos dados do MVP (contrato §3.7). A ordem importa: a importação só vale uma vez por banco. */
@SpringBootTest
@AutoConfigureMockMvc
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class MvpImportTest {

    private static final Path DATA = Path.of("target", "test-data", "mvp-import-" + UUID.randomUUID()).toAbsolutePath();

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        try {
            Files.createDirectories(DATA);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        registry.add("watersong.data-dir", DATA::toString);
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    Cookie ana;

    @BeforeEach
    void login() throws Exception {
        ana = Sessions.login(mvc, Sessions.ANA);
    }

    private static final String LOCAL = "localhost:8090";

    private static final String VALID = """
            {
              "format": "watersong-mvp-export", "version": 1, "exportedAt": "2026-12-16T21:00:00Z",
              "users": [ {"username": "ana", "displayName": "Ana"}, {"username": "zeca", "displayName": "Zeca"} ],
              "favorites": [
                {"username": "ana", "createdAt": "2026-12-15T21:40:00.000Z", "title": "Correnteza (2015 Remaster)", "artistName": "João Teste", "albumTitle": "Águas de Teste", "durationMs": 8000},
                {"username": "ana", "createdAt": "2026-12-15T22:00:00.000Z", "title": "Açaí", "artistName": "Djavan", "albumTitle": "Luz", "durationMs": 245000},
                {"username": "ana", "createdAt": "2026-12-15T22:30:00.000Z", "title": "Açaí - Remastered 2011", "artistName": "Djavan", "albumTitle": "Luz", "durationMs": 245000},
                {"username": "zeca", "createdAt": "2026-12-15T22:30:00.000Z", "title": "Qualquer", "artistName": "Alguém", "albumTitle": null, "durationMs": 1000}
              ],
              "playlists": [
                {"username": "ana", "name": "Domingo", "createdAt": "2026-12-14T10:00:00.000Z", "items": [
                  {"title": "Correnteza", "artistName": "João Teste", "albumTitle": "Águas de Teste", "durationMs": 8000},
                  {"title": "Açaí", "artistName": "Djavan", "albumTitle": "Luz", "durationMs": 245000},
                  {"title": "Correnteza", "artistName": "João Teste", "albumTitle": "Águas de Teste", "durationMs": 8000}
                ]},
                {"username": "beto", "name": "Vazia", "createdAt": "2026-12-14T11:00:00.000Z", "items": []},
                {"username": "zeca", "name": "Do Zeca", "createdAt": "2026-12-14T11:00:00.000Z", "items": [
                  {"title": "Qualquer", "artistName": "Alguém", "albumTitle": null, "durationMs": 1000}
                ]}
              ],
              "plays": [
                {"username": "ana", "startedAt": "2026-12-13T09:00:00.000Z", "playedMs": 7000, "source": "album", "title": "Correnteza", "artistName": "João Teste", "albumTitle": "Águas de Teste", "durationMs": 8000},
                {"username": "beto", "startedAt": "2026-12-13T09:10:00.000Z", "playedMs": 100, "source": "estranha", "title": "Açaí", "artistName": "Djavan", "albumTitle": "Luz", "durationMs": 245000},
                {"username": "zeca", "startedAt": "2026-12-13T09:20:00.000Z", "playedMs": 100, "source": "search", "title": "Qualquer", "artistName": "Alguém", "albumTitle": null, "durationMs": 1000}
              ]
            }
            """;

    private ResultActions importFile(String json, String host) throws Exception {
        return mvc.perform(post("/api/settings/import/mvp").header("Host", host).cookie(ana)
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private String id(String username) {
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", String.class, username);
    }

    @Test
    @Order(1)
    void refusesRemoteAccessAndInvalidFiles() throws Exception {
        importFile(VALID, "meu-pc.ts.net").andExpect(status().isForbidden());
        mvc.perform(post("/api/settings/import/mvp").header("Host", LOCAL).contentType(MediaType.APPLICATION_JSON)
                .content(VALID)).andExpect(status().isUnauthorized());
        importFile("{\"format\":\"outra-coisa\",\"version\":1}", LOCAL).andExpect(status().isBadRequest());
        importFile("{\"format\":\"watersong-mvp-export\",\"version\":2}", LOCAL).andExpect(status().isBadRequest());
        importFile("{\"format\":\"watersong-mvp-export\"}", LOCAL).andExpect(status().isBadRequest());
        // versão como texto ou decimal não vira 1 (BUG-015) e nada é importado
        importFile(VALID.replace("\"version\": 1", "\"version\": \"1\""), LOCAL).andExpect(status().isBadRequest());
        importFile(VALID.replace("\"version\": 1", "\"version\": 1.5"), LOCAL).andExpect(status().isBadRequest());
        importFile("não é json", LOCAL).andExpect(status().isBadRequest());
        importFile(VALID.replace("2026-12-15T21:40:00.000Z", "ontem"), LOCAL).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors['favorites[0].createdAt']").exists());
        importFile(VALID.replace("\"title\": \"Açaí\", \"artistName\": \"Djavan\", \"albumTitle\": \"Luz\", \"durationMs\": 245000}",
                "\"title\": \"\", \"artistName\": \"Djavan\", \"albumTitle\": \"Luz\", \"durationMs\": 245000}"),
                LOCAL).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors['favorites[1].title']").exists());
        // nada entrou nas tentativas inválidas
        assertThat(jdbc.queryForObject("SELECT count(*) FROM favorites", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM app_settings WHERE key = 'mvp_import_done'", Integer.class))
                .isZero();
    }

    @Test
    @Order(2)
    void importsFavoritesPlaylistsAndPlaysByTrackKey() throws Exception {
        importFile(VALID, LOCAL).andExpect(status().isOk())
                .andExpect(jsonPath("$.imported.favorites").value(2))
                .andExpect(jsonPath("$.imported.playlists").value(2))
                .andExpect(jsonPath("$.imported.playlistItems").value(3))
                .andExpect(jsonPath("$.imported.plays").value(2))
                .andExpect(jsonPath("$.skippedUsers.length()").value(1))
                .andExpect(jsonPath("$.skippedUsers[0]").value("zeca"));

        // "Correnteza (2015 Remaster)" e "Açaí - Remastered 2011" caem na mesma chave da faixa limpa
        String correnteza = TrackKey.of("João Teste", "Correnteza");
        String acai = TrackKey.of("Djavan", "Açaí");
        List<Map<String, Object>> favs = jdbc.queryForList(
                "SELECT track_key, title, created_at, dirty, deleted, device_id FROM favorites WHERE user_id = ? ORDER BY created_at",
                id("ana"));
        assertThat(favs).hasSize(2);
        assertThat(favs.get(0)).containsEntry("track_key", correnteza).containsEntry("dirty", 1)
                .containsEntry("created_at", java.time.Instant.parse("2026-12-15T21:40:00Z").toEpochMilli());
        assertThat(favs.get(1)).containsEntry("track_key", acai);
        assertThat(favs.get(0).get("device_id")).isNotNull();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM favorites WHERE user_id = ?", Integer.class, id("beto")))
                .isZero();

        // playlist com a ordem do arquivo e posição fracionária crescente
        List<Map<String, Object>> items = jdbc.queryForList("""
                SELECT i.track_key, i.position, i.dirty FROM playlist_items i JOIN playlists p ON p.id = i.playlist_id
                WHERE p.name = 'Domingo' ORDER BY i.position
                """);
        assertThat(items).extracting(m -> m.get("track_key")).containsExactly(correnteza, acai, correnteza);
        assertThat(items).extracting(m -> (String) m.get("position")).isSorted().doesNotHaveDuplicates();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM playlists WHERE name = 'Vazia' AND user_id = ? AND dirty = 1",
                Integer.class, id("beto"))).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM playlists WHERE name = 'Do Zeca'", Integer.class)).isZero();

        // histórico: origem desconhecida vira "queue"; updated_at = started_at; pendente de envio
        Map<String, Object> play = jdbc.queryForMap("SELECT * FROM plays WHERE user_id = ? AND track_key = ?",
                id("beto"), acai);
        assertThat(play).containsEntry("source", "queue").containsEntry("dirty", 1);
        assertThat(play.get("updated_at")).isEqualTo(play.get("started_at"));

        // aparece pela API normal, como o MVP: favoritos e playlists por usuário
        mvc.perform(get("/api/favorites").cookie(ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/playlists").cookie(ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    @Order(3)
    void secondImportIs409AndChangesNothing() throws Exception {
        int before = jdbc.queryForObject("SELECT count(*) FROM favorites", Integer.class);
        importFile(VALID, LOCAL).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM favorites", Integer.class)).isEqualTo(before);
    }
}
