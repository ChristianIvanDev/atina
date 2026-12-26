import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/instrument-sans';
import './estilo.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
