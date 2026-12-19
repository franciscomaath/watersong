package com.watersong.library;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.Fixtures;
import com.watersong.support.ApiTest;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** Scanner contra as fixtures do QA (tests/fixtures/library), copiadas para uma pasta temporária. */
class LibraryScanTest extends ApiTest {

    private Path root;
    private Path cache;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("DELETE FROM library_roots"); // faixas caem em cascata
        jdbc.update("DELETE FROM albums");
        jdbc.update("DELETE FROM artists");
        root = Files.createTempDirectory(Path.of("target"), "scan-root").toAbsolutePath();
        Fixtures.copyTo(root);
        cache = DATA_DIR.resolve("covers");
        jdbc.update("INSERT INTO library_roots (path, path_key, label, enabled, status) VALUES (?,?,?,1,'online')",
                root.toString(), root.toString().toLowerCase(), "Scan");
    }

    @AfterEach
    void restore() {
        jdbc.update("DELETE FROM library_roots");
    }

    private String jdbcState() throws Exception {
        String body = mvc.perform(get("/api/library/scan/status").cookie(ana))
                .andReturn().getResponse().getContentAsString();
        return body.replaceAll(".*\"state\":\"(\\w+)\".*", "$1");
    }

    @Test
    void scansFixturesIncrementallyAndStoresOnlyRelativePaths() throws Exception {
        mvc.perform(get("/api/library/scan/status").cookie(ana)).andExpect(status().isOk());
        scanAndWait();

        mvc.perform(get("/api/library/scan/status").cookie(ana))
                .andExpect(jsonPath("$.state").value("idle"))
                .andExpect(jsonPath("$.filesSeen").value(13)) // o .txt é ignorado
                .andExpect(jsonPath("$.filesProcessed").value(13))
                .andExpect(jsonPath("$.filesSkipped").value(0))
                .andExpect(jsonPath("$.errors").value(0))
                .andExpect(jsonPath("$.finishedAt").exists());

        assertThat(jdbc.queryForObject("SELECT count(*) FROM tracks", Integer.class)).isEqualTo(13);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM albums", Integer.class)).isEqualTo(4);
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM tracks WHERE substr(rel_path, 2, 1) = ':' OR rel_path LIKE '/%' OR instr(rel_path, char(92)) > 0",
                Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tracks WHERE track_key NOT GLOB '[0-9a-f]*' OR length(track_key) <> 40",
                Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM track_fts", Integer.class)).isEqualTo(13);
        assertThat(jdbc.queryForObject("SELECT last_scan_at FROM library_roots", Long.class)).isNotNull();

        // segundo scan sem mudanças: nada reprocessado
        scanAndWait();
        mvc.perform(get("/api/library/scan/status").cookie(ana))
                .andExpect(jsonPath("$.filesProcessed").value(0))
                .andExpect(jsonPath("$.filesSkipped").value(13));

        // um arquivo alterado (mtime) é o único reprocessado
        Path changed = root.resolve("João Teste/Águas de Teste (2019)/02 Maré Alta.mp3");
        Files.setLastModifiedTime(changed, FileTime.fromMillis(System.currentTimeMillis() + 60_000));
        scanAndWait();
        mvc.perform(get("/api/library/scan/status").cookie(ana))
                .andExpect(jsonPath("$.filesProcessed").value(1))
                .andExpect(jsonPath("$.filesSkipped").value(12));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tracks", Integer.class)).isEqualTo(13);
    }

    @Test
    void extractsTagsAndHandlesEdgeCases() throws Exception {
        scanAndWait();

        Map<String, Object> flac24 = jdbc.queryForMap("""
                SELECT t.*, ar.name AS artist, al.title AS album FROM tracks t
                JOIN artists ar ON ar.id = t.artist_id JOIN albums al ON al.id = t.album_id
                WHERE rel_path = 'Djanira Sintética/100% Ondas/1-02 Ressaca.flac'
                """);
        assertThat(flac24).containsEntry("title", "Ressaca").containsEntry("format", "flac")
                .containsEntry("bit_depth", 24).containsEntry("sample_rate", 96000)
                .containsEntry("artist", "Djanira Sintética").containsEntry("album", "100% Ondas")
                .containsEntry("track_no", 2).containsEntry("disc_no", 1).containsEntry("year", 2021);

        Map<String, Object> mp3 = jdbc.queryForMap(
                "SELECT * FROM tracks WHERE rel_path = 'João Teste/Águas de Teste (2019)/01 Correnteza.mp3'");
        assertThat(mp3).containsEntry("format", "mp3").containsEntry("bitrate", 320)
                .containsEntry("sample_rate", 44100).containsEntry("genre", "MPB");
        assertThat(mp3.get("bit_depth")).isNull();
        assertThat(((Number) mp3.get("duration_ms")).longValue()).isBetween(7900L, 8100L);

        // 2 discos
        assertThat(jdbc.queryForObject(
                "SELECT disc_no FROM tracks WHERE rel_path LIKE '%2-01 Maresia.flac'", Integer.class)).isEqualTo(2);

        // ARTIST diferente de ALBUMARTIST
        Map<String, Object> guest = jdbc.queryForMap("""
                SELECT ar.name AS artist, aa.name AS album_artist FROM tracks t
                JOIN artists ar ON ar.id = t.artist_id
                JOIN albums al ON al.id = t.album_id JOIN artists aa ON aa.id = al.album_artist_id
                WHERE t.rel_path LIKE '%03 Participação.mp3'
                """);
        assertThat(guest).containsEntry("artist", "Convidada Especial").containsEntry("album_artist", "Banda Silêncio");

        // arquivo sem nenhuma tag
        Map<String, Object> untagged = jdbc.queryForMap("""
                SELECT t.title, ar.name AS artist, al.title AS album FROM tracks t
                JOIN artists ar ON ar.id = t.artist_id JOIN albums al ON al.id = t.album_id
                WHERE t.rel_path = 'Soltas/faixa sem tags.mp3'
                """);
        assertThat(untagged).containsEntry("title", "faixa sem tags")
                .containsEntry("artist", "Artista desconhecido").containsEntry("album", "Álbum desconhecido");
    }

    @Test
    void generatesSquareCoversFromEmbeddedAndFolderImage() throws Exception {
        scanAndWait();

        long embedded = albumId("Águas de Teste");
        long folder = albumId("100% Ondas");
        long none = albumId("Sem Capa");

        for (long album : List.of(embedded, folder)) {
            for (int size : List.of(96, 300, 600)) {
                byte[] jpeg = mvc.perform(get("/api/covers/{id}?size={s}", album, size).cookie(ana))
                        .andExpect(status().isOk())
                        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                                .header().string("Content-Type", "image/jpeg"))
                        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                                .header().exists("ETag"))
                        .andReturn().getResponse().getContentAsByteArray();
                BufferedImage image = ImageIO.read(new ByteArrayInputStream(jpeg));
                assertThat(image.getWidth()).isEqualTo(size);
                assertThat(image.getHeight()).isEqualTo(size);
            }
        }
        // tamanho padrão é 300
        BufferedImage def = ImageIO.read(new ByteArrayInputStream(
                mvc.perform(get("/api/covers/{id}", embedded).cookie(ana))
                        .andReturn().getResponse().getContentAsByteArray()));
        assertThat(def.getWidth()).isEqualTo(300);

        mvc.perform(get("/api/covers/{id}", none).cookie(ana)).andExpect(status().isNotFound());
        mvc.perform(get("/api/covers/{id}?size=123", embedded).cookie(ana)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/covers/{id}", embedded)).andExpect(status().isUnauthorized());

        // o cache apagado é regenerado a partir da origem
        deleteRecursively(cache.resolve(Long.toString(embedded)));
        mvc.perform(get("/api/covers/{id}?size=96", embedded).cookie(ana)).andExpect(status().isOk());
    }

    @Test
    void scanEndpointsRequireSession() throws Exception {
        mvc.perform(post("/api/library/scan")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/library/scan/status")).andExpect(status().isUnauthorized());
    }

    private long albumId(String title) {
        return jdbc.queryForObject("SELECT id FROM albums WHERE title = ?", Long.class, title);
    }

    private static void deleteRecursively(Path dir) throws IOException {
        try (var walk = Files.walk(dir)) {
            walk.sorted(java.util.Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
        }
    }
}
