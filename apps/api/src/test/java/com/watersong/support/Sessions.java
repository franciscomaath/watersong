package com.watersong.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Faz login de verdade (cookie de sessão) com os usuários de {@code config/application.yml} de teste. */
public final class Sessions {

    public static final String ANA = "ana";
    public static final String BETO = "beto";

    private Sessions() {
    }

    public static Cookie login(MockMvc mvc, String username) throws Exception {
        String body = "{\"username\":\"%s\",\"password\":\"senha-%s\"}".formatted(username, username);
        Cookie cookie = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andReturn().getResponse().getCookie("SESSION");
        if (cookie == null) {
            throw new IllegalStateException("login sem cookie de sessão");
        }
        return cookie;
    }
}
