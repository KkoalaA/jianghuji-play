export interface ServiceWorkerCallbacks {
  onOfflineReady: () => void;
  onUpdateAvailable: () => void;
}

export interface ServiceWorkerController {
  hasPendingUpdate(): boolean;
  applyUpdate(): void;
}

export function registerServiceWorker(
  callbacks: ServiceWorkerCallbacks,
): ServiceWorkerController {
  let waitingWorker: ServiceWorker | null = null;
  let refreshing = false;

  const isSupported =
    import.meta.env.PROD &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator;

  if (!isSupported) {
    return {
      hasPendingUpdate: () => false,
      applyUpdate: () => {},
    };
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          waitingWorker = registration.waiting;
          callbacks.onUpdateAvailable();
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state !== 'installed') return;
            if (navigator.serviceWorker.controller) {
              waitingWorker = registration.waiting ?? installing;
              callbacks.onUpdateAvailable();
            } else {
              callbacks.onOfflineReady();
            }
          });
        });
      })
      .catch(() => {
        // Non-fatal: app remains playable online without SW.
      });
  });

  return {
    hasPendingUpdate: () => waitingWorker !== null,
    applyUpdate: () => {
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }
    },
  };
}
