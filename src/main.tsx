import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import './lib/install';
import { initTelemetry } from './lib/telemetry';

initTelemetry();

// Ask the browser not to evict our IndexedDB data under storage pressure.
navigator.storage?.persist?.().catch(() => {});

// If a fresh deploy updates hashed lazy chunks while a tab has an older index.html cached, reload cleanly once.
window.addEventListener('vite:preloadError', () => {
  const key = 'korsen:preload_reload_at';
  const last = Number(sessionStorage.getItem(key) || '0');
  if (Date.now() - last > 15_000) {
    sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
