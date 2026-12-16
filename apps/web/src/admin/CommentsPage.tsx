import { api } from '../api';
import { errMsg, useLoad } from './useStream';

interface Row {
  id: number;
  item_name: string;
  author: string;
  body: string;
  created_at: string;
}

export function CommentsPage() {
  const { data, error, reload } = useLoad<{ comments: Row[] }>('/api/admin/comments');
  const remove = async (id: number) => {
    if (!window.confirm('Удалить отзыв?')) return;
    try {
      await api.del(`/api/admin/comments/${id}`);
      await reload();
    } catch (e) {
      window.alert(errMsg(e));
    }
  };
  return (
    <div className="panel">
      <h2>Отзывы гостей</h2>
      {error && <p className="err">{error}</p>}
      {data && data.comments.length === 0 && <p>Пока нет отзывов.</p>}
      {data?.comments.map((c) => (
        <div className="panel" key={c.id} style={{ marginBottom: 8 }}>
          <b>{c.item_name}</b> · {c.author || 'Гость'} · {new Date(c.created_at).toLocaleString('ru-RU')}
          <p style={{ margin: '4px 0 8px', whiteSpace: 'pre-wrap' }}>{c.body}</p>
          <button className="btn btn--sm" onClick={() => remove(c.id)}>
            Удалить
          </button>
        </div>
      ))}
    </div>
  );
}
