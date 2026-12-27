-- KaraokeKu database schema
-- Target: Neon PostgreSQL
-- Catatan: jalankan file ini sekali di Neon SQL Editor, lalu jalankan seed.sql.
-- File ini tidak berisi kredensial, DATABASE_URL, token, atau data pribadi.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- Fungsi umum untuk updated_at.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Pengguna dan login
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username citext NOT NULL UNIQUE,
    email citext UNIQUE,
    display_name text NOT NULL,
    -- Hanya hash password (Argon2id/bcrypt dari aplikasi), tidak pernah password polos.
    password_hash text NOT NULL,
    role text NOT NULL DEFAULT 'user'
        CHECK (role IN ('user', 'admin')),
    is_active boolean NOT NULL DEFAULT true,
    email_verified_at timestamptz,
    last_login_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (char_length(username::text) BETWEEN 3 AND 40),
    CHECK (username::text ~ '^[A-Za-z0-9_.-]+$'),
    CHECK (email IS NULL OR email::text ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
    CHECK (char_length(display_name) BETWEEN 1 AND 80),
    CHECK (char_length(password_hash) >= 20)
);

CREATE TABLE IF NOT EXISTS user_settings (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme text NOT NULL DEFAULT 'dark-green'
        CHECK (theme IN ('dark-green', 'dark', 'light')),
    language_code text NOT NULL DEFAULT 'id'
        CHECK (char_length(language_code) BETWEEN 2 AND 10),
    autoplay_next boolean NOT NULL DEFAULT true,
    prefer_ad_free boolean NOT NULL DEFAULT true,
    search_sort text NOT NULL DEFAULT 'popular'
        CHECK (search_sort IN ('popular', 'views', 'likes', 'newest')),
    master_volume smallint NOT NULL DEFAULT 80
        CHECK (master_volume BETWEEN 0 AND 100),
    vocal_volume smallint NOT NULL DEFAULT 50
        CHECK (vocal_volume BETWEEN 0 AND 100),
    lyrics_font_size smallint NOT NULL DEFAULT 36
        CHECK (lyrics_font_size BETWEEN 18 AND 72),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- Token sesi acak dikirim ke perangkat; database hanya menyimpan hash-nya.
    token_hash text NOT NULL UNIQUE,
    device_name text,
    ip_address inet,
    user_agent text,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    last_seen_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (char_length(token_hash) >= 32),
    CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_expires
    ON auth_sessions (user_id, expires_at DESC)
    WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (char_length(token_hash) >= 32),
    CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_created
    ON password_reset_tokens (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Ruangan karaoke, anggota, perangkat, dan remote QR
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS karaoke_rooms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL,
    -- Kode pendek yang tampil/tertanam di QR remote. Bukan rahasia login.
    room_code text NOT NULL UNIQUE,
    is_public boolean NOT NULL DEFAULT false,
    allow_guest_queue boolean NOT NULL DEFAULT true,
    settings jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (char_length(name) BETWEEN 1 AND 80),
    CHECK (room_code ~ '^[A-Z0-9]{6,12}$')
);

CREATE INDEX IF NOT EXISTS idx_karaoke_rooms_owner
    ON karaoke_rooms (owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS room_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id uuid NOT NULL REFERENCES karaoke_rooms(id) ON DELETE CASCADE,
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    guest_display_name text,
    -- Token tamu acak hanya disimpan sebagai hash.
    guest_token_hash text UNIQUE,
    role text NOT NULL DEFAULT 'member'
        CHECK (role IN ('host', 'member', 'guest')),
    joined_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz,
    CHECK (
        (user_id IS NOT NULL AND guest_token_hash IS NULL)
        OR
        (user_id IS NULL AND guest_token_hash IS NOT NULL AND guest_display_name IS NOT NULL)
    ),
    CHECK (guest_token_hash IS NULL OR char_length(guest_token_hash) >= 32)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_room_members_room_user
    ON room_members (room_id, user_id)
    WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_room_members_room_joined
    ON room_members (room_id, joined_at);

CREATE TABLE IF NOT EXISTS devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    room_id uuid REFERENCES karaoke_rooms(id) ON DELETE SET NULL,
    name text NOT NULL,
    device_type text NOT NULL
        CHECK (device_type IN ('tv', 'tablet', 'phone', 'remote', 'browser', 'other')),
    -- Token perangkat acak hanya disimpan sebagai hash.
    device_token_hash text UNIQUE,
    is_active boolean NOT NULL DEFAULT true,
    last_seen_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (char_length(name) BETWEEN 1 AND 80),
    CHECK (device_token_hash IS NULL OR char_length(device_token_hash) >= 32)
);

CREATE INDEX IF NOT EXISTS idx_devices_user_active
    ON devices (user_id, is_active, last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_devices_room_active
    ON devices (room_id, is_active, last_seen_at DESC);

-- ---------------------------------------------------------------------------
-- Kategori, lagu, dan sumber lagu
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    icon_name text,
    sort_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CHECK (char_length(name) BETWEEN 1 AND 60)
);

CREATE INDEX IF NOT EXISTS idx_categories_active_sort
    ON categories (is_active, sort_order, name);

CREATE TABLE IF NOT EXISTS songs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    artist text,
    duration_seconds integer
        CHECK (duration_seconds IS NULL OR duration_seconds > 0),
    thumbnail_url text,
    language_code text
        CHECK (language_code IS NULL OR char_length(language_code) BETWEEN 2 AND 10),
    source_type text NOT NULL
        CHECK (source_type IN ('youtube', 'local', 'licensed')),
    youtube_video_id text,
    youtube_channel_id text,
    youtube_channel_name text,
    view_count bigint NOT NULL DEFAULT 0
        CHECK (view_count >= 0),
    like_count bigint NOT NULL DEFAULT 0
        CHECK (like_count >= 0),
    embeddable boolean,
    -- Status iklan YouTube tidak dibuka publik; nilai ini hanya perkiraan/observasi.
    ad_likelihood text NOT NULL DEFAULT 'unknown'
        CHECK (ad_likelihood IN ('ad_free', 'likely_none', 'possible', 'likely', 'unknown')),
    ad_observed boolean,
    ad_last_observed_at timestamptz,
    license_name text,
    license_url text,
    created_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
    is_public boolean NOT NULL DEFAULT false,
    search_vector tsvector GENERATED ALWAYS AS (
        to_tsvector(
            'simple',
            coalesce(title, '') || ' ' || coalesce(artist, '') || ' ' ||
            coalesce(youtube_channel_name, '')
        )
    ) STORED,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (char_length(title) BETWEEN 1 AND 300),
    CHECK (artist IS NULL OR char_length(artist) <= 200),
    CHECK (
        (source_type = 'youtube' AND youtube_video_id IS NOT NULL)
        OR
        (source_type IN ('local', 'licensed'))
    ),
    CHECK (youtube_video_id IS NULL OR youtube_video_id ~ '^[A-Za-z0-9_-]{6,32}$'),
    CHECK (source_type <> 'licensed' OR license_name IS NOT NULL),
    CHECK (
        (ad_observed IS NULL AND ad_last_observed_at IS NULL)
        OR
        (ad_observed IS NOT NULL AND ad_last_observed_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_songs_youtube_video_id
    ON songs (youtube_video_id)
    WHERE youtube_video_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_songs_search_vector
    ON songs USING gin (search_vector);

CREATE INDEX IF NOT EXISTS idx_songs_popular
    ON songs (view_count DESC, like_count DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_songs_source_ad_popular
    ON songs (source_type, ad_likelihood, view_count DESC, like_count DESC);

CREATE INDEX IF NOT EXISTS idx_songs_created_by
    ON songs (created_by_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS song_categories (
    song_id uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (song_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_song_categories_category_song
    ON song_categories (category_id, song_id);

-- Metadata file sendiri/berlisensi. Binary besar tidak disimpan di database.
CREATE TABLE IF NOT EXISTS song_files (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    song_id uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    owner_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
    file_role text NOT NULL DEFAULT 'karaoke'
        CHECK (file_role IN ('original', 'karaoke', 'instrumental', 'vocals', 'lyrics')),
    storage_provider text NOT NULL
        CHECK (storage_provider IN ('local', 'google_drive', 'object_storage', 'url')),
    storage_key text,
    storage_url text,
    original_filename text,
    mime_type text,
    file_size_bytes bigint
        CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
    checksum_sha256 text,
    lyrics_storage_key text,
    lyrics_storage_url text,
    has_vocals boolean,
    is_ad_free boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (storage_key IS NOT NULL OR storage_url IS NOT NULL),
    CHECK (checksum_sha256 IS NULL OR checksum_sha256 ~ '^[a-f0-9]{64}$')
);

CREATE INDEX IF NOT EXISTS idx_song_files_song_role
    ON song_files (song_id, file_role, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_song_files_owner_created
    ON song_files (owner_user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Penghapus vokal untuk file milik pengguna
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vocal_removal_jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    song_id uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    source_file_id uuid NOT NULL REFERENCES song_files(id) ON DELETE RESTRICT,
    instrumental_file_id uuid REFERENCES song_files(id) ON DELETE SET NULL,
    vocals_file_id uuid REFERENCES song_files(id) ON DELETE SET NULL,
    status text NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'cancelled')),
    model_name text,
    method text,
    quality text NOT NULL DEFAULT 'balanced'
        CHECK (quality IN ('fast', 'balanced', 'high')),
    priority integer NOT NULL DEFAULT 0,
    progress_percent smallint NOT NULL DEFAULT 0
        CHECK (progress_percent BETWEEN 0 AND 100),
    attempts integer NOT NULL DEFAULT 0
        CHECK (attempts >= 0),
    worker_id text,
    error_code text,
    error_message text,
    queued_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    finished_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (status <> 'completed' OR instrumental_file_id IS NOT NULL),
    CHECK (status <> 'failed' OR error_message IS NOT NULL),
    CHECK (started_at IS NULL OR started_at >= queued_at),
    CHECK (finished_at IS NULL OR started_at IS NULL OR finished_at >= started_at),
    CHECK (instrumental_file_id IS NULL OR instrumental_file_id <> source_file_id),
    CHECK (vocals_file_id IS NULL OR vocals_file_id <> source_file_id)
);

CREATE INDEX IF NOT EXISTS idx_vocal_removal_jobs_queue
    ON vocal_removal_jobs (status, priority DESC, queued_at)
    WHERE status IN ('queued', 'processing');

CREATE INDEX IF NOT EXISTS idx_vocal_removal_jobs_user_created
    ON vocal_removal_jobs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_vocal_removal_jobs_song_created
    ON vocal_removal_jobs (song_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Playlist, favorit, antrean, riwayat, dan keadaan putar ruangan
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS playlists (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL,
    description text,
    is_public boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (char_length(name) BETWEEN 1 AND 100)
);

CREATE INDEX IF NOT EXISTS idx_playlists_owner_created
    ON playlists (owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS playlist_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    playlist_id uuid NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
    song_id uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    position integer NOT NULL CHECK (position > 0),
    added_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (playlist_id, position),
    UNIQUE (playlist_id, song_id)
);

CREATE INDEX IF NOT EXISTS idx_playlist_items_playlist_position
    ON playlist_items (playlist_id, position);

CREATE TABLE IF NOT EXISTS favorites (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    song_id uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, song_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_user_created
    ON favorites (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS queue_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id uuid NOT NULL REFERENCES karaoke_rooms(id) ON DELETE CASCADE,
    song_id uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    added_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
    added_by_member_id uuid REFERENCES room_members(id) ON DELETE SET NULL,
    position integer NOT NULL CHECK (position > 0),
    status text NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'playing', 'played', 'skipped', 'removed')),
    queued_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    finished_at timestamptz,
    skip_reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (started_at IS NULL OR started_at >= queued_at),
    CHECK (finished_at IS NULL OR started_at IS NULL OR finished_at >= started_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_queue_items_room_active_position
    ON queue_items (room_id, position)
    WHERE status IN ('queued', 'playing');

CREATE UNIQUE INDEX IF NOT EXISTS uq_queue_items_room_one_playing
    ON queue_items (room_id)
    WHERE status = 'playing';

CREATE INDEX IF NOT EXISTS idx_queue_items_room_status_position
    ON queue_items (room_id, status, position);

CREATE INDEX IF NOT EXISTS idx_queue_items_song_created
    ON queue_items (song_id, created_at DESC);

CREATE TABLE IF NOT EXISTS room_playback_state (
    room_id uuid PRIMARY KEY REFERENCES karaoke_rooms(id) ON DELETE CASCADE,
    current_queue_item_id uuid REFERENCES queue_items(id) ON DELETE SET NULL,
    playback_status text NOT NULL DEFAULT 'idle'
        CHECK (playback_status IN ('idle', 'playing', 'paused', 'loading', 'error')),
    position_seconds numeric(10,3) NOT NULL DEFAULT 0
        CHECK (position_seconds >= 0),
    updated_by_device_id uuid REFERENCES devices(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS play_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES users(id) ON DELETE SET NULL,
    room_id uuid REFERENCES karaoke_rooms(id) ON DELETE SET NULL,
    song_id uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    queue_item_id uuid REFERENCES queue_items(id) ON DELETE SET NULL,
    source_type text NOT NULL
        CHECK (source_type IN ('youtube', 'local', 'licensed')),
    played_at timestamptz NOT NULL DEFAULT now(),
    duration_played_seconds integer
        CHECK (duration_played_seconds IS NULL OR duration_played_seconds >= 0),
    completed boolean NOT NULL DEFAULT false,
    skipped boolean NOT NULL DEFAULT false,
    CHECK (NOT (completed AND skipped))
);

CREATE INDEX IF NOT EXISTS idx_play_history_user_played
    ON play_history (user_id, played_at DESC);

CREATE INDEX IF NOT EXISTS idx_play_history_room_played
    ON play_history (room_id, played_at DESC);

CREATE INDEX IF NOT EXISTS idx_play_history_song_played
    ON play_history (song_id, played_at DESC);

-- ---------------------------------------------------------------------------
-- Observasi iklan dan cache pencarian
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ad_observations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    song_id uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    user_id uuid REFERENCES users(id) ON DELETE SET NULL,
    room_id uuid REFERENCES karaoke_rooms(id) ON DELETE SET NULL,
    observed_ad boolean NOT NULL,
    notes text,
    observed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ad_observations_song_observed
    ON ad_observations (song_id, observed_at DESC);

CREATE TABLE IF NOT EXISTS search_cache (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cache_key text NOT NULL UNIQUE,
    -- Query yang diketik pengguna.
    query_text text NOT NULL,
    -- Query belakang layar, misalnya query_text + ' karaoke'. Tidak ditampilkan ke pengguna.
    hidden_query_text text NOT NULL,
    category_slug text,
    provider text NOT NULL DEFAULT 'youtube'
        CHECK (provider IN ('youtube', 'local', 'licensed', 'mixed')),
    -- Ringkasan hasil terurut: song_id/youtube_video_id, views, likes, skor, dan tanda iklan.
    results jsonb NOT NULL DEFAULT '[]'::jsonb,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (expires_at > created_at),
    CHECK (jsonb_typeof(results) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_search_cache_expires
    ON search_cache (expires_at);

CREATE INDEX IF NOT EXISTS idx_search_cache_query_created
    ON search_cache (lower(query_text), created_at DESC);

-- ---------------------------------------------------------------------------
-- Trigger updated_at
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    table_name text;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'users',
        'user_settings',
        'karaoke_rooms',
        'devices',
        'categories',
        'songs',
        'song_files',
        'vocal_removal_jobs',
        'playlists',
        'queue_items',
        'room_playback_state',
        'search_cache'
    ]
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', table_name, table_name);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I '
            'FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
            table_name,
            table_name
        );
    END LOOP;
END;
$$;

COMMIT;
