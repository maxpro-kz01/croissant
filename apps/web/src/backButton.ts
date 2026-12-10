import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

/** Сайт открыт как установленное приложение (с иконки на экране телефона). */
export function isInstalledApp(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

const historyIdx = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;

/**
 * Системная кнопка «Назад» в установленном приложении:
 * — с любой страницы (заказ, оформление, админка) возвращает назад, а в итоге в меню, а не закрывает приложение;
 * — в меню первое нажатие показывает подсказку, второе в течение 2 секунд закрывает приложение.
 * В обычном браузере ничего не меняет.
 */
export function useBackButton(): boolean {
  const navigate = useNavigate();
  const { pathname, search, key } = useLocation();
  const navType = useNavigationType();
  const [hint, setHint] = useState(false);
  const started = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const enabled = useRef(isInstalledApp());

  // Приложение открылось сразу на внутренней странице: подкладываем под неё меню.
  useEffect(() => {
    if (!enabled.current || started.current) return;
    started.current = true;
    if (pathname !== '/' && historyIdx() === 0) {
      const target = pathname + search;
      navigate('/', { replace: true });
      navigate(target);
    } else if (pathname === '/' && historyIdx() === 0) {
      navigate('/', { state: { exitGuard: true } });
    }
  }, [navigate, pathname, search]);

  // Дошли «Назад» до самого первого экрана меню: предупреждаем, второй «Назад» закрывает приложение.
  useEffect(() => {
    if (!enabled.current || !started.current) return;
    if (pathname === '/' && historyIdx() === 0 && navType === 'POP') {
      setHint(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setHint(false);
        if (historyIdx() === 0) navigate('/', { state: { exitGuard: true } });
      }, 2000);
    }
  }, [pathname, navType, navigate, key]);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  return hint;
}
