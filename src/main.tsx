import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { start } from './app';
import { App } from './ui/App';
import { CrashGuard } from './ui/CrashGuard';

void start();
createRoot(document.getElementById('root')!).render(
  <CrashGuard>
    <App />
  </CrashGuard>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Fails on a self-signed certificate (`npm run phone`). The app still works, just not offline.
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
