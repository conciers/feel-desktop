CREATE TABLE oauth_states (state_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,verifier TEXT NOT NULL,expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE account_connections (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,provider TEXT NOT NULL,external_id TEXT NOT NULL,profile TEXT NOT NULL,linked_at TEXT NOT NULL,PRIMARY KEY(user_id,provider),UNIQUE(provider,external_id));
