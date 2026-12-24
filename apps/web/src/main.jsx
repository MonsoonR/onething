import * as React from 'react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import 'lxgw-wenkai-screen-webfont/lxgwwenkaigbscreen.css';
import './app.css';
import { applyFont, readFont } from './features/settings/fonts';
import { PwaUpdatePrompt } from './pwa/PwaUpdatePrompt';

globalThis.React = React;
// The app opens in the fallback font when the chosen one cannot load.
void applyFont(readFont()).catch(() => undefined);
const { default: App } = await import('./App.jsx');

createRoot(document.getElementById('root')).render(<StrictMode><App /><PwaUpdatePrompt /></StrictMode>);
