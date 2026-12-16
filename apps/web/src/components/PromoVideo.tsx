import { useRef, useState } from 'react';

/** Видео-баннер: играет само без звука по кругу, звук включается кнопкой. */
export function PromoVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    if (!v.muted) void v.play().catch(() => undefined);
  };

  return (
    <div className="promo-video">
      <video
        ref={ref}
        src="/banners/promo.mp4"
        poster="/banners/promo-poster.jpg"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-label="Видео о меню"
      />
      <button type="button" className="promo-video__sound" onClick={toggle} aria-label={muted ? 'Включить звук' : 'Выключить звук'}>
        {muted ? '🔇' : '🔊'}
      </button>
    </div>
  );
}
