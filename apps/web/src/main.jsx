import * as React from 'react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import 'lxgw-wenkai-screen-webfont/lxgwwenkaigbscreen.css';
import './app.css';
import { PwaUpdatePrompt } from './pwa/PwaUpdatePrompt';

globalThis.React = React;
const { default: App } = await import('./App.jsx');

createRoot(document.getElementById('root')).render(<StrictMode><App /><PwaUpdatePrompt /></StrictMode>);
