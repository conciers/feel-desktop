CREATE TABLE IF NOT EXISTS friendships (
 pair_key TEXT PRIMARY KEY, sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 status TEXT NOT NULL CHECK(status IN ('pending','accepted')), created_at INTEGER NOT NULL,
 CHECK(sender_id<>recipient_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS friendships_recipient ON friendships(recipient_id,status);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS friendships_sender ON friendships(sender_id,status);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS rooms (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, capacity INTEGER NOT NULL CHECK(capacity BETWEEN 2 AND 20),
 is_private INTEGER NOT NULL DEFAULT 1, playback TEXT, playback_at INTEGER, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS room_members (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, joined_at INTEGER NOT NULL, seen_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS room_members_room ON room_members(room_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS room_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, nonce TEXT NOT NULL,
 body TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(user_id,nonce)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS room_messages_room ON room_messages(room_id,id);
