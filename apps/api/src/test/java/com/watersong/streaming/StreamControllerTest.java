package com.watersong.streaming;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.PostgresTestcontainer;
import com.watersong.support.Sessions;
import jakarta.servlet.http.Cookie;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestcontainer.class)
class StreamControllerTest {

    private static final int SIZE = 100;

    @TempDir
    static Path root;

    @DynamicPropertySource
    static void libraryRoot(DynamicPropertyRegistry registry) {
        registry.add("watersong.library.root", () -> root.toString());
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    private Cookie session;
    private byte[] content;
    private long trackId;

    @BeforeEach
    void setUp() throws Exception {
        session = Sessions.login(mvc, Sessions.ANA);
        jdbc.update("DELETE FROM tracks");
        jdbc.update("DELETE FROM albums");
        jdbc.update("DELETE FROM artists");

        content = new byte[SIZE];
        for (int i = 0; i < SIZE; i++) {
            content[i] = (byte) i;
        }
        // nome com acento, espaço e % como na biblioteca real
        Path dir = Files.createDirectories(root.resolve("100% Jean-Michel"));
        Files.write(dir.resolve("02 - Équinoxe (Pt. 4).mp3"), content);
        trackId = insertTrack("100% Jean-Michel/02 - Équinoxe (Pt. 4).mp3", "mp3");
    }

    private MockHttpServletRequestBuilder stream(Object id) {
        return get("/api/stream/{id}", id).cookie(session);
    }

    @Test
    void withoutSessionReturns401() throws Exception {
        mvc.perform(get("/api/stream/{id}", trackId)).andExpect(status().isUnauthorized());
    }

    @Test
    void withoutRangeReturnsWholeFile() throws Exception {
        byte[] body = mvc.perform(stream(trackId))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCEPT_RANGES, "bytes"))
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "audio/mpeg"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(body).isEqualTo(content);
    }

    @Test
    void closedRangeReturns206WithContentRange() throws Exception {
        byte[] body = mvc.perform(stream(trackId).header(HttpHeaders.RANGE, "bytes=10-19"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes 10-19/" + SIZE))
                .andExpect(header().string(HttpHeaders.CONTENT_LENGTH, "10"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(body).containsExactly(java.util.Arrays.copyOfRange(content, 10, 20));
    }

    @Test
    void openEndedRangeReturnsUntilEnd() throws Exception {
        byte[] body = mvc.perform(stream(trackId).header(HttpHeaders.RANGE, "bytes=90-"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes 90-99/" + SIZE))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(body).containsExactly(java.util.Arrays.copyOfRange(content, 90, 100));
    }

    @Test
    void rangeBeyondFileReturns416() throws Exception {
        mvc.perform(stream(trackId).header(HttpHeaders.RANGE, "bytes=500-600"))
                .andExpect(status().isRequestedRangeNotSatisfiable())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes */" + content.length))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().bytes(new byte[0]));
    }

    @Test
    void unknownTrackReturns404() throws Exception {
        mvc.perform(stream(999_999))
                .andExpect(status().isNotFound())
                .andExpect(header().string("Content-Type", org.hamcrest.Matchers.startsWith("application/problem+json")))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.instance")
                        .value("/api/stream/999999"));
    }

    @Test
    void pathEscapingTheRootReturns404() throws Exception {
        Path outside = Files.createTempFile("outside", ".mp3");
        try {
            Files.write(outside, content);
            String escaping = "../" + outside.getFileName();
            // garante que o arquivo é alcançável a partir da raiz: só a validação o impede
            assertThat(root.resolve(escaping).normalize()).isEqualTo(outside.toAbsolutePath().normalize());
            long id = insertTrack(escaping, "mp3");
            mvc.perform(stream(id)).andExpect(status().isNotFound());
        } finally {
            Files.deleteIfExists(outside);
        }
    }

    private long insertTrack(String relPath, String format) {
        Long artistId = jdbc.queryForObject("""
                INSERT INTO artists (name, sort_name, name_normalized) VALUES ('A', 'A', 'a')
                ON CONFLICT (name_normalized) DO UPDATE SET name = 'A' RETURNING id
                """, Long.class);
        Long albumId = jdbc.queryForObject(
                "INSERT INTO albums (title, album_artist_id) VALUES ('Al', ?) RETURNING id", Long.class, artistId);
        return jdbc.queryForObject("""
                INSERT INTO tracks (title, album_id, artist_id, rel_path, file_size, mtime, format)
                VALUES ('T', ?, ?, ?, ?, ?, ?) RETURNING id
                """, Long.class, albumId, artistId, relPath, (long) SIZE, Timestamp.from(Instant.now()), format);
    }
}
