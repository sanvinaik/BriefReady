import '@fontsource-variable/literata/wght.css';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
