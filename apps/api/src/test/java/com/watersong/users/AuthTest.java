package com.watersong.users;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.PostgresTestcontainer;
import com.watersong.support.Sessions;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestcontainer.class)
class AuthTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    private MvcResult login(String json) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json))
                .andReturn();
    }

    @Test
    void seedsTwoUsersWithBcryptHashes() {
        var hashes = jdbc.queryForList("SELECT password_hash FROM users ORDER BY username", String.class);
        assertThat(hashes).hasSize(2).allMatch(h -> h.startsWith("$2"));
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
    void loginSetsHttpOnlyLaxCookieAndMeWorks() throws Exception {
        MvcResult result = login("{\"username\":\"ana\",\"password\":\"senha-ana\"}");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        String setCookie = result.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).contains("SESSION=", "HttpOnly", "SameSite=Lax", "Max-Age=2592000");
        assertThat(setCookie).doesNotContain("Secure");
        assertThat(result.getResponse().getContentAsString()).contains("\"username\":\"ana\"", "\"displayName\":\"Ana\"")
                .doesNotContain("password");

        Cookie cookie = result.getResponse().getCookie("SESSION");
        mvc.perform(get("/api/me").cookie(cookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("ana"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM spring_session", Integer.class)).isPositive();
    }

    @Test
    void wrongPasswordAndUnknownUserGetSame401() throws Exception {
        MvcResult wrong = login("{\"username\":\"ana\",\"password\":\"errada\"}");
        MvcResult unknown = login("{\"username\":\"zeca\",\"password\":\"x\"}");
        assertThat(wrong.getResponse().getStatus()).isEqualTo(401);
        assertThat(unknown.getResponse().getStatus()).isEqualTo(401);
        assertThat(wrong.getResponse().getContentAsString()).contains("Usuário ou senha inválidos");
        assertThat(wrong.getResponse().getContentAsString())
                .isEqualTo(unknown.getResponse().getContentAsString().replace("/api/auth/login", "/api/auth/login"));
        assertThat(wrong.getResponse().getCookie("SESSION")).isNull();
    }

    @Test
    void emptyFieldsReturn400WithErrors() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"\",\"password\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.username").exists())
                .andExpect(jsonPath("$.errors.password").exists());
    }

    @Test
    void errorBodiesAlwaysCarryTypeAndInstance() throws Exception {
        String[] bodies = {"{\"username\":\"ana\",\"password\":\"errada\"}",
                "{\"username\":\"\",\"password\":\"x\"}", "{\"username\":"};
        int[] statuses = {401, 400, 400};
        for (int i = 0; i < bodies.length; i++) {
            MvcResult r = login(bodies[i]);
            String json = r.getResponse().getContentAsString();
            assertThat(r.getResponse().getStatus()).isEqualTo(statuses[i]);
            assertThat(json).contains("\"type\":\"about:blank\"", "\"instance\":\"/api/auth/login\"");
        }
        assertThat(login(bodies[2]).getResponse().getContentAsString()).contains("JSON inválido");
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
