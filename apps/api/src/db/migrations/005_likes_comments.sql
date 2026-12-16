-- Лайки блюд (по одному на устройство) и комментарии гостей.
CREATE TABLE IF NOT EXISTS item_likes (
  item_id INT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, client_id)
);

CREATE TABLE IF NOT EXISTS item_comments (
  id SERIAL PRIMARY KEY,
  item_id INT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS item_comments_item_idx ON item_comments(item_id, id DESC);
CREATE INDEX IF NOT EXISTS item_comments_client_idx ON item_comments(client_id, created_at);
