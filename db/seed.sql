-- KaraokeKu seed data
-- Jalankan setelah db/schema.sql di Neon SQL Editor.
-- Aman dijalankan ulang: kategori yang sudah ada diperbarui, bukan diduplikasi.

BEGIN;

INSERT INTO categories (slug, name, icon_name, sort_order, is_active)
VALUES
    ('dangdut', 'Dangdut', 'drum', 10, true),
    ('koplo', 'Koplo', 'guitar', 20, true),
    ('pop-indonesia', 'Pop Indonesia', 'microphone', 30, true),
    ('nostalgia', 'Nostalgia', 'cassette', 40, true),
    ('duet', 'Duet', 'users', 50, true),
    ('religi', 'Religi', 'moon', 60, true),
    ('anak', 'Anak', 'star', 70, true),
    ('daerah', 'Daerah', 'instrument', 80, true),
    ('mancanegara', 'Mancanegara', 'globe', 90, true)
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    icon_name = EXCLUDED.icon_name,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active,
    updated_at = now();

COMMIT;
