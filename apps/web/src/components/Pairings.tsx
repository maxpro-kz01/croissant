import { useState } from 'react';
import { useT } from '../hooks';
import { money, pick } from '../i18n';
import { defaultLine } from '../quickAdd';
import { useApp } from '../store';
import type { MenuItem } from '../types';

export function Pairings({ drinks, onOpen, title }: { drinks: MenuItem[]; onOpen: (d: MenuItem) => void; title?: string }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const addLine = useApp((s) => s.addLine);
  const [done, setDone] = useState<Record<number, true>>({});
  if (!drinks.length) return null;

  const add = (d: MenuItem) => {
    const line = defaultLine(d);
    if (!line) return onOpen(d);
    addLine(line);
    setDone((x) => ({ ...x, [d.id]: true }));
  };

  return (
    <section className="pair">
      <h3>{title ?? t('pair.title')}</h3>
      <div className="pair__row">
        {drinks.map((d) => (
          <div className="pair__card" key={d.id}>
            <div className="pair__pic">{d.image_url && <img src={d.image_url} alt="" loading="lazy" />}</div>
            <div className="pair__name">{pick(lang, d, 'name')}</div>
            <div className="pair__foot">
              <span className="price">{money(d.price)}</span>
              <button type="button" className={`item__plus ${done[d.id] ? 'item__plus--ok' : ''}`} aria-label={t('item.add')} onClick={() => add(d)}>
                {done[d.id] ? '✓' : '+'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
