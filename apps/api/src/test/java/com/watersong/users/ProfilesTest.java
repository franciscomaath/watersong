package com.watersong.users;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.ApiTest;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Seletor de perfil (contrato §3.1): local sem PIN; o PIN remoto fica em PinSelectTest. */
class ProfilesTest extends ApiTest {

    private static final String LOCAL = "localhost:8090";

    private String idOf(String username) {
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", String.class, username);
    }

    @Test
    void listsProfilesInCreationOrderWithoutSession() throws Exception {
        mvc.perform(get("/api/auth/profiles").header("Host", LOCAL))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].username").value("ana"))
                .andExpect(jsonPath("$[0].displayName").value("Ana"))
                .andExpect(jsonPath("$[0].id").value(idOf("ana")))
                .andExpect(jsonPath("$[1].username").value("beto"))
                .andExpect(jsonPath("$[0].hasPin").value(false))
                .andExpect(jsonPath("$[0].pinHash").doesNotExist());
    }

    @Test
    void selectingAProfileStartsASessionWithoutPassword() throws Exception {
        var result = mvc.perform(post("/api/auth/select").header("Host", LOCAL).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + idOf("beto") + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("beto"))
                .andExpect(jsonPath("$.localAccess").value(true))
                .andReturn();
        Cookie session = result.getResponse().getCookie("SESSION");
        assertThat(session).isNotNull();
        assertThat(session.isHttpOnly()).isTrue();
        mvc.perform(get("/api/me").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("beto"));
        // trocar de perfil = sair e escolher outro
        mvc.perform(post("/api/auth/logout").cookie(session)).andExpect(status().isNoContent());
        mvc.perform(get("/api/me").cookie(session)).andExpect(status().isUnauthorized());
    }

    @Test
    void unknownProfileIs404AndBadBodyIs400() throws Exception {
        mvc.perform(post("/api/auth/select").header("Host", LOCAL).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"00000000-0000-7000-8000-000000000000\"}"))
                .andExpect(status().isNotFound());
        // userId que não é UUID (texto ou número) é 400, não 404 (BUG-015)
        for (String bad : new String[] {"\"qa_ana\"", "1", "\"\""}) {
            mvc.perform(post("/api/auth/select").header("Host", LOCAL).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"userId\":" + bad + "}")).andExpect(status().isBadRequest());
        }
        mvc.perform(post("/api/auth/select").header("Host", LOCAL).contentType(MediaType.APPLICATION_JSON)
                        .content("{}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/select").header("Host", LOCAL).contentType(MediaType.APPLICATION_JSON)
                        .content("não é json")).andExpect(status().isBadRequest());
    }

    @Test
    void profilesAndSelectAreOpenRemotelyToo() throws Exception {
        String select = "{\"userId\":\"" + idOf("ana") + "\"}";
        mvc.perform(get("/api/auth/profiles").header("Host", "meu-pc.tail1234.ts.net")).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
        mvc.perform(post("/api/auth/select").header("Host", "meu-pc.tail1234.ts.net")
                .contentType(MediaType.APPLICATION_JSON).content(select))
                .andExpect(status().isOk()).andExpect(jsonPath("$.localAccess").value(false));
        // o tailscale serve chega por 127.0.0.1 com cabeçalhos de proxy: também é remoto, mas não proibido
        mvc.perform(get("/api/auth/profiles").header("Host", LOCAL).header("X-Forwarded-For", "100.64.0.9"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/select").header("Host", LOCAL).header("Tailscale-User-Login", "a@b.c")
                .contentType(MediaType.APPLICATION_JSON).content(select))
                .andExpect(status().isOk()).andExpect(jsonPath("$.localAccess").value(false));
    }
}
