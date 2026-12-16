package com.watersong.library;

import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Serviço do módulo {@code library}: as pastas de música cadastradas ({@code library_roots}). */
@Service
public class LibraryRoots {

    private static final String SELECT = "SELECT id, path, label, enabled, status, last_scan_at FROM library_roots";

    private final JdbcClient jdbc;

    LibraryRoots(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<LibraryRoot> all() {
        return jdbc.sql(SELECT + " ORDER BY id").query(LibraryRoots::map).list();
    }

    public List<LibraryRoot> enabled() {
        return jdbc.sql(SELECT + " WHERE enabled = 1 ORDER BY id").query(LibraryRoots::map).list();
    }

    public Optional<LibraryRoot> find(long id) {
        return jdbc.sql(SELECT + " WHERE id = :id").param("id", id).query(LibraryRoots::map).optional();
    }

    void setStatus(long id, String status) {
        jdbc.sql("UPDATE library_roots SET status = :s WHERE id = :id").param("s", status).param("id", id).update();
    }

    void touchScan(long id, long epochMillis) {
        jdbc.sql("UPDATE library_roots SET last_scan_at = :t WHERE id = :id").param("t", epochMillis)
                .param("id", id).update();
    }

    public static Path pathOf(LibraryRoot root) {
        return Path.of(root.path());
    }

    private static LibraryRoot map(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new LibraryRoot(rs.getLong("id"), rs.getString("path"), rs.getString("label"),
                rs.getInt("enabled") == 1, rs.getString("status"), com.watersong.common.Rs.longOrNull(rs, "last_scan_at"));
    }
}
