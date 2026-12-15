package com.watersong.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import jakarta.servlet.http.Cookie;
import java.time.Duration;
import org.springframework.test.web.servlet.MockMvc;

public final class Scans {

    private Scans() {
    }

    /** Dispara o scan pela API e espera terminar. */
    public static void scanAndWait(MockMvc mvc, Cookie session) throws Exception {
        mvc.perform(post("/api/library/scan").cookie(session));
        long deadline = System.nanoTime() + Duration.ofSeconds(60).toNanos();
        while (System.nanoTime() < deadline) {
            String body = mvc.perform(get("/api/library/scan/status").cookie(session))
                    .andReturn().getResponse().getContentAsString();
            if (!body.contains("\"running\"")) {
                return;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("scan não terminou");
    }
}
