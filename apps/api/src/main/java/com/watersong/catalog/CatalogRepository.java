package com.watersong.catalog;

import com.watersong.common.Text;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Consultas de leitura do catálogo (artistas, álbuns, faixas, busca). Só lê; quem grava
 * essas tabelas é o {@code library}. Enxerga só {@code visible_tracks} (pastas online e habilitadas).
 * O campo {@code favorite} vem de um EXISTS em {@code favorites} (tabela do módulo playlists),
 * só para leitura.
 */
@Repository
class CatalogRepository {

    private static final String TRACK_SELECT = """
            SELECT t.id, t.track_key, t.title, ar.id AS artist_id, ar.name AS artist_name, al.id AS album_id,
                   al.title AS album_title, t.track_no, t.disc_no, t.duration_ms, t.genre, t.year, t.format,
                   t.bitrate, t.sample_rate, t.bit_depth, (al.cover_path IS NOT NULL) AS has_cover,
                   EXISTS (SELECT 1 FROM favorites f WHERE f.user_id = :user AND f.track_key = t.track_key
                           AND f.deleted = 0) AS favorite
            FROM visible_tracks t
            JOIN artists ar ON ar.id = t.artist_id
            JOIN albums al ON al.id = t.album_id
            """;

    private static final String ALBUM_SELECT = """
            SELECT al.id, al.title, aa.id AS artist_id, aa.name AS artist_name, al.year,
                   count(t.id) AS track_count, coalesce(sum(t.duration_ms), 0) AS duration_ms,
                   (al.cover_path IS NOT NULL) AS has_cover, max(t.mtime) AS last_added
            FROM albums al
            JOIN artists aa ON aa.id = al.album_artist_id
            JOIN visible_tracks t ON t.album_id = al.id
            """;

    private static final String ALBUM_GROUP = " GROUP BY al.id, aa.id ";

    private static final String ARTIST_SELECT = """
            SELECT a.id, a.name,
                   (SELECT count(*) FROM albums al WHERE al.album_artist_id = a.id
                      AND EXISTS (SELECT 1 FROM visible_tracks t WHERE t.album_id = al.id)) AS album_count,
                   (SELECT count(*) FROM visible_tracks t WHERE t.artist_id = a.id) AS track_count,
                   (SELECT al.id FROM albums al
                    WHERE al.cover_path IS NOT NULL
                      AND EXISTS (SELECT 1 FROM visible_tracks t WHERE t.album_id = al.id)
                      AND (al.album_artist_id = a.id
                           OR EXISTS (SELECT 1 FROM visible_tracks t WHERE t.album_id = al.id AND t.artist_id = a.id))
                    ORDER BY al.year DESC NULLS LAST, al.id DESC LIMIT 1) AS cover_album
            FROM artists a
            """;

    private static final String ARTIST_NOT_EMPTY = """
            (EXISTS (SELECT 1 FROM visible_tracks t WHERE t.artist_id = a.id)
             OR EXISTS (SELECT 1 FROM albums al WHERE al.album_artist_id = a.id
                        AND EXISTS (SELECT 1 FROM visible_tracks t WHERE t.album_id = al.id)))
            """;

    private static final RowMapper<TrackDto> TRACK_MAPPER = (rs, n) -> new TrackDto(
            rs.getLong("id"), rs.getString("track_key"), rs.getString("title"),
            new ArtistRef(rs.getLong("artist_id"), rs.getString("artist_name")),
            new AlbumRef(rs.getLong("album_id"), rs.getString("album_title")),
            integer(rs, "track_no"), integer(rs, "disc_no"), rs.getLong("duration_ms"),
            rs.getString("genre"), integer(rs, "year"), rs.getString("format"),
            integer(rs, "bitrate"), integer(rs, "sample_rate"), integer(rs, "bit_depth"),
            coverUrl(rs.getBoolean("has_cover"), rs.getLong("album_id")),
            "/api/stream/" + rs.getLong("id"), rs.getBoolean("favorite"));

    private static final RowMapper<AlbumSummaryDto> ALBUM_MAPPER = (rs, n) -> new AlbumSummaryDto(
            rs.getLong("id"), rs.getString("title"),
            new ArtistRef(rs.getLong("artist_id"), rs.getString("artist_name")),
            integer(rs, "year"), rs.getInt("track_count"), rs.getLong("duration_ms"),
            coverUrl(rs.getBoolean("has_cover"), rs.getLong("id")));

    private static final RowMapper<ArtistSummaryDto> ARTIST_MAPPER = (rs, n) -> {
        Long coverAlbum = com.watersong.common.Rs.longOrNull(rs, "cover_album");
        return new ArtistSummaryDto(rs.getLong("id"), rs.getString("name"), rs.getInt("album_count"),
                rs.getInt("track_count"), coverAlbum == null ? null : "/api/covers/" + coverAlbum);
    };

    private final JdbcClient jdbc;

    CatalogRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---- artistas

    PageDto<ArtistSummaryDto> artists(int page, int size) {
        long total = jdbc.sql("SELECT count(*) FROM artists a WHERE " + ARTIST_NOT_EMPTY)
                .query(Long.class).single();
        List<ArtistSummaryDto> items = jdbc.sql(ARTIST_SELECT + " WHERE " + ARTIST_NOT_EMPTY
                        + " ORDER BY a.sort_name, a.id LIMIT :limit OFFSET :offset")
                .param("limit", size).param("offset", (long) page * size)
                .query(ARTIST_MAPPER).list();
        return new PageDto<>(items, page, size, total);
    }

    Optional<ArtistSummaryDto> artist(long id) {
        return jdbc.sql(ARTIST_SELECT + " WHERE a.id = :id AND " + ARTIST_NOT_EMPTY).param("id", id)
                .query(ARTIST_MAPPER).optional();
    }

    List<AlbumSummaryDto> albumsOfArtist(long artistId) {
        return jdbc.sql(ALBUM_SELECT + " WHERE al.album_artist_id = :a" + ALBUM_GROUP
                        + " ORDER BY al.year DESC NULLS LAST, al.title_normalized, al.id")
                .param("a", artistId).query(ALBUM_MAPPER).list();
    }

    List<TrackDto> tracksOfArtist(String userId, long artistId) {
        return jdbc.sql(TRACK_SELECT + " WHERE t.artist_id = :a ORDER BY t.year DESC NULLS LAST, al.id, "
                        + "coalesce(t.disc_no, 1), coalesce(t.track_no, 0), t.id")
                .param("user", userId).param("a", artistId).query(TRACK_MAPPER).list();
    }

    // ---- álbuns

    PageDto<AlbumSummaryDto> albums(int page, int size, String sort) {
        long total = jdbc.sql("SELECT count(DISTINCT album_id) FROM visible_tracks").query(Long.class).single();
        String order = switch (sort) {
            case "year" -> "al.year DESC NULLS LAST, al.title_normalized, al.id";
            case "recent" -> "max(t.mtime) DESC, al.id DESC";
            default -> "al.title_normalized, al.id";
        };
        List<AlbumSummaryDto> items = jdbc.sql(ALBUM_SELECT + ALBUM_GROUP + " ORDER BY " + order
                        + " LIMIT :limit OFFSET :offset")
                .param("limit", size).param("offset", (long) page * size)
                .query(ALBUM_MAPPER).list();
        return new PageDto<>(items, page, size, total);
    }

    Optional<AlbumSummaryDto> album(long id) {
        return jdbc.sql(ALBUM_SELECT + " WHERE al.id = :id" + ALBUM_GROUP).param("id", id)
                .query(ALBUM_MAPPER).optional();
    }

    List<TrackDto> tracksOfAlbum(String userId, long albumId) {
        return jdbc.sql(TRACK_SELECT + " WHERE t.album_id = :a ORDER BY coalesce(t.disc_no, 1), "
                        + "coalesce(t.track_no, 0), t.title_normalized, t.id")
                .param("user", userId).param("a", albumId).query(TRACK_MAPPER).list();
    }

    // ---- faixas

    PageDto<TrackDto> tracks(String userId, int page, int size, String sort) {
        long total = jdbc.sql("SELECT count(*) FROM visible_tracks").query(Long.class).single();
        String order = switch (sort) {
            case "artist" -> "ar.name_normalized, al.title_normalized, coalesce(t.disc_no, 1), "
                    + "coalesce(t.track_no, 0), t.id";
            case "recent" -> "t.mtime DESC, t.id DESC";
            default -> "t.title_normalized, t.id";
        };
        List<TrackDto> items = jdbc.sql(TRACK_SELECT + " ORDER BY " + order + " LIMIT :limit OFFSET :offset")
                .param("user", userId).param("limit", size).param("offset", (long) page * size)
                .query(TRACK_MAPPER).list();
        return new PageDto<>(items, page, size, total);
    }

    List<TrackDto> tracksByIds(String userId, Collection<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return jdbc.sql(TRACK_SELECT + " WHERE t.id IN (:ids)")
                .param("user", userId).param("ids", ids).query(TRACK_MAPPER).list();
    }

    List<TrackDto> tracksByKeys(String userId, Collection<String> keys) {
        if (keys.isEmpty()) {
            return List.of();
        }
        return jdbc.sql(TRACK_SELECT + " WHERE t.track_key IN (:keys)")
                .param("user", userId).param("keys", keys).query(TRACK_MAPPER).list();
    }

    List<LibraryTrack> library(String userId) {
        return jdbc.sql("""
                SELECT t.id, t.track_key, ar.id AS artist_id, ar.name AS artist_name, al.id AS album_id, t.genre,
                       t.year, al.year AS album_year, t.duration_ms, (al.cover_path IS NOT NULL) AS has_cover,
                       EXISTS (SELECT 1 FROM favorites f WHERE f.user_id = :user AND f.track_key = t.track_key
                               AND f.deleted = 0) AS favorite
                FROM visible_tracks t
                JOIN artists ar ON ar.id = t.artist_id
                JOIN albums al ON al.id = t.album_id
                ORDER BY t.id
                """)
                .param("user", userId)
                .query((rs, n) -> new LibraryTrack(rs.getLong("id"), rs.getString("track_key"), rs.getLong("artist_id"),
                        rs.getString("artist_name"), rs.getLong("album_id"), rs.getString("genre"),
                        integer(rs, "year"), integer(rs, "album_year"), rs.getLong("duration_ms"),
                        rs.getBoolean("has_cover"), rs.getBoolean("favorite")))
                .list();
    }

    List<AlbumSummaryDto> albumsByIds(Collection<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return jdbc.sql(ALBUM_SELECT + " WHERE al.id IN (:ids)" + ALBUM_GROUP).param("ids", ids)
                .query(ALBUM_MAPPER).list();
    }

    List<Long> existingTrackIds(Collection<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return jdbc.sql("SELECT id FROM visible_tracks WHERE id IN (:ids)").param("ids", ids)
                .query(Long.class).list();
    }

    // ---- busca

    /** Cada palavra da busca precisa começar uma palavra de alguma das colunas (título, artista...). */
    private static String tokenMatch(int tokens, String... columns) {
        StringBuilder sql = new StringBuilder("(");
        for (int i = 0; i < tokens; i++) {
            sql.append(i == 0 ? "" : " AND ").append("(");
            for (int c = 0; c < columns.length; c++) {
                sql.append(c == 0 ? "" : " OR ").append(columns[c]).append(" LIKE :p").append(i)
                        .append(" ESCAPE '\\' OR ").append(columns[c]).append(" LIKE :w").append(i).append(" ESCAPE '\\'");
            }
            sql.append(")");
        }
        return sql.append(")").toString();
    }

    private static final String SCORE = """
            CASE WHEN %1$s = :q THEN 1.0
                 WHEN %1$s LIKE :prefix ESCAPE '\\' THEN 0.9
                 WHEN %1$s LIKE :wordPrefix ESCAPE '\\' THEN 0.8
                 ELSE 0.3 END
            """;

    /** Casar pelo artista ou pelo álbum vale menos que casar pelo título. */
    private static final String OTHER_WEIGHT = "0.6";

    private static String weighted(String column) {
        return "(" + OTHER_WEIGHT + " * " + SCORE.formatted(column) + ")";
    }

    List<ArtistSummaryDto> searchArtists(SearchQuery q, int limit) {
        return search(ARTIST_SELECT + " WHERE " + tokenMatch(q.tokens().size(), "a.name_normalized") + " AND "
                + ARTIST_NOT_EMPTY + " ORDER BY " + SCORE.formatted("a.name_normalized")
                + " DESC, a.sort_name, a.id LIMIT :limit", q, limit, null, ARTIST_MAPPER);
    }

    /** Álbum: pelo título ou pelo nome do artista do álbum. */
    List<AlbumSummaryDto> searchAlbums(SearchQuery q, int limit) {
        String title = "al.title_normalized";
        String artist = "aa.name_normalized";
        return search(ALBUM_SELECT + " WHERE " + tokenMatch(q.tokens().size(), title, artist)
                + ALBUM_GROUP + " ORDER BY max(" + SCORE.formatted(title) + ", " + weighted(artist) + ") DESC, "
                + "aa.name_normalized, al.year NULLS LAST, " + title + ", al.id LIMIT :limit",
                q, limit, null, ALBUM_MAPPER);
    }

    /** Faixa: candidatas pelo índice FTS5 (título, artista, álbum, gênero); ordem por quão bem o título/artista casa. */
    List<TrackDto> searchTracks(String userId, SearchQuery q, int limit) {
        String title = "t.title_normalized";
        String artist = "ar.name_normalized";
        String album = "al.title_normalized";
        return search(TRACK_SELECT + " WHERE t.id IN (SELECT rowid FROM track_fts WHERE track_fts MATCH :fts)"
                + " ORDER BY max(" + SCORE.formatted(title) + ", " + weighted(artist) + ", " + weighted(album)
                + ") DESC, ar.name_normalized, " + album + ", al.id, coalesce(t.disc_no, 1), "
                + "coalesce(t.track_no, 0), " + title + ", t.id LIMIT :limit",
                q, limit, userId, TRACK_MAPPER);
    }

    private <T> List<T> search(String sql, SearchQuery q, int limit, String userId, RowMapper<T> mapper) {
        JdbcClient.StatementSpec spec = jdbc.sql(sql)
                .param("q", q.text())
                .param("prefix", like(q.text()) + "%")
                .param("wordPrefix", "% " + like(q.text()) + "%")
                .param("fts", q.ftsExpression())
                .param("limit", limit);
        for (int i = 0; i < q.tokens().size(); i++) {
            spec = spec.param("p" + i, like(q.tokens().get(i)) + "%")
                    .param("w" + i, "% " + like(q.tokens().get(i)) + "%");
        }
        if (userId != null) {
            spec = spec.param("user", userId);
        }
        return spec.query(mapper).list();
    }

    private static String like(String text) {
        return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    String normalize(String text) {
        return Text.fold(text);
    }

    private static Integer integer(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }

    private static String coverUrl(boolean hasCover, long albumId) {
        return hasCover ? "/api/covers/" + albumId : null;
    }
}
