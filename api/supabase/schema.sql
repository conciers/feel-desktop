create schema if not exists feel_private;
set search_path=feel_private,public;
CREATE TABLE users (id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,username TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,display_name TEXT NOT NULL,avatar_url TEXT,bio TEXT,is_public INTEGER NOT NULL DEFAULT 0,show_activity INTEGER NOT NULL DEFAULT 0,show_history INTEGER NOT NULL DEFAULT 0,show_liked_tracks INTEGER NOT NULL DEFAULT 0,participate_leaderboards INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,access_hash TEXT NOT NULL UNIQUE,refresh_hash TEXT NOT NULL UNIQUE,access_expires BIGINT NOT NULL,refresh_expires BIGINT NOT NULL);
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
CREATE TABLE rate_limits (key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires BIGINT NOT NULL);

CREATE TABLE oauth_states (state_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,verifier TEXT NOT NULL,expires BIGINT NOT NULL);
--> statement-breakpoint
CREATE TABLE account_connections (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,provider TEXT NOT NULL,external_id TEXT NOT NULL,profile TEXT NOT NULL,linked_at TEXT NOT NULL,PRIMARY KEY(user_id,provider),UNIQUE(provider,external_id));

ALTER TABLE sessions ADD COLUMN location TEXT;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN user_agent TEXT;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN created_at TEXT;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN profile_style TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE TABLE artwork_assets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, image TEXT NOT NULL);

create table config (key text primary key,value text not null);
alter table users enable row level security;
revoke all on users from anon, authenticated;
alter table sessions enable row level security;
revoke all on sessions from anon, authenticated;
alter table library enable row level security;
revoke all on library from anon, authenticated;
alter table playlists enable row level security;
revoke all on playlists from anon, authenticated;
alter table playlist_items enable row level security;
revoke all on playlist_items from anon, authenticated;
alter table playback_events enable row level security;
revoke all on playback_events from anon, authenticated;
alter table follows enable row level security;
revoke all on follows from anon, authenticated;
alter table rate_limits enable row level security;
revoke all on rate_limits from anon, authenticated;
alter table oauth_states enable row level security;
revoke all on oauth_states from anon, authenticated;
alter table account_connections enable row level security;
revoke all on account_connections from anon, authenticated;
alter table artwork_assets enable row level security;
revoke all on artwork_assets from anon, authenticated;
alter table config enable row level security;
revoke all on config from anon, authenticated;
revoke all on schema feel_private from public, anon, authenticated;
