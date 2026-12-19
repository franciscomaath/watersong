-- Watersong: exporta favoritos, playlists e historico do Postgres do MVP para o JSON
-- aceito por POST /api/settings/import/mvp (ver docs/api-contract.md, 3.7).
-- Somente leitura: nenhum UPDATE/DELETE. Rodado por scripts/export-mvp.ps1.
WITH t AS (
    SELECT tr.id, tr.title, ar.name AS artist_name, al.title AS album_title, tr.duration_ms
    FROM tracks tr
    JOIN artists ar ON ar.id = tr.artist_id
    JOIN albums al ON al.id = tr.album_id
)
SELECT json_build_object(
    'format', 'watersong-mvp-export',
    'version', 1,
    'exportedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'users', COALESCE((
        SELECT json_agg(json_build_object('username', u.username, 'displayName', u.display_name) ORDER BY u.id)
        FROM users u), '[]'::json),
    'favorites', COALESCE((
        SELECT json_agg(json_build_object(
            'username', u.username,
            'createdAt', to_char(f.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            'title', t.title, 'artistName', t.artist_name, 'albumTitle', t.album_title, 'durationMs', t.duration_ms)
            ORDER BY f.created_at)
        FROM favorites f JOIN users u ON u.id = f.user_id JOIN t ON t.id = f.track_id), '[]'::json),
    'playlists', COALESCE((
        SELECT json_agg(json_build_object(
            'username', u.username,
            'name', p.name,
            'createdAt', to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            'items', COALESCE((
                SELECT json_agg(json_build_object(
                    'title', t.title, 'artistName', t.artist_name, 'albumTitle', t.album_title, 'durationMs', t.duration_ms)
                    ORDER BY pt.position)
                FROM playlist_tracks pt JOIN t ON t.id = pt.track_id
                WHERE pt.playlist_id = p.id), '[]'::json))
            ORDER BY p.created_at)
        FROM playlists p JOIN users u ON u.id = p.owner_id), '[]'::json),
    'plays', COALESCE((
        SELECT json_agg(json_build_object(
            'username', u.username,
            'startedAt', to_char(pl.started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            'playedMs', pl.played_ms, 'source', pl.source,
            'title', t.title, 'artistName', t.artist_name, 'albumTitle', t.album_title, 'durationMs', t.duration_ms)
            ORDER BY pl.started_at)
        FROM plays pl JOIN users u ON u.id = pl.user_id JOIN t ON t.id = pl.track_id), '[]'::json)
);
