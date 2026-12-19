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
@SpringBootTest(properties = {"watersong.users[0].username=", "watersong.users[0].password=",
        "watersong.users[1].username=", "watersong.users[1].password="})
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

    @Test
    void firstRunFlow() throws Exception {
        mvc.perform(get("/api/setup/state").header("Host", "localhost:8090"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.completed").value(false));
        // sem perfil ainda: pastas podem ser vistas sem login (somente local)
        mvc.perform(get("/api/settings/roots").header("Host", "localhost:8090")).andExpect(status().isOk());
        mvc.perform(get("/api/settings/roots").header("Host", "meu-pc.ts.net")).andExpect(status().isForbidden());
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());

        mvc.perform(post("/api/setup").header("Host", "localhost:8090").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"profiles\":[]}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/setup").header("Host", "localhost:8090").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"profiles\":[{\"username\":\"a b\",\"password\":\"abcd\"}]}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/setup").header("Host", "meu-pc.ts.net").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"profiles\":[{\"username\":\"ana\",\"password\":\"abcd\"}]}"))
                .andExpect(status().isForbidden());

        mvc.perform(post("/api/setup").header("Host", "localhost:8090").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"profiles\":[{\"username\":\"Ana\",\"displayName\":\"Ana Maria\",\"password\":\"senha-ana\"},"
                                + "{\"username\":\"beto\",\"password\":\"senha-beto\"}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].username").value("ana"));

        // agora é preciso login, e o setup não repete
        mvc.perform(get("/api/settings/roots").header("Host", "localhost:8090")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/setup").header("Host", "localhost:8090").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"profiles\":[{\"username\":\"zeca\",\"password\":\"abcd\"}]}"))
                .andExpect(status().isConflict());
        var login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"ana\",\"password\":\"senha-ana\"}"))
                .andExpect(status().isOk()).andReturn();
        assertThat(login.getResponse().getCookie("SESSION")).isNotNull();
    }
}
