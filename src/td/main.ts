import './td.css';
import { ThreeKingdomsTdApp } from './TdApp';

function showBootError(err: unknown): void {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const root = document.getElementById('app') ?? document.body;
  if (!root) return;
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;inset:16px;z-index:99999;padding:20px;border-radius:12px;' +
    'background:rgba(20,14,18,0.96);color:#fecaca;border:1px solid #ef4444;' +
    'font-family:system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.6;overflow:auto;';
  box.innerHTML =
    '<strong style="color:#fef08a;font-size:16px;">載入失敗 (Runtime Error)</strong>' +
    '<pre style="white-space:pre-wrap;word-break:break-word;margin-top:10px;color:#fca5a5;">' +
    msg.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] ?? c)) +
    '</pre>';
  root.appendChild(box);
}

window.addEventListener('error', (ev) => {
  if (ev.error || ev.message) showBootError(ev.error ?? ev.message);
});

window.addEventListener('unhandledrejection', (ev) => {
  showBootError(ev.reason);
});

function boot(): void {
  try {
    const appRoot = document.getElementById('app');
    if (!appRoot) {
      throw new Error('找不到 #app 容器');
    }
    new ThreeKingdomsTdApp(appRoot);
  } catch (err) {
    showBootError(err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
