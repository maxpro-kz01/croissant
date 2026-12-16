import type { MouseEvent } from 'react';
import { useT } from '../hooks';
import { useLike } from '../feedback';

export function LikeButton({ itemId, base, className = '' }: { itemId: number; base: number; className?: string }) {
  const t = useT();
  const { liked, count, toggle } = useLike(itemId, base);
  const onClick = (e: MouseEvent) => {
    e.stopPropagation();
    toggle();
  };
  return (
    <button
      type="button"
      className={`like ${liked ? 'like--on' : ''} ${className}`}
      aria-pressed={liked}
      aria-label={liked ? t('like.remove') : t('like.add')}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.8 5 6.2 5c2 0 3.4 1.1 4.2 2.4.3.4.9.4 1.2 0C12.4 6.1 13.8 5 15.8 5c3.4 0 5.3 3.4 3.8 6.8C19.5 16.4 12 21 12 21z" />
      </svg>
      {count > 0 && <span>{count}</span>}
    </button>
  );
}
