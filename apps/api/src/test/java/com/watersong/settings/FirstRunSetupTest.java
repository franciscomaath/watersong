package com.watersong.settings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** Primeira execução: banco novo, sem perfis semeados. */
@SpringBootTest(properties = {"watersong.users[0].username=", "watersong.users[0].pin=",
        "watersong.users[1].username=", "watersong.users[1].pin="})
@AutoConfigureMockMvc
class FirstRunSetupTest {

    private static final Path DATA = Path.of("target", "test-data", "first-run-" + UUID.randomUUID()).toAbsolutePath();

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
    org.springframework.jdbc.core.JdbcTemplate jdbc;

    private static final String LOCAL = "localhost:8090";
    private static final Path LIBRARY = DATA.resolve("musicas");

    private static String body(String roots, String profiles) {
        return "{\"roots\":" + roots + ",\"profiles\":" + profiles + "}";
    }

    private static String q(String text) {
        return "\"" + text.replace("\\", "\\\\") + "\"";
    }

    private static String rootsJson() {
        return "[{\"path\":" + q(LIBRARY.toString()) + "}]";
    }

    private org.springframework.test.web.servlet.ResultActions setup(String host, String json) throws Exception {
        return mvc.perform(post("/api/setup").header("Host", host).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void firstRunFlow() throws Exception {
        Files.createDirectories(LIBRARY);
        com.watersong.support.Fixtures.copyTo(LIBRARY);

        mvc.perform(get("/api/setup/state").header("Host", LOCAL))
                .andExpect(status().isOk()).andExpect(jsonPath("$.completed").value(false))
                .andExpect(jsonPath("$.hasRoots").value(false)).andExpect(jsonPath("$.hasProfiles").value(false));
        // primeira execução: só setup/state, setup e roots/pick ficam abertos; o resto pede sessão (BUG-016)
        mvc.perform(get("/api/settings/roots").header("Host", LOCAL)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/settings/roots").header("Host", LOCAL).contentType(MediaType.APPLICATION_JSON)
                .content("{\"path\":\"x\"}")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/settings/roots/pick").header("Host", LOCAL)).andExpect(status().is(org.hamcrest.Matchers
                .not(org.hamcrest.Matchers.anyOf(org.hamcrest.Matchers.is(401), org.hamcrest.Matchers.is(403)))));
        mvc.perform(get("/api/settings/roots").header("Host", "meu-pc.ts.net")).andExpect(status().isForbidden());
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());

        String ana = "{\"username\":\"ana\",\"displayName\":\"Ana Maria\",\"pin\":\"1234\"}";
        String beto = "{\"username\":\"beto\"}";

        // validação por campo (400 com errors)
        setup(LOCAL, body(rootsJson(), "[]")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.profiles").exists());
        setup(LOCAL, body("[]", "[" + ana + "]")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.roots").exists());
        setup(LOCAL, body(rootsJson(), "[" + ana + "," + beto + ",{\"username\":\"cida\",\"pin\":\"5678\"}]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.profiles").exists());
        setup(LOCAL, body(rootsJson(), "[" + ana + ",{\"username\":\"Beto\",\"pin\":\"abc\"}]"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors['profiles[1].username']").exists())
                .andExpect(jsonPath("$.errors['profiles[1].pin']").exists());
        // PIN como número JSON é recusado, igual ao PUT do PIN (BUG-021)
        setup(LOCAL, body(rootsJson(), "[{\"username\":\"carla\",\"pin\":1234}]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors['profiles[0].pin']").exists());
        setup(LOCAL, body(rootsJson(), "[{\"username\":\"ab\",\"pin\":\"123456\"}]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors['profiles[0].username']").exists());
        setup(LOCAL, body(rootsJson(), "[" + ana + "," + ana + "]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors['profiles[1].username']").exists());
        setup(LOCAL, body("[{\"path\":\"relativa\"}]", "[" + ana + "]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors['roots[0].path']").exists());
        setup(LOCAL, body("[{\"path\":" + q(LIBRARY.resolve("nao-existe").toString()) + "}]", "[" + ana + "]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors['roots[0].path']").exists());
        String nested = "[{\"path\":" + q(LIBRARY.toString()) + "},{\"path\":" + q(LIBRARY.resolve("Djanira Sintética").toString()) + "}]";
        setup(LOCAL, body(nested, "[" + ana + "]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors['roots[1].path']").exists());
        // nada disso gravou algo
        mvc.perform(get("/api/setup/state").header("Host", LOCAL))
                .andExpect(jsonPath("$.completed").value(false)).andExpect(jsonPath("$.hasProfiles").value(false));
        // acesso remoto: 403
        setup("meu-pc.ts.net", body(rootsJson(), "[" + ana + "]")).andExpect(status().isForbidden());

        // sucesso: 202, sessão do primeiro perfil e leitura disparada
        var created = setup(LOCAL, body(rootsJson(), "[" + ana + "," + beto + "]"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.user.username").value("ana"))
                .andExpect(jsonPath("$.user.displayName").value("Ana Maria"))
                .andExpect(jsonPath("$.user.localAccess").value(true))
                .andExpect(jsonPath("$.scan.state").exists())
                .andReturn();
        jakarta.servlet.http.Cookie session = created.getResponse().getCookie("SESSION");
        assertThat(session).isNotNull();
        mvc.perform(get("/api/me").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("ana"));
        mvc.perform(get("/api/settings/roots").header("Host", LOCAL).cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/setup/state").header("Host", LOCAL))
                .andExpect(jsonPath("$.completed").value(true)).andExpect(jsonPath("$.hasRoots").value(true))
                .andExpect(jsonPath("$.hasProfiles").value(true));

        // agora é preciso sessão, e o setup não repete
        mvc.perform(get("/api/settings/roots").header("Host", LOCAL)).andExpect(status().isUnauthorized());
        setup(LOCAL, body(rootsJson(), "[{\"username\":\"zeca\",\"pin\":\"4321\"}]"))
                .andExpect(status().isConflict());
        // ana tem PIN, mas o acesso local nunca pede
        assertThat(com.watersong.support.Sessions.login(mvc, "ana")).isNotNull();
        assertThat(jdbc.queryForObject("SELECT pin_hash FROM users WHERE username = 'ana'", String.class)).startsWith("$2");
        assertThat(jdbc.queryForObject("SELECT pin_hash FROM users WHERE username = 'beto'", String.class)).isNull();
    }
}
