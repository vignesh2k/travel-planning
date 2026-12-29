CREATE TABLE allowed_emails(email TEXT PRIMARY KEY COLLATE NOCASE);
CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL COLLATE NOCASE, google_sub TEXT UNIQUE NOT NULL);
CREATE TABLE trips(
 id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, user_id TEXT NOT NULL REFERENCES users(id),
 destination TEXT NOT NULL, days INTEGER NOT NULL, travel_style TEXT NOT NULL DEFAULT '',
 start_date TEXT, airport_entry TEXT, airport_exit TEXT, document TEXT NOT NULL CHECK(json_valid(document)),
 places TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 centroid_lat REAL, centroid_lng REAL, is_saved INTEGER NOT NULL DEFAULT 0, share_token TEXT UNIQUE
);
CREATE INDEX saved_trips ON trips(user_id,is_saved,created_at DESC);
CREATE TABLE messages(id TEXT PRIMARY KEY, trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
 role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX messages_trip ON messages(trip_id);
CREATE TABLE trip_budgets(trip_id TEXT PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
 currency TEXT NOT NULL, gbp_rate REAL NOT NULL, gbp_rate_date TEXT NOT NULL, days TEXT NOT NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE user_profiles(user_id TEXT PRIMARY KEY REFERENCES users(id), diet TEXT, budget TEXT,
 pace TEXT, interests TEXT NOT NULL, notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
