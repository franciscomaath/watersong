package com.watersong.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.watersong.library.LibraryScanService;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Base dos testes de API: um banco SQLite novo por execução em {@code target/test-data} (nunca fora do projeto),
 * um contexto Spring compartilhado e a biblioteca de fixtures copiada uma vez para uma pasta temporária.
 */
@SpringBootTest
@AutoConfigureMockMvc
public abstract class ApiTest {

    private static final Path BASE = Path.of("target", "test-data", UUID.randomUUID().toString()).toAbsolutePath();
    protected static final Path DATA_DIR = BASE.resolve("data");
    /** Cópia das fixtures; é a pasta cadastrada como biblioteca. */
    protected static final Path LIBRARY = BASE.resolve("library");

    static {
        try {
            Files.createDirectories(DATA_DIR);
            Files.createDirectories(LIBRARY);
            Fixtures.copyTo(LIBRARY);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("watersong.data-dir", DATA_DIR::toString);
    }

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected LibraryScanService scanService;

    protected Cookie ana;
    protected Cookie beto;

    @BeforeEach
    void logins() throws Exception {
        ana = Sessions.login(mvc, Sessions.ANA);
        beto = Sessions.login(mvc, Sessions.BETO);
    }

    /** Cadastra a pasta das fixtures (se ainda não estiver) e escaneia uma vez. */
    protected long ensureLibrary() throws Exception {
        Long id = jdbc.query("SELECT id FROM library_roots WHERE path = ?",
                rs -> rs.next() ? rs.getLong(1) : null, LIBRARY.toString());
        if (id == null) {
            jdbc.update("INSERT INTO library_roots (path, path_key, label, enabled, status) VALUES (?,?,?,1,'online')",
                    LIBRARY.toString(), LIBRARY.toString().toLowerCase(), "Fixtures");
            id = jdbc.queryForObject("SELECT id FROM library_roots WHERE path = ?", Long.class, LIBRARY.toString());
        }
        if (jdbc.queryForObject("SELECT count(*) FROM tracks WHERE root_id = ?", Integer.class, id) == 0) {
            scanAndWait();
        }
        return id;
    }

    protected void scanAndWait() throws Exception {
        mvc.perform(post("/api/library/scan").cookie(ana));
        long deadline = System.nanoTime() + Duration.ofSeconds(60).toNanos();
        while (System.nanoTime() < deadline) {
            String body = mvc.perform(get("/api/library/scan/status").cookie(ana))
                    .andReturn().getResponse().getContentAsString();
            if (!body.contains("\"running\"")) {
                return;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("scan não terminou");
    }

    protected long track(String title) {
        return jdbc.queryForObject("SELECT id FROM tracks WHERE title = ?", Long.class, title);
    }

    protected String trackKey(String title) {
        return jdbc.queryForObject("SELECT track_key FROM tracks WHERE title = ?", String.class, title);
    }
}
