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

const CHUNK_ERR = /dynamically imported module|Importing a module script failed|Loading chunk/i;

export class ErrorBoundary extends Component<{ children: ReactNode; inline?: boolean }, { failed: boolean; chunk: boolean; msg: string }> {
  state = { failed: false, chunk: false, msg: '' };

  static getDerivedStateFromError(error: unknown) {
    const msg = String((error as Error)?.message ?? error);
    return { failed: true, chunk: CHUNK_ERR.test(msg), msg };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    if (CHUNK_ERR.test(String((error as Error)?.message ?? error))) reloadOnce();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.inline && !this.state.chunk)
      return (
        <section className="panel">
          <h2>На этой странице произошла ошибка</h2>
          <p className="hint">Другие разделы работают. Обновите страницу; если повторится — пришлите разработчику текст ниже.</p>
          <p className="hint" style={{ fontFamily: 'monospace' }}>{this.state.msg}</p>
          <button className="btn btn--berry" onClick={() => window.location.reload()}>
            Обновить
          </button>
        </section>
      );
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#fff', textAlign: 'center' }}>
        <div>
          <p style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>{this.state.chunk ? 'Сайт обновился. Обновите страницу.' : 'Что-то пошло не так. Обновите страницу.'}</p>
          <button className="btn btn--berry" onClick={() => window.location.reload()}>
            Обновить
          </button>
        </div>
      </div>
    );
  }
}
