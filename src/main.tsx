import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import * as db from './db/database';
import './index.css';

/**
 * Takes the static splash in index.html off screen once React has painted.
 * Fades rather than cuts, and removes the node so it can never swallow a tap.
 */
function dismissBootSplash() {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.add('boot-done');
  window.setTimeout(() => boot.remove(), 250);
}

/**
 * IndexedDB is a cache, not the source of truth, so the app must not wait on it
 * forever. `init()` rejecting was already handled; `init()` never settling was
 * not, and that left React unmounted behind a blank page — Safari in private
 * mode and a device under storage pressure can both do exactly that.
 */
function openLocalCache(): Promise<void> {
  return Promise.race([
    db.init().then(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, 3000)),
  ]).catch((error) => {
    console.error('Không khởi tạo được IndexedDB', error);
  });
}

void openLocalCache().finally(() => {
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </React.StrictMode>
  );
  // One frame after the first render, so the splash leaves against real UI
  // rather than against an empty root.
  requestAnimationFrame(() => requestAnimationFrame(dismissBootSplash));
});
