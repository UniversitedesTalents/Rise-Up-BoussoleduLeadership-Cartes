CREATE TABLE rise_albums (
  id uuid PRIMARY KEY,
  identity_key text NOT NULL UNIQUE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  family text NOT NULL
);
CREATE TABLE rise_devices (
  token_hash text PRIMARY KEY,
  album_id uuid NOT NULL REFERENCES rise_albums(id) ON DELETE CASCADE
);
CREATE TABLE rise_cards (
  album_id uuid NOT NULL REFERENCES rise_albums(id) ON DELETE CASCADE,
  card integer NOT NULL CHECK (card BETWEEN 1 AND 17),
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (album_id, card)
);
CREATE TABLE rise_recovery (
  album_id uuid PRIMARY KEY REFERENCES rise_albums(id) ON DELETE CASCADE,
  code_hash text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL
);
