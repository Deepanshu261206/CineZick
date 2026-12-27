import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        // Check for service worker updates periodically without forcing page reloads
        window.setInterval(() => {
          registration.update().catch(() => {});
        }, 60 * 60 * 1000);
      },
      onRegisterError() {
        // Fail silently in unsupported/restricted preview frames
      },
    });
  } else {
    // Clean up any stale dev service worker so builder previews always load fresh modules
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => Promise.all(registrations.map((reg) => reg.unregister())))
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(<App />);
