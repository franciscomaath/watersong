package com.watersong.library;

import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * TEMPORÁRIO (Tarefa 2): lista faixas para a página de teste do iOS.
 * Substituído por {@code GET /api/tracks} do módulo catalog (Tarefa 5).
 */
@RestController
@RequestMapping("/api/dev")
@Profile("dev")
class DevTracksController {

    record DevTrack(long id, String title, String format) {
    }

    private final JdbcTemplate jdbc;

    DevTracksController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/tracks")
    List<DevTrack> tracks() {
        return jdbc.query(
                "SELECT id, title, format FROM tracks ORDER BY id",
                (rs, row) -> new DevTrack(rs.getLong("id"), rs.getString("title"), rs.getString("format")));
    }
}
