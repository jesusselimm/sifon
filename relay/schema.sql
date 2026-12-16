CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, time INTEGER NOT NULL, topic TEXT NOT NULL, json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS messages_topic_time ON messages (topic, time);
CREATE INDEX IF NOT EXISTS messages_time ON messages (time);
CREATE TABLE IF NOT EXISTS subs (endpoint TEXT NOT NULL, topic TEXT NOT NULL, auth TEXT NOT NULL, p256dh TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (endpoint, topic));
CREATE INDEX IF NOT EXISTS subs_topic ON subs (topic);
