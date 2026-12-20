package com.watersong.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Escolhe o perfil de verdade (cookie de sessão, acesso local, sem PIN) com os usuários de {@code config/application.yml} de teste. */
public final class Sessions {

    public static final String ANA = "ana";
    public static final String BETO = "beto";

    private Sessions() {
    }

    public static String idOf(MockMvc mvc, String username) throws Exception {
        String profiles = mvc.perform(get("/api/auth/profiles").header("Host", "localhost:8090")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        java.util.List<String> ids = JsonPath.read(profiles, "$[?(@.username=='" + username + "')].id");
        return ids.get(0);
    }

    public static Cookie login(MockMvc mvc, String username) throws Exception {
        String body = "{\"userId\":\"%s\"}".formatted(idOf(mvc, username));
        Cookie cookie = mvc.perform(post("/api/auth/select").header("Host", "localhost:8090").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andReturn().getResponse().getCookie("SESSION");
        if (cookie == null) {
            throw new IllegalStateException("login sem cookie de sessão");
        }
        return cookie;
    }
}
