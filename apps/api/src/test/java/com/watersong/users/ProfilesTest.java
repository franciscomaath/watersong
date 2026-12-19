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

/** Seletor de perfil local, sem senha (contrato §3.1): só no próprio computador. */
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
                .andExpect(jsonPath("$[0].password").doesNotExist())
                .andExpect(jsonPath("$[0].passwordHash").doesNotExist());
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
    void remoteAccessIsForbiddenBeforeAnythingElse() throws Exception {
        String select = "{\"userId\":\"" + idOf("ana") + "\"}";
        // Host de fora (ex.: celular pelo Tailscale)
        mvc.perform(get("/api/auth/profiles").header("Host", "meu-pc.tail1234.ts.net"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("Disponível só no próprio computador"))
                .andExpect(jsonPath("$.instance").value("/api/auth/profiles"));
        mvc.perform(post("/api/auth/select").header("Host", "meu-pc.tail1234.ts.net")
                .contentType(MediaType.APPLICATION_JSON).content(select)).andExpect(status().isForbidden());
        // o tailscale serve chega por 127.0.0.1: o Host é local, mas há cabeçalhos de proxy
        String[][] proxy = {{"X-Forwarded-For", "100.64.0.9"}, {"X-Forwarded-Host", "x.ts.net"},
                {"X-Forwarded-Proto", "https"}, {"Forwarded", "for=100.64.0.9"}, {"Tailscale-User-Login", "a@b.c"},
                {"tailscale-user-name", "A"}};
        for (String[] header : proxy) {
            mvc.perform(get("/api/auth/profiles").header("Host", LOCAL).header(header[0], header[1]))
                    .andExpect(status().isForbidden());
            var attempt = mvc.perform(post("/api/auth/select").header("Host", LOCAL).header(header[0], header[1])
                            .contentType(MediaType.APPLICATION_JSON).content(select))
                    .andExpect(status().isForbidden()).andReturn();
            assertThat(attempt.getResponse().getCookie("SESSION")).as(header[0]).isNull();
        }
        // grafias diferentes da rota continuam protegidas
        mvc.perform(get("/api/AUTH/Profiles").header("Host", "x.ts.net")).andExpect(status().isForbidden());
        mvc.perform(get("/api/auth/%70rofiles").header("Host", "x.ts.net")).andExpect(status().isForbidden());
    }

    @Test
    void passwordLoginKeepsWorkingForRemoteAccess() throws Exception {
        mvc.perform(post("/api/auth/login").header("Host", "meu-pc.ts.net").header("X-Forwarded-For", "100.64.0.9")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"ana\",\"password\":\"senha-ana\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.localAccess").value(false));
    }
}
