import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { I18nProvider } from './lib/i18n';

window.addEventListener('error', (event) => {
  console.error('[classpulse] runtime_error', event.error?.name ?? 'Error', event.message);
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const label = reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason);
  console.error('[classpulse] unhandled_rejection', label);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
