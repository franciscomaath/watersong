-- Baseline v2 (SQLite). Tempos em epoch ms (INTEGER, UTC). IDs sincronizados: UUID v7 em TEXT.

-- Única tabela com caminho absoluto de pasta de música
CREATE TABLE library_roots (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    path         TEXT NOT NULL UNIQUE,
    path_key     TEXT NOT NULL UNIQUE, -- caminho normalizado (minúsculas, '/', sem barra final) para comparar
    label        TEXT NOT NULL,
    enabled      INTEGER NOT NULL DEFAULT 1,
    status       TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'offline')),
    last_scan_at INTEGER
);

CREATE TABLE users (
    id            TEXT PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name  TEXT NOT NULL
);

CREATE TABLE app_settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE sync_tokens (
    user_id   TEXT PRIMARY KEY REFERENCES users (id),
    device_id TEXT NOT NULL,
    token     TEXT NOT NULL, -- protegido (DPAPI no Windows) pelo módulo sync
    hub_url   TEXT NOT NULL
);

CREATE TABLE artists (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,
    sort_name       TEXT NOT NULL,
    name_normalized TEXT NOT NULL UNIQUE
);

CREATE TABLE albums (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    title            TEXT NOT NULL,
    title_normalized TEXT NOT NULL,
    album_artist_id  INTEGER NOT NULL REFERENCES artists (id),
    year             INTEGER,
    cover_root_id    INTEGER REFERENCES library_roots (id) ON DELETE SET NULL,
    cover_path       TEXT -- relativo à pasta cover_root_id
);

CREATE TABLE tracks (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    root_id          INTEGER NOT NULL REFERENCES library_roots (id) ON DELETE CASCADE,
    rel_path         TEXT NOT NULL, -- relativo à pasta, nunca absoluto
    title            TEXT NOT NULL,
    title_normalized TEXT NOT NULL,
    album_id         INTEGER NOT NULL REFERENCES albums (id),
    artist_id        INTEGER NOT NULL REFERENCES artists (id),
    track_no         INTEGER,
    disc_no          INTEGER,
    duration_ms      INTEGER NOT NULL DEFAULT 0,
    genre            TEXT,
    year             INTEGER,
    file_size        INTEGER NOT NULL,
    mtime            INTEGER NOT NULL,
    format           TEXT NOT NULL,
    bitrate          INTEGER,
    sample_rate      INTEGER,
    bit_depth        INTEGER,
    track_key        TEXT NOT NULL,
    UNIQUE (root_id, rel_path)
);

CREATE INDEX idx_tracks_key ON tracks (track_key);
CREATE INDEX idx_tracks_album ON tracks (album_id);
CREATE INDEX idx_tracks_artist ON tracks (artist_id);
CREATE INDEX idx_albums_artist ON albums (album_artist_id);

-- Busca: rowid = tracks.id; mantida pelo scanner
CREATE VIRTUAL TABLE track_fts USING fts5(
    title, artist, album, genre,
    tokenize = 'unicode61 remove_diacritics 2',
    prefix = '2 3 4'
);

-- apagar a faixa (inclusive em cascata, ao remover uma pasta) apaga a linha da busca
CREATE TRIGGER tracks_fts_cleanup AFTER DELETE ON tracks
BEGIN
    DELETE FROM track_fts WHERE rowid = old.id;
END;

-- Tabelas sincronizadas: id UUID v7, updated_at (ms UTC), deleted, device_id, dirty (pendente de envio)
CREATE TABLE favorites (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users (id),
    track_key   TEXT NOT NULL,
    title       TEXT NOT NULL,
    artist_name TEXT NOT NULL,
    album_title TEXT,
    duration_ms INTEGER,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL,
    deleted     INTEGER NOT NULL DEFAULT 0,
    device_id   TEXT NOT NULL,
    dirty       INTEGER NOT NULL DEFAULT 1,
    UNIQUE (user_id, track_key)
);

CREATE TABLE playlists (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users (id),
    name       TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted    INTEGER NOT NULL DEFAULT 0,
    device_id  TEXT NOT NULL,
    dirty      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE playlist_items (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users (id),
    playlist_id TEXT NOT NULL REFERENCES playlists (id),
    track_key   TEXT NOT NULL,
    title       TEXT NOT NULL,
    artist_name TEXT NOT NULL,
    album_title TEXT,
    duration_ms INTEGER,
    position    TEXT NOT NULL, -- índice fracionário (ordem binária)
    updated_at  INTEGER NOT NULL,
    deleted     INTEGER NOT NULL DEFAULT 0,
    device_id   TEXT NOT NULL,
    dirty       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE plays (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users (id),
    track_key   TEXT NOT NULL,
    title       TEXT NOT NULL,
    artist_name TEXT NOT NULL,
    album_title TEXT,
    duration_ms INTEGER,
    started_at  INTEGER NOT NULL,
    played_ms   INTEGER NOT NULL DEFAULT 0,
    source      TEXT NOT NULL CHECK (source IN ('album', 'playlist', 'search', 'artist', 'queue')),
    updated_at  INTEGER NOT NULL,
    deleted     INTEGER NOT NULL DEFAULT 0,
    device_id   TEXT NOT NULL,
    dirty       INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_favorites_user ON favorites (user_id, deleted, created_at DESC);
CREATE INDEX idx_playlists_user ON playlists (user_id, deleted);
CREATE INDEX idx_items_playlist ON playlist_items (playlist_id, deleted, position);
CREATE INDEX idx_plays_user_started ON plays (user_id, started_at DESC);
CREATE INDEX idx_favorites_dirty ON favorites (dirty) WHERE dirty = 1;
CREATE INDEX idx_playlists_dirty ON playlists (dirty) WHERE dirty = 1;
CREATE INDEX idx_items_dirty ON playlist_items (dirty) WHERE dirty = 1;
CREATE INDEX idx_plays_dirty ON plays (dirty) WHERE dirty = 1;

-- Faixas que o usuário enxerga: só de pastas habilitadas e online
CREATE VIEW visible_tracks AS
SELECT t.* FROM tracks t
JOIN library_roots r ON r.id = t.root_id
WHERE r.enabled = 1 AND r.status = 'online';
