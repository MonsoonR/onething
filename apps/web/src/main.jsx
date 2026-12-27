import * as React from 'react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import 'lxgw-wenkai-screen-webfont/lxgwwenkaigbscreen.css';
import './app.css';
import { applyFont, readFont } from './features/settings/fonts';
import { PwaUpdatePrompt } from './pwa/PwaUpdatePrompt';
import { keepScreenAwake } from './features/display/awake';

globalThis.React = React;
const nativeApp = import.meta.env.MODE === 'mobile';
if (nativeApp) {
  const updateScroll = () => document.documentElement.toggleAttribute('data-scrolled', window.scrollY > 0);
  window.addEventListener('scroll', updateScroll, { passive: true });
  updateScroll();
  /** The system's Back: closes what is open, or returns to the timer. False means there is nothing to go back from. */
  window.oneThingBack = () => {
    const dialog = document.querySelector('[role="dialog"]');
    if (dialog ? dialog.querySelector('[aria-label="关闭"]') : document.querySelector('.panel')) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      return true;
    }
    if (dialog || ['', '#/', '#/now'].includes(window.location.hash)) return false;
    window.location.hash = '#/now';
    return true;
  };
}
const mobileTouch = navigator.maxTouchPoints > 0 &&
  (/Android|HarmonyOS|Mobile|iPad|Macintosh/i.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches);
if (nativeApp || mobileTouch) {
  document.documentElement.setAttribute('data-touch', '');
  if (!nativeApp) {
    const stop = keepScreenAwake();
    import.meta.hot?.dispose(stop);
  }
}
// The app opens in the fallback font when the chosen one cannot load.
void applyFont(readFont()).catch(() => undefined);
const { default: App } = await import('./App.jsx');

const root = document.getElementById('root');
// React listens for every event there is. While anything listens for repeats of an animation, the browser
// recalculates all styles each time a raindrop or a spark starts again. Nothing here needs that event.
const listen = root.addEventListener.bind(root);
root.addEventListener = (type, ...rest) => {
  if (!/animationiteration$/i.test(type)) listen(type, ...rest);
};
createRoot(root).render(<StrictMode><App />{!nativeApp && <PwaUpdatePrompt />}</StrictMode>);
