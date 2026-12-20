import './game.css';
import { GameApp } from './GameApp';

function showFatalError(err: unknown): void {
  const msg = err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ''}` : String(err);
  const root = document.getElementById('app') ?? document.body;
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;inset:16px;z-index:99999;padding:18px;border-radius:12px;' +
    'background:rgba(20,12,16,0.96);color:#fecaca;border:1px solid #ef4444;overflow:auto;font-family:monospace;';
  box.textContent = `啟動失敗:\n${msg}`;
  root.appendChild(box);
}

async function boot(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app mount container');
  const app = new GameApp(root);
  await app.mount();
}

boot().catch(showFatalError);
