package com.watersong.users;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.ApiTest;
import com.watersong.support.Sessions;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

class AuthTest extends ApiTest {

    private MvcResult selectFrom(String host, String json) throws Exception {
        return mvc.perform(post("/api/auth/select").header("Host", host)
                .contentType(MediaType.APPLICATION_JSON).content(json)).andReturn();
    }

    private String idOf(String username) throws Exception {
        return Sessions.idOf(mvc, username);
    }

    @Test
    void localAccessDependsOnHostAndProxyHeaders() throws Exception {
        String body = "{\"userId\":\"" + idOf("ana") + "\"}";
        assertThat(selectFrom("localhost:8090", body).getResponse().getContentAsString()).contains("\"localAccess\":true");
        assertThat(selectFrom("127.0.0.1:8090", body).getResponse().getContentAsString()).contains("\"localAccess\":true");
        assertThat(selectFrom("meu-pc.tail1234.ts.net", body).getResponse().getContentAsString())
                .contains("\"localAccess\":false");
        String proxied = mvc.perform(post("/api/auth/select").header("Host", "localhost")
                        .header("X-Forwarded-For", "100.64.0.9")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andReturn().getResponse().getContentAsString();
        assertThat(proxied).contains("\"localAccess\":false");
    }

    @Test
    void passwordLoginRouteIsGone() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"ana\",\"password\":\"x\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void seedsTwoUsersWithOptionalBcryptPinAndUuidIds() {
        var hashes = jdbc.queryForList("SELECT pin_hash FROM users WHERE username IN ('ana','beto') ORDER BY username",
                String.class);
        assertThat(hashes).hasSize(2);
        assertThat(hashes.get(0)).isNull();
        assertThat(hashes.get(1)).startsWith("$2");
        assertThat(jdbc.queryForList("SELECT id FROM users", String.class))
                .allMatch(id -> java.util.UUID.fromString(id).version() == 7);
    }

    @Test
    void anyApiRouteWithoutSessionReturns401Json() throws Exception {
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401));
        mvc.perform(get("/api/stream/1")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/inexistente")).andExpect(status().isUnauthorized());
    }

    @Test
    void selectSetsHttpOnlyLaxCookieAndMeWorks() throws Exception {
        MvcResult result = selectFrom("localhost:8090", "{\"userId\":\"" + idOf("ana") + "\"}");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        String setCookie = result.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).contains("SESSION=", "HttpOnly", "SameSite=Lax", "Max-Age=2592000");
        assertThat(setCookie).doesNotContain("Secure");
        assertThat(result.getResponse().getContentAsString()).contains("\"username\":\"ana\"", "\"displayName\":\"Ana\"")
                .doesNotContain("pin", "password");

        Cookie cookie = result.getResponse().getCookie("SESSION");
        mvc.perform(get("/api/me").header("Host", "localhost:8090").cookie(cookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("ana"))
                .andExpect(jsonPath("$.localAccess").value(true));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM spring_session", Integer.class)).isPositive();
    }

    @Test
    void errorBodiesAlwaysCarryTypeAndInstance() throws Exception {
        String[] bodies = {"{\"userId\":\"00000000-0000-7000-8000-000000000000\"}", "{\"userId\":\"\"}", "{\"userId\":"};
        int[] statuses = {404, 400, 400};
        for (int i = 0; i < bodies.length; i++) {
            MvcResult r = selectFrom("localhost", bodies[i]);
            String json = r.getResponse().getContentAsString();
            assertThat(r.getResponse().getStatus()).isEqualTo(statuses[i]);
            assertThat(json).contains("\"type\":\"about:blank\"", "\"instance\":\"/api/auth/select\"");
        }
        assertThat(selectFrom("localhost", bodies[2]).getResponse().getContentAsString()).contains("JSON inválido");
        mvc.perform(get("/api/artists/999999").cookie(Sessions.login(mvc, Sessions.ANA)))
                .andExpect(jsonPath("$.type").value("about:blank"))
                .andExpect(jsonPath("$.instance").value("/api/artists/999999"));
    }

    @Test
    void logoutInvalidatesSessionAndWorksWithoutOne() throws Exception {
        Cookie cookie = Sessions.login(mvc, Sessions.BETO);
        mvc.perform(post("/api/auth/logout").cookie(cookie)).andExpect(status().isNoContent());
        mvc.perform(get("/api/me").cookie(cookie)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/logout")).andExpect(status().isNoContent());
    }
}
