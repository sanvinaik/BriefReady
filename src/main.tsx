import '@fontsource/young-serif/latin-400.css';
import '@fontsource-variable/literata/wght.css';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import './styles.css';
import { StrictMode, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { SheetPage } from './ui/SheetPage';
import { Tap } from './ui/Tap';

const listen = (f: () => void) => {
  window.addEventListener('hashchange', f);
  return () => window.removeEventListener('hashchange', f);
};

/** A link sent to a client opens their page, which never touches the freelancer's saved work. */
function Page() {
  const hash = useSyncExternalStore(listen, () => location.hash);
  if (hash.startsWith('#brief=')) return <SheetPage key={hash} fragment={hash} />;
  return hash.startsWith('#ask=') ? <Tap key={hash} fragment={hash} /> : <App />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Page /></StrictMode>);
