import { Component, type ReactNode } from 'react';

const RELOAD_KEY = 'croissant_reloaded_at';

/**
 * После выкладки новой версии сайта открытая старая вкладка просит у сервера файлы старой версии
 * (например, админку), их уже нет, и раньше страница оставалась белой. Тогда перезагружаем её один раз,
 * а при любой другой ошибке показываем кнопку «Обновить» вместо белого экрана.
 */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 15_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* sessionStorage недоступен — всё равно перезагружаем */
  }
  window.location.reload();
  return true;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    const msg = String((error as Error)?.message ?? error);
    if (/dynamically imported module|Importing a module script failed|Failed to fetch|Loading chunk/i.test(msg)) reloadOnce();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#fff', textAlign: 'center' }}>
        <div>
          <p style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>Сайт обновился. Обновите страницу.</p>
          <button className="btn btn--berry" onClick={() => window.location.reload()}>
            Обновить
          </button>
        </div>
      </div>
    );
  }
}
