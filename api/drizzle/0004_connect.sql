CREATE TABLE connect_devices(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,id TEXT NOT NULL,session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,name TEXT NOT NULL,platform TEXT NOT NULL,state TEXT NOT NULL DEFAULT '{}',updated_at INTEGER NOT NULL,PRIMARY KEY(user_id,id));
--> statement-breakpoint
CREATE INDEX connect_devices_active ON connect_devices(user_id,updated_at);
--> statement-breakpoint
CREATE TABLE connect_commands(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL,source_session TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,target_id TEXT NOT NULL,request_id TEXT NOT NULL,command TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,acknowledged_at INTEGER,result TEXT,FOREIGN KEY(user_id,target_id) REFERENCES connect_devices(user_id,id) ON DELETE CASCADE,UNIQUE(user_id,request_id));
--> statement-breakpoint
CREATE INDEX connect_commands_pending ON connect_commands(user_id,target_id,acknowledged_at,expires_at);
