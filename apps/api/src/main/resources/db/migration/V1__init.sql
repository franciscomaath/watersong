-- Extensões para busca tolerante a erro de digitação e a acentos
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() não é IMMUTABLE, então não pode ser usada em índice funcional.
-- Este wrapper fixa o dicionário e é seguro declarar IMMUTABLE.
CREATE FUNCTION ws_normalize(text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
    RETURN lower(public.unaccent('public.unaccent'::regdictionary, $1));

CREATE TABLE users (
    id            bigserial PRIMARY KEY,
    username      text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    display_name  text NOT NULL
);

CREATE TABLE artists (
    id              bigserial PRIMARY KEY,
    name            text NOT NULL,
    sort_name       text NOT NULL,
    name_normalized text NOT NULL UNIQUE
);

CREATE TABLE albums (
    id              bigserial PRIMARY KEY,
    title           text NOT NULL,
    album_artist_id bigint NOT NULL REFERENCES artists (id),
    year            integer,
    cover_path      text
);

CREATE TABLE tracks (
    id          bigserial PRIMARY KEY,
    title       text NOT NULL,
    album_id    bigint NOT NULL REFERENCES albums (id),
    artist_id   bigint NOT NULL REFERENCES artists (id),
    track_no    integer,
    disc_no     integer,
    duration_ms bigint NOT NULL DEFAULT 0,
    genre       text,
    year        integer,
    rel_path    text NOT NULL UNIQUE, -- relativo a WATERSONG_LIBRARY_ROOT, nunca absoluto
    file_size   bigint NOT NULL,
    mtime       timestamptz NOT NULL,
    format      text NOT NULL,
    bitrate     integer,
    sample_rate integer,
    bit_depth   integer
);

CREATE TABLE plays (
    id         bigserial PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES users (id),
    track_id   bigint NOT NULL REFERENCES tracks (id),
    started_at timestamptz NOT NULL DEFAULT now(),
    played_ms  bigint NOT NULL DEFAULT 0,
    source     text NOT NULL CHECK (source IN ('album', 'playlist', 'search', 'artist', 'queue'))
);

CREATE TABLE favorites (
    user_id    bigint NOT NULL REFERENCES users (id),
    track_id   bigint NOT NULL REFERENCES tracks (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, track_id)
);

CREATE TABLE playlists (
    id         bigserial PRIMARY KEY,
    owner_id   bigint NOT NULL REFERENCES users (id),
    name       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE playlist_tracks (
    playlist_id bigint NOT NULL REFERENCES playlists (id) ON DELETE CASCADE,
    track_id    bigint NOT NULL REFERENCES tracks (id),
    position    integer NOT NULL,
    PRIMARY KEY (playlist_id, position)
);

-- Busca (trigram sobre texto normalizado)
CREATE INDEX idx_artists_name_trgm ON artists USING gin (name_normalized gin_trgm_ops);
CREATE INDEX idx_albums_title_trgm ON albums USING gin (ws_normalize(title) gin_trgm_ops);
CREATE INDEX idx_tracks_title_trgm ON tracks USING gin (ws_normalize(title) gin_trgm_ops);

-- Navegação e histórico
CREATE INDEX idx_albums_artist ON albums (album_artist_id);
CREATE INDEX idx_tracks_album ON tracks (album_id);
CREATE INDEX idx_tracks_artist ON tracks (artist_id);
CREATE INDEX idx_plays_user_started ON plays (user_id, started_at DESC);
CREATE INDEX idx_playlists_owner ON playlists (owner_id);
