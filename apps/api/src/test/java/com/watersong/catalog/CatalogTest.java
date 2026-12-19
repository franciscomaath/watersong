package com.watersong.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.Fixtures;
import com.watersong.support.ApiTest;
import com.watersong.support.Sessions;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.file.Path;
import java.time.Duration;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** Navegação e busca sobre as fixtures do QA, populadas pelo scanner de verdade. */
class CatalogTest extends ApiTest {

    @Test
    void tracksCarryTrackKeyAndOfflineRootsAreHidden() throws Exception {
        ensureLibrary();
        api("/api/tracks?size=100").andExpect(jsonPath("$.items[?(@.title=='Correnteza')].trackKey")
                .value(trackKey("Correnteza")));
        jdbc.update("UPDATE library_roots SET status = 'offline'");
        try {
            api("/api/tracks?size=100").andExpect(jsonPath("$.total").value(0));
            api("/api/search?q=correnteza").andExpect(jsonPath("$.tracks.length()").value(0));
        } finally {
            jdbc.update("UPDATE library_roots SET status = 'online'");
        }
        api("/api/tracks?size=100").andExpect(jsonPath("$.total").value(13));
    }

    private ResultActions api(String url, Object... vars) throws Exception {
        ensureLibrary();
        return mvc.perform(get(url, vars).cookie(ana));
    }

    @Test
    void searchIgnoresAccentAndCase() throws Exception {
        api("/api/search?q=joao").andExpect(status().isOk())
                .andExpect(jsonPath("$.artists[0].name").value("João Teste"));
        api("/api/search?q=JOÃO").andExpect(jsonPath("$.artists[0].name").value("João Teste"));
    }

    @Test
    void searchByArtistNameReturnsTheirTracksAndAlbumsInAlbumOrder() throws Exception {
        api("/api/search?q=joao teste").andExpect(status().isOk())
                .andExpect(jsonPath("$.artists[0].name").value("João Teste"))
                .andExpect(jsonPath("$.albums[0].title").value("Águas de Teste"))
                .andExpect(jsonPath("$.albums[0].artist.name").value("João Teste"))
                .andExpect(jsonPath("$.tracks.length()").value(4))
                .andExpect(jsonPath("$.tracks[*].artist.name",
                        org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.is("João Teste"))))
                .andExpect(jsonPath("$.tracks[0].trackNo").value(1))
                .andExpect(jsonPath("$.tracks[1].trackNo").value(2));
    }

    @Test
    void searchByAlbumTitleReturnsItsTracks() throws Exception {
        api("/api/search?q=sem capa").andExpect(jsonPath("$.albums[0].title").value("Sem Capa"))
                .andExpect(jsonPath("$.tracks.length()").value(4))
                .andExpect(jsonPath("$.tracks[*].album.title",
                        org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.is("Sem Capa"))));
    }

    @Test
    void titleMatchRanksAboveArtistMatch() throws Exception {
        // "Correnteza" é título de faixa de João Teste: continua primeiro mesmo com busca por artista no mix
        api("/api/search?q=correnteza").andExpect(jsonPath("$.tracks[0].title").value("Correnteza"));
    }

    @Test
    void searchToleratesTypos() throws Exception {
        api("/api/search?q=Coreteza")
                .andExpect(jsonPath("$.tracks[0].title").value("Correnteza"))
                .andExpect(jsonPath("$.tracks[0].streamUrl").exists());
    }

    @Test
    void searchFindsThroughAccentsTyposAndWordOrder() throws Exception {
        api("/api/search?q=joao").andExpect(jsonPath("$.artists[0].name").value("João Teste"));
        api("/api/search?q=JOÃO").andExpect(jsonPath("$.artists[0].name").value("João Teste"));
        api("/api/search?q=dja").andExpect(jsonPath("$.artists[0].name").value("Djanira Sintética"));
        api("/api/search?q=djanyra").andExpect(jsonPath("$.artists[0].name").value("Djanira Sintética"));
        api("/api/search?q=corenteza").andExpect(jsonPath("$.tracks[0].title").value("Correnteza"));
        api("/api/search?q=correntesa").andExpect(jsonPath("$.tracks[0].title").value("Correnteza"));
        api("/api/search?q=sintetica djanira").andExpect(jsonPath("$.artists[0].name").value("Djanira Sintética"));
        api("/api/search?q=xyzqwk").andExpect(jsonPath("$.tracks.length()").value(0));
    }

    @Test
    void searchMatchesPrefixWhileTyping() throws Exception {
        api("/api/search?q=dja").andExpect(jsonPath("$.artists[0].name").value("Djanira Sintética"));
        api("/api/search?q=d").andExpect(status().isOk());
        api("/api/search?q=mar").andExpect(jsonPath("$.tracks.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
    }

    @Test
    void searchFindsAlbumsAndHandlesSpecialCharacters() throws Exception {
        api("/api/search?q=aguas").andExpect(jsonPath("$.albums[0].title").value("Águas de Teste"));
        ensureLibrary();
        mvc.perform(get("/api/search").param("q", "100% ondas").cookie(ana))
                .andExpect(jsonPath("$.albums[0].title").value("100% Ondas"));
        mvc.perform(get("/api/search").param("q", "%").cookie(ana)).andExpect(status().isOk());
        mvc.perform(get("/api/search").param("q", "_").cookie(ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.tracks.length()").value(0));
        api("/api/search?q=zzzzqqq").andExpect(jsonPath("$.artists.length()").value(0))
                .andExpect(jsonPath("$.albums.length()").value(0))
                .andExpect(jsonPath("$.tracks.length()").value(0));
    }

    @Test
    void blankQueryReturnsEmptyLists() throws Exception {
        api("/api/search?q=%20%20").andExpect(status().isOk())
                .andExpect(jsonPath("$.artists.length()").value(0))
                .andExpect(jsonPath("$.tracks.length()").value(0));
        api("/api/search").andExpect(status().isOk());
    }

    @Test
    void searchHonoursLimit() throws Exception {
        api("/api/search?q=a&limit=2").andExpect(jsonPath("$.tracks.length()").value(org.hamcrest.Matchers.lessThanOrEqualTo(2)));
    }

    @Test
    void listsArtistsPaginated() throws Exception {
        api("/api/artists?size=2")
                .andExpect(jsonPath("$.total").value(5)) // 3 + Convidada Especial + Artista desconhecido
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(2));
        api("/api/artists?size=2&page=2").andExpect(jsonPath("$.items.length()").value(1));
        api("/api/artists?size=500").andExpect(jsonPath("$.size").value(200));
        api("/api/artists?page=-1").andExpect(status().isBadRequest());
    }

    @Test
    void artistDetailHasAlbumsTracksAndCover() throws Exception {
        long id = jdbc.queryForObject("SELECT id FROM artists WHERE name = 'Djanira Sintética'", Long.class);
        api("/api/artists/{id}", id)
                .andExpect(jsonPath("$.name").value("Djanira Sintética"))
                .andExpect(jsonPath("$.albumCount").value(1))
                .andExpect(jsonPath("$.trackCount").value(4))
                .andExpect(jsonPath("$.coverUrl").exists())
                .andExpect(jsonPath("$.albums[0].title").value("100% Ondas"))
                .andExpect(jsonPath("$.tracks.length()").value(4));
        api("/api/artists/999999").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    void albumDetailOrdersByDiscAndTrack() throws Exception {
        long id = jdbc.queryForObject("SELECT id FROM albums WHERE title = '100% Ondas'", Long.class);
        api("/api/albums/{id}", id)
                .andExpect(jsonPath("$.year").value(2021))
                .andExpect(jsonPath("$.trackCount").value(4))
                .andExpect(jsonPath("$.artist.name").value("Djanira Sintética"))
                .andExpect(jsonPath("$.coverUrl").value("/api/covers/" + id))
                .andExpect(jsonPath("$.tracks[0].title").value("Onda Longa"))
                .andExpect(jsonPath("$.tracks[0].bitDepth").value(24))
                .andExpect(jsonPath("$.tracks[0].coverUrl").value("/api/covers/" + id))
                .andExpect(jsonPath("$.tracks[3].title").value("Maresia"))
                .andExpect(jsonPath("$.tracks[3].discNo").value(2));
        api("/api/albums/999999").andExpect(status().isNotFound());
    }

    @Test
    void albumWithoutCoverHasNullCoverUrl() throws Exception {
        long id = jdbc.queryForObject("SELECT id FROM albums WHERE title = 'Sem Capa'", Long.class);
        api("/api/albums/{id}", id).andExpect(jsonPath("$.coverUrl").doesNotExist())
                .andExpect(jsonPath("$.tracks[0].coverUrl").doesNotExist());
    }

    @Test
    void listsAlbumsWithSorting() throws Exception {
        api("/api/albums").andExpect(jsonPath("$.total").value(4))
                .andExpect(jsonPath("$.items[0].title").value("100% Ondas"));
        api("/api/albums?sort=year").andExpect(jsonPath("$.items[0].title").value("Sem Capa")); // 2022
        api("/api/albums?sort=recent").andExpect(status().isOk());
        api("/api/albums?sort=xyz").andExpect(status().isBadRequest());
    }

    @Test
    void listsTracksWithSortingAndFavoriteFlagPerUser() throws Exception {
        ensureLibrary();
        mvc.perform(put("/api/favorites/{k}", trackKey("Correnteza")).cookie(ana)).andExpect(status().isNoContent());

        api("/api/tracks?size=100").andExpect(jsonPath("$.total").value(13))
                .andExpect(jsonPath("$.items[?(@.title=='Correnteza')].favorite").value(true));
        mvc.perform(get("/api/tracks?size=100").cookie(beto))
                .andExpect(jsonPath("$.items[?(@.title=='Correnteza')].favorite").value(false));

        api("/api/tracks?sort=artist&size=100").andExpect(status().isOk());
        api("/api/tracks?sort=recent").andExpect(status().isOk());
        api("/api/tracks?sort=nope").andExpect(status().isBadRequest());
    }

    @Test
    void requiresSession() throws Exception {
        for (String url : new String[] {"/api/artists", "/api/albums", "/api/tracks", "/api/search?q=a"}) {
            mvc.perform(get(url)).andExpect(status().isUnauthorized());
        }
    }
}
