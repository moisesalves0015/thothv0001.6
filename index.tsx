
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Recuperação automática quando um novo deploy invalida chunks lazy antigos
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const key = 'thoth_chunk_reload_at';
  const lastReload = Number(sessionStorage.getItem(key) || '0');
  if (Date.now() - lastReload > 10_000) {
    sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
  }
});

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error("Root element not found");

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
