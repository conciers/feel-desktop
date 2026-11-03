CREATE TABLE direct_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 pair_key TEXT NOT NULL REFERENCES friendships(pair_key) ON DELETE CASCADE,
 sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 nonce TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', playlist_id TEXT,
 created_at INTEGER NOT NULL, UNIQUE(sender_id,nonce)
);
--> statement-breakpoint
CREATE INDEX direct_messages_pair ON direct_messages(pair_key,id);
--> statement-breakpoint
CREATE TRIGGER direct_messages_keep_35 AFTER INSERT ON direct_messages
BEGIN
 DELETE FROM direct_messages WHERE pair_key=NEW.pair_key AND id NOT IN
 (SELECT id FROM direct_messages WHERE pair_key=NEW.pair_key ORDER BY id DESC LIMIT 35);
END;
