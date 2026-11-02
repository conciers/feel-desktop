CREATE TABLE users (id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE COLLATE NOCASE,username TEXT NOT NULL UNIQUE COLLATE NOCASE,password_hash TEXT NOT NULL,display_name TEXT NOT NULL,avatar_url TEXT,bio TEXT,is_public INTEGER NOT NULL DEFAULT 0,show_activity INTEGER NOT NULL DEFAULT 0,show_history INTEGER NOT NULL DEFAULT 0,show_liked_tracks INTEGER NOT NULL DEFAULT 0,participate_leaderboards INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,access_hash TEXT NOT NULL UNIQUE,refresh_hash TEXT NOT NULL UNIQUE,access_expires INTEGER NOT NULL,refresh_expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_user ON sessions(user_id);
--> statement-breakpoint
CREATE TABLE library (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL,item_id TEXT NOT NULL,snapshot TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,kind,item_id));
--> statement-breakpoint
CREATE TABLE playlists (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT,is_public INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX playlists_owner ON playlists(user_id);
--> statement-breakpoint
CREATE TABLE playlist_items (id TEXT PRIMARY KEY,playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,track TEXT NOT NULL,position INTEGER NOT NULL,added_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX playlist_items_order ON playlist_items(playlist_id,position);
--> statement-breakpoint
CREATE TABLE playback_events (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,playback_session_id TEXT NOT NULL,data TEXT NOT NULL,listened_at TEXT NOT NULL,UNIQUE(user_id,playback_session_id));
--> statement-breakpoint
CREATE INDEX playback_history ON playback_events(user_id,listened_at);
--> statement-breakpoint
CREATE TABLE follows (follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,followed_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(follower_id,followed_id),CHECK(follower_id<>followed_id));
--> statement-breakpoint
CREATE TABLE rate_limits (key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL);
