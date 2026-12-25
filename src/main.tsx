import './index.css';
import { createRoot } from 'react-dom/client';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import App from './App.tsx';

declare global {
  interface Window {
    __EVO_APP_MOUNTED__?: boolean;
  }
}

window.__EVO_APP_MOUNTED__ = true;

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
