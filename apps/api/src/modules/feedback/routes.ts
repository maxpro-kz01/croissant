import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../db/pool.js';
import { requireAuth } from '../../middleware/auth.js';
import { HttpError, parse } from '../../utils/http.js';

const clientId = z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/);
const likeSchema = z.object({ client_id: clientId, liked: z.boolean() });
const commentSchema = z.object({
  client_id: clientId,
  author: z.string().trim().max(40).default(''),
  body: z.string().trim().min(1).max(300),
});

const MAX_COMMENTS_PER_HOUR = 5;

async function ensureItem(db: Db, id: number) {
  if (!Number.isInteger(id)) throw new HttpError(400, 'Bad id');
  const r = await db.query('SELECT 1 FROM menu_items WHERE id = $1', [id]);
  if (!r.rowCount) throw new HttpError(404, 'Not found');
}

/** Публичные лайки и комментарии гостей. Гость определяется анонимным id устройства. */
export function publicFeedbackRouter(db: Db) {
  const r = Router();

  r.post('/items/:id/like', async (req, res) => {
    const id = Number(req.params.id);
    const body = parse(likeSchema, req.body);
    await ensureItem(db, id);
    if (body.liked) {
      await db.query('INSERT INTO item_likes(item_id, client_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, body.client_id]);
    } else {
      await db.query('DELETE FROM item_likes WHERE item_id = $1 AND client_id = $2', [id, body.client_id]);
    }
    const c = await db.query('SELECT count(*)::int AS n FROM item_likes WHERE item_id = $1', [id]);
    res.json({ likes: c.rows[0].n, liked: body.liked });
  });

  r.get('/likes/mine', async (req, res) => {
    const cid = parse(clientId, String(req.query.client_id ?? ''));
    const rows = (await db.query('SELECT item_id FROM item_likes WHERE client_id = $1', [cid])).rows;
    res.json({ item_ids: rows.map((x) => x.item_id) });
  });

  r.get('/items/:id/comments', async (req, res) => {
    const id = Number(req.params.id);
    await ensureItem(db, id);
    const rows = (
      await db.query(
        'SELECT id, author, body, created_at FROM item_comments WHERE item_id = $1 ORDER BY id DESC LIMIT 50',
        [id],
      )
    ).rows;
    res.json({ comments: rows });
  });

  r.post('/items/:id/comments', async (req, res) => {
    const id = Number(req.params.id);
    const body = parse(commentSchema, req.body);
    await ensureItem(db, id);
    const recent = await db.query(
      `SELECT count(*)::int AS n FROM item_comments WHERE client_id = $1 AND created_at > now() - interval '1 hour'`,
      [body.client_id],
    );
    if (recent.rows[0].n >= MAX_COMMENTS_PER_HOUR) throw new HttpError(429, 'Too many comments', 'rate_limit');
    const ins = await db.query(
      'INSERT INTO item_comments(item_id, client_id, author, body) VALUES ($1,$2,$3,$4) RETURNING id, author, body, created_at',
      [id, body.client_id, body.author, body.body],
    );
    res.status(201).json(ins.rows[0]);
  });

  return r;
}

export function adminFeedbackRouter(db: Db) {
  const r = Router();
  r.use('/comments', requireAuth(['admin']));

  r.get('/comments', async (_req, res) => {
    const rows = (
      await db.query(
        `SELECT c.id, c.item_id, i.name_ru AS item_name, c.author, c.body, c.created_at
           FROM item_comments c JOIN menu_items i ON i.id = c.item_id
          ORDER BY c.id DESC LIMIT 200`,
      )
    ).rows;
    res.json({ comments: rows });
  });

  r.delete('/comments/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, 'Bad id');
    await db.query('DELETE FROM item_comments WHERE id = $1', [id]);
    res.status(204).end();
  });
  return r;
}
