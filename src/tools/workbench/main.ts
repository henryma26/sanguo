import './workbench.css';
import { WorkbenchApp } from './WorkbenchApp';

async function boot(): Promise<void> {
  const root = document.getElementById('workbench-root');
  if (!root) throw new Error('Missing #workbench-root');
  const wb = new WorkbenchApp(root);
  await wb.mount();
}

boot().catch((err) => {
  console.error(err);
  const root = document.getElementById('workbench-root') ?? document.body;
  root.innerHTML = `<pre style="color:#fca5a5;padding:20px;">Workbench Boot Error:\n${String(err)}</pre>`;
});
