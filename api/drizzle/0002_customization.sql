ALTER TABLE sessions ADD COLUMN location TEXT;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN user_agent TEXT;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN created_at TEXT;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN profile_style TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE TABLE artwork_assets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, image TEXT NOT NULL);
