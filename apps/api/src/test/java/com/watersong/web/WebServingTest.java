package com.watersong.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class WebServingTest {

    private static final Path BASE = Path.of("target", "test-data", "web-" + UUID.randomUUID()).toAbsolutePath();

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        try {
            Files.createDirectories(BASE.resolve("data"));
            Path web = Files.createDirectories(BASE.resolve("dist/assets"));
            Files.writeString(BASE.resolve("dist/index.html"), "<html>watersong-shell</html>");
            Files.writeString(web.resolve("app.js"), "console.log('ok')");
            Files.writeString(BASE.resolve("dist/manifest.webmanifest"), "{\"name\":\"Watersong\"}");
            Files.writeString(BASE.resolve("segredo.txt"), "fora do dist");
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        registry.add("watersong.data-dir", () -> BASE.resolve("data").toString());
        registry.add("watersong.web-dir", () -> BASE.resolve("dist").toString());
    }

    @Autowired
    MockMvc mvc;

    @Value("${server.address}")
    String serverAddress;

    @Value("${server.port}")
    String serverPort;

    @Test
    void listensOnlyOnLoopbackOnConfigurablePort() {
        assertThat(serverAddress).isEqualTo("127.0.0.1");
        assertThat(serverPort).isEqualTo("8090"); // WATERSONG_PORT muda
    }

    @Test
    void servesShellAndAssetsWithoutLogin() throws Exception {
        // MockMvc não executa o forward: confere o destino; o servidor real entrega o index.html
        mvc.perform(get("/")).andExpect(status().isOk()).andExpect(forwardedUrl("/index.html"));
        mvc.perform(get("/index.html")).andExpect(status().isOk()).andExpect(content().string("<html>watersong-shell</html>"));
        mvc.perform(get("/assets/app.js")).andExpect(status().isOk()).andExpect(content().string("console.log('ok')"));
    }

    @Test
    void manifestIsServedWithItsOwnMediaType() throws Exception {
        mvc.perform(get("/manifest.webmanifest")).andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("application/manifest+json"))
                .andExpect(content().string("{\"name\":\"Watersong\"}"));
    }

    @Test
    void appRoutesFallBackToIndex() throws Exception {
        mvc.perform(get("/library")).andExpect(status().isOk()).andExpect(content().string("<html>watersong-shell</html>"));
        mvc.perform(get("/albums/12/faixas")).andExpect(status().isOk())
                .andExpect(content().string("<html>watersong-shell</html>"));
    }

    @Test
    void missingFilesAndApiAreNotRewritten() throws Exception {
        mvc.perform(get("/assets/nao-existe.js")).andExpect(status().isNotFound());
        mvc.perform(get("/api/nao-existe")).andExpect(status().isUnauthorized());
        mvc.perform(get("/API/nao-existe")).andExpect(status().isNotFound());
        mvc.perform(get("/api")).andExpect(status().isUnauthorized());
    }

    @Test
    void cannotEscapeTheWebFolder() throws Exception {
        for (String uri : new String[] {"/%2e%2e/segredo.txt", "/assets/%2e%2e/%2e%2e/segredo.txt", "/..%2fsegredo.txt",
                "/%5c..%5csegredo.txt"}) {
            String body = mvc.perform(get(uri)).andReturn().getResponse().getContentAsString();
            assertThat(body).as(uri).doesNotContain("fora do dist");
        }
    }
}
