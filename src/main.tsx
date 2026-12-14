import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import DisplayView from './DisplayView';
import RemoteView from './RemoteView';
import './index.css';

const mode = new URLSearchParams(window.location.search).get('mode');
const isDisplayMode = mode === 'display';
const isRemoteMode = mode === 'remote';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((error) => {
        console.error('Gagal mendaftarkan service worker.', error);
      });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isDisplayMode ? (
      <DisplayView />
    ) : isRemoteMode ? (
      <RemoteView />
    ) : (
      <App />
    )}
  </React.StrictMode>,
);
