CREATE TABLE tournament_user_registrations (
  tournament_id INT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  registered BOOLEAN NOT NULL DEFAULT TRUE,
  wants_captain BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tournament_id, user_id)
);

ALTER TABLE tournaments
  ADD COLUMN short_name TEXT,
  ADD COLUMN forum_thread_url TEXT,
  ADD COLUMN spreadsheet_url TEXT;

INSERT INTO tournament_user_registrations (tournament_id, user_id, registered, wants_captain)
SELECT tournament.id, users.user_id, users.registered, users.wants_captain
FROM users
CROSS JOIN (SELECT id FROM tournaments ORDER BY id DESC LIMIT 1) AS tournament
WHERE users.registered = TRUE;

ALTER TABLE users DROP COLUMN registered;
ALTER TABLE users DROP COLUMN wants_captain;

CREATE INDEX idx_tournament_user_registrations_registered
  ON tournament_user_registrations (tournament_id, registered);
