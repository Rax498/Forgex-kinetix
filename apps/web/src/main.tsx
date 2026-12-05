import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/700.css';
import '@fontsource-variable/inter';
import { App } from './App';
import './style.css';

createRoot(document.getElementById('root')!).render(<App />);
