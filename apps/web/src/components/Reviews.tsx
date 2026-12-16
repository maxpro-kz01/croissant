import { useEffect, useState } from 'react';
import { ApiError, api } from '../api';
import { clientId, saveAuthor, savedAuthor } from '../feedback';
import { useT } from '../hooks';

interface Comment {
  id: number;
  author: string;
  body: string;
  created_at: string;
}

const fmt = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });

export function Reviews({ itemId, count }: { itemId: number; count: number }) {
  const t = useT();
  const [list, setList] = useState<Comment[] | null>(null);
  const [author, setAuthor] = useState(savedAuthor);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    api
      .get<{ comments: Comment[] }>(`/api/items/${itemId}/comments`)
      .then((r) => alive && setList(r.comments))
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, [itemId]);

  const send = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    setErr('');
    try {
      const c = await api.post<Comment>(`/api/items/${itemId}/comments`, {
        client_id: clientId(),
        author: author.trim(),
        body: body.trim(),
      });
      saveAuthor(author.trim());
      setList((l) => [c, ...(l ?? [])]);
      setBody('');
    } catch (e) {
      setErr(e instanceof ApiError && e.code === 'rate_limit' ? t('rev.limit') : t('rev.error'));
    } finally {
      setBusy(false);
    }
  };

  const total = list ? list.length : count;
  return (
    <section className="rev">
      <h3>
        {t('rev.title')}
        {total > 0 && <small>{total}</small>}
      </h3>
      <input className="textarea rev__name" maxLength={40} placeholder={t('rev.name')} value={author} onChange={(e) => setAuthor(e.target.value)} />
      <textarea className="textarea" rows={2} maxLength={300} placeholder={t('rev.text')} value={body} onChange={(e) => setBody(e.target.value)} />
      {err && <p className="rev__err" role="alert">{err}</p>}
      <button type="button" className="btn btn--sm" disabled={busy || !body.trim()} onClick={send}>
        {t('rev.send')}
      </button>
      {list && list.length === 0 && <p className="hint">{t('rev.empty')}</p>}
      <ul className="rev__list">
        {(list ?? []).map((c) => (
          <li key={c.id}>
            <b>{c.author || t('rev.guest')}</b> <span>{fmt(c.created_at)}</span>
            <p>{c.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
