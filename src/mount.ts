export interface MountResult {
  element: HTMLElement;
  dispose(): void;
}

interface HostLike {
  signal?: AbortSignal;
  ui?: {make?: (tag: string, className?: string) => HTMLElement};
  storage: Record<string, unknown>;
  w?: {
    title?: string;
    ownerSub?: string;
    launchContext?: {version: 1; storage: 'mirror'; path: string; owner: string};
  };
}

function makeFallback(tag: string, className = ''): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

/** Synchronous desktop app entry. Engine and asset startup happens after return. */
export function mount(host: HostLike): MountResult {
  const make = typeof host?.ui?.make === 'function' ? host.ui.make : makeFallback;
  const body = make('div', 'window-content owl-companion');
  body.dataset.game = 'owl-companion';
  const status = make('div', 'owl-status');
  status.textContent = 'Loading Owl Companion…';
  body.append(status);

  const controller = new AbortController();
  let disposed = false;
  let view: {dispose(): void} | null = null;
  const abort = () => controller.abort(host.signal?.reason || 'View removed');
  host.signal?.addEventListener('abort', abort, {once: true});
  if (host.signal?.aborted) abort();

  queueMicrotask(() => {
    void import('./view/run.js')
      .then(async ({startView}) => {
        if (disposed || controller.signal.aborted) return;
        const started = await startView(body, controller.signal, host as never);
        if (disposed || controller.signal.aborted) {
          started.dispose();
          return;
        }
        view = started;
        status.remove();
      })
      .catch(error => {
        if (!disposed && !controller.signal.aborted) {
          status.textContent = 'Owl Companion could not start: ' +
            (error instanceof Error ? error.message : 'unknown error');
        }
      });
  });

  return {
    element: body,
    dispose() {
      if (disposed) return;
      disposed = true;
      host.signal?.removeEventListener('abort', abort);
      controller.abort('App closed');
      view?.dispose();
      view = null;
    },
  };
}
