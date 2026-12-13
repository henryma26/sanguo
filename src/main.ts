import './styles.css';
import { ThreeKingdomsApp } from './ui/App';

function boot(): void {
  const root = document.getElementById('app');
  if (!root) return;
  try {
    new ThreeKingdomsApp(root);
  } catch (err) {
    root.innerHTML = `<div style="padding:20px;color:#fecaca;font-family:monospace;white-space:pre-wrap;">載入失敗：${String(err)}</div>`;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
