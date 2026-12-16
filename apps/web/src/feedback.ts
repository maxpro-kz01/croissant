import { create } from 'zustand';
import { api } from './api';

const ID_KEY = 'croissant_client';
const LIKED_KEY = 'croissant_liked';
const NAME_KEY = 'croissant_author';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* приватный режим: работаем без сохранения */
  }
}

let memoryId = '';
/** Анонимный id устройства: один лайк на блюдо с устройства. Личных данных не содержит. */
export function clientId(): string {
  const saved = read(ID_KEY);
  if (saved) return saved;
  if (!memoryId) memoryId = 'c' + crypto.randomUUID().replace(/-/g, '');
  write(ID_KEY, memoryId);
  return memoryId;
}

export const savedAuthor = () => read(NAME_KEY) ?? '';
export const saveAuthor = (name: string) => write(NAME_KEY, name);

const FRESH_MS = 65_000;

interface FeedbackState {
  liked: Record<number, true>;
  /** Счётчик из ответа сервера: действует, пока меню не перезагрузилось (раз в минуту). */
  counts: Record<number, { n: number; at: number }>;
  sync: () => void;
  toggle: (id: number, base: number) => void;
}

const loadLiked = (): Record<number, true> => {
  try {
    return JSON.parse(read(LIKED_KEY) ?? '{}');
  } catch {
    return {};
  }
};

export const useFeedback = create<FeedbackState>((set, get) => ({
  liked: loadLiked(),
  counts: {},
  sync: () => {
    api
      .get<{ item_ids: number[] }>(`/api/likes/mine?client_id=${clientId()}`)
      .then((r) => {
        const liked = Object.fromEntries(r.item_ids.map((id) => [id, true as const]));
        write(LIKED_KEY, JSON.stringify(liked));
        set({ liked });
      })
      .catch(() => undefined);
  },
  toggle: (id, base) => {
    const was = !!get().liked[id];
    const shown = displayCount(get(), id, base);
    const liked = { ...get().liked };
    if (was) delete liked[id];
    else liked[id] = true;
    write(LIKED_KEY, JSON.stringify(liked));
    set({ liked, counts: { ...get().counts, [id]: { n: Math.max(0, shown + (was ? -1 : 1)), at: Date.now() } } });
    api
      .post<{ likes: number }>(`/api/items/${id}/like`, { client_id: clientId(), liked: !was })
      .then((r) => set({ counts: { ...get().counts, [id]: { n: r.likes, at: Date.now() } } }))
      .catch(() => {
        // Не дошло до сервера: возвращаем как было.
        const back = { ...get().liked };
        if (was) back[id] = true;
        else delete back[id];
        write(LIKED_KEY, JSON.stringify(back));
        set({ liked: back, counts: { ...get().counts, [id]: { n: shown, at: Date.now() } } });
      });
  },
}));

function displayCount(s: FeedbackState, id: number, base: number) {
  const c = s.counts[id];
  return c && Date.now() - c.at < FRESH_MS ? c.n : base;
}

export function useLike(id: number, base: number) {
  const liked = useFeedback((s) => !!s.liked[id]);
  const count = useFeedback((s) => displayCount(s, id, base));
  return { liked, count, toggle: () => useFeedback.getState().toggle(id, base) };
}
