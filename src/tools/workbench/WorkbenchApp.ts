import { Application, Container, Graphics } from 'pixi.js';
import { ResourceManager } from '../../core/ResourceManager';
import { loadGameDataBundle, type GameDataBundle } from '../../data/registry';
import { createCharacterRenderer } from '../../render/cutout/createCharacterRenderer';
import type { ICharacterRenderer } from '../../render/interfaces/ICharacterRenderer';
import type { AnimationState, CharacterDef, PartOverride } from '../../schemas';

/**
 * Internal Commercial Character Factory Workbench:
 * - Preview any character JSON across CutoutRigRenderer / SpriteSheetRenderer / SpineRenderer slot
 * - Slow-motion playback (0.1x .. 1.5x) & frame scrubber with real-time Hit Frame highlight
 * - Live Pivot / Offset / Scale / Tint editor with one-click Character JSON export
 * - Live ResourceManager lazy-loading & reference count monitor
 */
export class WorkbenchApp {
  private readonly root: HTMLElement;
  private readonly data: GameDataBundle;
  private readonly resources = new ResourceManager();
  private readonly app = new Application();

  private readonly stageRoot = new Container();
  private readonly gridGfx = new Graphics();
  private readonly heroMount = new Container();

  private activeRenderer: ICharacterRenderer | null = null;
  private activeCharId = 'guan_yu';
  private activeBackend: 'cutout' | 'spritesheet' | 'spine' = 'cutout';
  private activeState: AnimationState = 'attack';
  private activeSlot = 'head';
  private facing: 1 | -1 = 1;
  private level: 1 | 2 | 3 = 1;
  private zoom = 2.1;
  private speed = 0.4;
  private playing = true;
  private normalizedTime = 0;
  private hitFlash = 0;
  private showDebugBones = true;

  // Working copy of character JSON parts for live export
  private editedParts = new Map<string, Record<string, PartOverride>>();

  private hitBadgeEl!: HTMLElement;
  private scrubEl!: HTMLInputElement;
  private scrubValEl!: HTMLElement;
  private jsonOutEl!: HTMLTextAreaElement;
  private refLogEl!: HTMLElement;
  private lastMs = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.data = loadGameDataBundle();
    for (const [id, def] of this.data.characters) {
      this.editedParts.set(id, structuredClone(def.visual.parts));
    }
  }

  public async mount(): Promise<void> {
    this.renderShell();

    const pixiHost = this.root.querySelector<HTMLElement>('#wb-pixi')!;
    await this.app.init({
      resizeTo: pixiHost,
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    pixiHost.appendChild(this.app.canvas);

    this.stageRoot.addChild(this.gridGfx, this.heroMount);
    this.app.stage.addChild(this.stageRoot);

    this.bindControls();
    await this.reloadCharacter();
    this.startLoop();
  }

  private renderShell(): void {
    const charOptions = Array.from(this.data.characters.values())
      .map((c) => `<option value="${c.id}">${c.name}・${c.title} (${c.archetypeId})</option>`)
      .join('');

    this.root.innerHTML = `
      <div class="wb-layout">
        <div class="wb-stage-wrap">
          <div id="wb-pixi"></div>
          <div class="wb-topbar">
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="wb-badge">🛠 三國塔防角色工廠 Workbench</span>
              <span class="wb-badge" id="wb-hit-badge">Hit Frame: --</span>
            </div>
            <a class="wb-link" href="./index.html">← 返回遊戲實戰</a>
          </div>
        </div>

        <aside class="wb-sidebar">
          <div class="wb-card">
            <h3>1. 角色與渲染器 (ICharacterRenderer)</h3>
            <div class="wb-row">
              <select class="wb-select" id="wb-char">${charOptions}</select>
            </div>
            <div class="wb-row">
              <button class="wb-btn active" data-backend="cutout">CutoutRig</button>
              <button class="wb-btn" data-backend="spritesheet">SpriteSheet</button>
              <button class="wb-btn" data-backend="spine">Spine插槽</button>
            </div>
            <div class="wb-row">
              <button class="wb-btn active" data-lvl="1">Lv.1</button>
              <button class="wb-btn" data-lvl="2">Lv.2</button>
              <button class="wb-btn" data-lvl="3">Lv.3</button>
              <button class="wb-btn" id="wb-flip">⇄ 翻轉朝向</button>
              <button class="wb-btn" id="wb-hitflash">⚡ 受擊閃白</button>
            </div>
          </div>

          <div class="wb-card">
            <h3>2. 狀態機與慢動作 Hit Frame 檢視</h3>
            <div class="wb-row">
              ${(['idle', 'attack', 'ultimate', 'hit', 'death'] as AnimationState[])
                .map((st) => `<button class="wb-btn ${st === 'attack' ? 'active' : ''}" data-anim="${st}">${st}</button>`)
                .join('')}
            </div>
            <div class="wb-row">
              <button class="wb-btn active" id="wb-play">⏸ 暫停</button>
              <label style="font-size:12px;display:flex;align-items:center;gap:4px;">
                <input type="checkbox" id="wb-debug" checked /> 顯示 (0,0) 原點與關節
              </label>
            </div>
            <div class="wb-slider-row">
              <span>播放速度</span>
              <input type="range" id="wb-speed" min="0.1" max="1.5" step="0.05" value="0.4" />
              <strong id="wb-speed-val">0.40×</strong>
            </div>
            <div class="wb-slider-row">
              <span>時間軸 t</span>
              <input type="range" id="wb-scrub" min="0" max="1" step="0.01" value="0" />
              <strong id="wb-scrub-val">0.00</strong>
            </div>
            <div class="wb-slider-row">
              <span>檢視縮放</span>
              <input type="range" id="wb-zoom" min="1" max="3.5" step="0.1" value="2.1" />
              <strong id="wb-zoom-val">2.1×</strong>
            </div>
          </div>

          <div class="wb-card">
            <h3>3. 即時微調部件 Pivot / Offset / Tint</h3>
            <div class="wb-row">
              <select class="wb-select" id="wb-slot">
                <option value="head">head (頭部)</option>
                <option value="torso">torso (軀幹)</option>
                <option value="legs">legs (雙腿)</option>
                <option value="cape">cape (披風/箭壺)</option>
                <option value="back_arm">back_arm (後臂)</option>
                <option value="front_arm">front_arm (前臂)</option>
                <option value="weapon">weapon (武器)</option>
              </select>
            </div>
            <div class="wb-slider-row"><span>offsetX</span><input type="range" id="wb-ox" min="-40" max="40" step="1" value="0" /><strong id="wb-ox-val">0</strong></div>
            <div class="wb-slider-row"><span>offsetY</span><input type="range" id="wb-oy" min="-40" max="40" step="1" value="0" /><strong id="wb-oy-val">0</strong></div>
            <div class="wb-slider-row"><span>pivotX</span><input type="range" id="wb-px" min="0" max="1" step="0.02" value="0.5" /><strong id="wb-px-val">0.50</strong></div>
            <div class="wb-slider-row"><span>pivotY</span><input type="range" id="wb-py" min="0" max="1" step="0.02" value="0.5" /><strong id="wb-py-val">0.50</strong></div>
            <div class="wb-slider-row"><span>scale</span><input type="range" id="wb-sc" min="0.5" max="1.6" step="0.05" value="1" /><strong id="wb-sc-val">1.00</strong></div>
            <div class="wb-row">
              <label style="font-size:12px;">Tint 染色：<input type="color" id="wb-tint" value="#ffffff" /></label>
              <button class="wb-btn" id="wb-copy-json">📋 複製角色 JSON</button>
            </div>
            <textarea class="wb-json-out" id="wb-json-out" readonly></textarea>
          </div>

          <div class="wb-card">
            <h3>4. ResourceManager 參考計數監控</h3>
            <div class="wb-ref-log" id="wb-ref-log">Loading...</div>
          </div>
        </aside>
      </div>
    `;

    this.hitBadgeEl = this.root.querySelector('#wb-hit-badge')!;
    this.scrubEl = this.root.querySelector('#wb-scrub')!;
    this.scrubValEl = this.root.querySelector('#wb-scrub-val')!;
    this.jsonOutEl = this.root.querySelector('#wb-json-out')!;
    this.refLogEl = this.root.querySelector('#wb-ref-log')!;
  }

  private bindControls(): void {
    const charSel = this.root.querySelector<HTMLSelectElement>('#wb-char')!;
    charSel.addEventListener('change', () => {
      this.activeCharId = charSel.value;
      this.reloadCharacter().catch(console.error);
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-backend]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeBackend = btn.dataset.backend as 'cutout' | 'spritesheet' | 'spine';
        this.root.querySelectorAll('[data-backend]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.reloadCharacter().catch(console.error);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-lvl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.level = Number(btn.dataset.lvl) as 1 | 2 | 3;
        this.root.querySelectorAll('[data-lvl]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-anim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeState = btn.dataset.anim as AnimationState;
        this.normalizedTime = 0;
        this.root.querySelectorAll('[data-anim]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    this.root.querySelector('#wb-flip')?.addEventListener('click', () => {
      this.facing = this.facing === 1 ? -1 : 1;
    });
    this.root.querySelector('#wb-hitflash')?.addEventListener('click', () => {
      this.hitFlash = 0.25;
    });

    const playBtn = this.root.querySelector<HTMLButtonElement>('#wb-play')!;
    playBtn.addEventListener('click', () => {
      this.playing = !this.playing;
      playBtn.textContent = this.playing ? '⏸ 暫停' : '▶ 播放';
      playBtn.classList.toggle('active', this.playing);
    });

    const dbgChk = this.root.querySelector<HTMLInputElement>('#wb-debug')!;
    dbgChk.addEventListener('change', () => {
      this.showDebugBones = dbgChk.checked;
    });

    const speedEl = this.root.querySelector<HTMLInputElement>('#wb-speed')!;
    const speedVal = this.root.querySelector<HTMLElement>('#wb-speed-val')!;
    speedEl.addEventListener('input', () => {
      this.speed = Number(speedEl.value);
      speedVal.textContent = `${this.speed.toFixed(2)}×`;
    });

    this.scrubEl.addEventListener('input', () => {
      this.playing = false;
      playBtn.textContent = '▶ 播放';
      playBtn.classList.remove('active');
      this.normalizedTime = Number(this.scrubEl.value);
      this.scrubValEl.textContent = this.normalizedTime.toFixed(2);
    });

    const zoomEl = this.root.querySelector<HTMLInputElement>('#wb-zoom')!;
    const zoomVal = this.root.querySelector<HTMLElement>('#wb-zoom-val')!;
    zoomEl.addEventListener('input', () => {
      this.zoom = Number(zoomEl.value);
      zoomVal.textContent = `${this.zoom.toFixed(1)}×`;
    });

    const slotSel = this.root.querySelector<HTMLSelectElement>('#wb-slot')!;
    slotSel.addEventListener('change', () => {
      this.activeSlot = slotSel.value;
      this.syncPartSlidersFromState();
    });

    const ox = this.root.querySelector<HTMLInputElement>('#wb-ox')!;
    const oy = this.root.querySelector<HTMLInputElement>('#wb-oy')!;
    const px = this.root.querySelector<HTMLInputElement>('#wb-px')!;
    const py = this.root.querySelector<HTMLInputElement>('#wb-py')!;
    const sc = this.root.querySelector<HTMLInputElement>('#wb-sc')!;
    const tint = this.root.querySelector<HTMLInputElement>('#wb-tint')!;

    const applyPartPatch = () => {
      const patch: PartOverride = {
        frame: this.activeSlot,
        offsetX: Number(ox.value),
        offsetY: Number(oy.value),
        pivotX: Number(px.value),
        pivotY: Number(py.value),
        scaleX: Number(sc.value),
        scaleY: Number(sc.value),
        tint: tint.value,
      };
      this.root.querySelector('#wb-ox-val')!.textContent = String(patch.offsetX);
      this.root.querySelector('#wb-oy-val')!.textContent = String(patch.offsetY);
      this.root.querySelector('#wb-px-val')!.textContent = (patch.pivotX ?? 0.5).toFixed(2);
      this.root.querySelector('#wb-py-val')!.textContent = (patch.pivotY ?? 0.5).toFixed(2);
      this.root.querySelector('#wb-sc-val')!.textContent = patch.scaleX.toFixed(2);

      const map = this.editedParts.get(this.activeCharId) ?? {};
      map[this.activeSlot] = patch;
      this.editedParts.set(this.activeCharId, map);
      this.activeRenderer?.applyPartOverride?.(this.activeSlot, patch);
      this.refreshJsonExport();
    };

    [ox, oy, px, py, sc, tint].forEach((el) => el.addEventListener('input', applyPartPatch));

    this.root.querySelector('#wb-copy-json')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(this.jsonOutEl.value).catch(() => {});
      const btn = this.root.querySelector<HTMLButtonElement>('#wb-copy-json')!;
      btn.textContent = '✓ 已複製 JSON';
      window.setTimeout(() => {
        btn.textContent = '📋 複製角色 JSON';
      }, 1200);
    });
  }

  private syncPartSlidersFromState(): void {
    const parts = this.editedParts.get(this.activeCharId) ?? {};
    const p = parts[this.activeSlot];
    const ox = p?.offsetX ?? 0;
    const oy = p?.offsetY ?? 0;
    const px = p?.pivotX ?? 0.5;
    const py = p?.pivotY ?? 0.5;
    const sc = p?.scaleX ?? 1;
    const tint = p?.tint ?? '#ffffff';

    (this.root.querySelector('#wb-ox') as HTMLInputElement).value = String(ox);
    (this.root.querySelector('#wb-oy') as HTMLInputElement).value = String(oy);
    (this.root.querySelector('#wb-px') as HTMLInputElement).value = String(px);
    (this.root.querySelector('#wb-py') as HTMLInputElement).value = String(py);
    (this.root.querySelector('#wb-sc') as HTMLInputElement).value = String(sc);
    (this.root.querySelector('#wb-tint') as HTMLInputElement).value = tint;
    this.root.querySelector('#wb-ox-val')!.textContent = String(ox);
    this.root.querySelector('#wb-oy-val')!.textContent = String(oy);
    this.root.querySelector('#wb-px-val')!.textContent = px.toFixed(2);
    this.root.querySelector('#wb-py-val')!.textContent = py.toFixed(2);
    this.root.querySelector('#wb-sc-val')!.textContent = sc.toFixed(2);
  }

  private refreshJsonExport(): void {
    const base = this.data.characters.get(this.activeCharId);
    if (!base) return;
    const merged: CharacterDef = {
      ...base,
      visual: {
        ...base.visual,
        parts: this.editedParts.get(this.activeCharId) ?? {},
      },
    };
    this.jsonOutEl.value = JSON.stringify(merged, null, 2);
  }

  private async reloadCharacter(): Promise<void> {
    if (this.activeRenderer) {
      this.heroMount.removeChild(this.activeRenderer.view);
      this.activeRenderer.dispose();
      this.activeRenderer = null;
    }

    const base = this.data.characters.get(this.activeCharId);
    if (!base) return;
    const arch = this.data.archetypes.get(base.archetypeId);
    if (!arch) return;

    const defWithEdits: CharacterDef = {
      ...base,
      visual: {
        ...base.visual,
        parts: this.editedParts.get(this.activeCharId) ?? {},
      },
    };

    const renderer = createCharacterRenderer(defWithEdits, arch, this.resources, this.activeBackend);
    this.activeRenderer = renderer;
    this.heroMount.addChild(renderer.view);
    this.syncPartSlidersFromState();
    this.refreshJsonExport();
    try {
      await renderer.load();
    } finally {
      this.updateRefLog();
    }
  }

  private updateRefLog(): void {
    const st = this.resources.getStats();
    this.refLogEl.textContent =
      `Cached: ${st.cachedResources} | Total Refs: ${st.totalRefs}\n` +
      (st.keys.length > 0 ? st.keys.join('\n') : '(empty)');
  }

  private drawGrid(): void {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const cx = Math.round(w * 0.5);
    const cy = Math.round(h * 0.72);

    this.heroMount.position.set(cx, cy);
    this.heroMount.scale.set(this.zoom);

    const g = this.gridGfx;
    g.clear();
    const step = 32;
    for (let x = cx % step; x < w; x += step) {
      g.moveTo(x, 0).lineTo(x, h).stroke({ width: 1, color: 0xffffff, alpha: 0.04 });
    }
    for (let y = cy % step; y < h; y += step) {
      g.moveTo(0, y).lineTo(w, y).stroke({ width: 1, color: 0xffffff, alpha: 0.04 });
    }
    // Ground line at foot origin (0,0)
    g.moveTo(0, cy).lineTo(w, cy).stroke({ width: 1.5, color: 0x22c55e, alpha: 0.45 });
    g.moveTo(cx, 0).lineTo(cx, h).stroke({ width: 1.5, color: 0x22c55e, alpha: 0.25 });
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (!this.lastMs) this.lastMs = nowMs;
      const dt = Math.min(0.05, (nowMs - this.lastMs) / 1000);
      this.lastMs = nowMs;

      this.drawGrid();

      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);

      if (this.activeRenderer) {
        const clip = this.activeRenderer.archetypeDef.clips[this.activeState];
        if (this.playing) {
          this.normalizedTime = (this.normalizedTime + (dt * this.speed) / clip.duration) % 1;
          this.scrubEl.value = this.normalizedTime.toFixed(2);
          this.scrubValEl.textContent = this.normalizedTime.toFixed(2);
        }

        const hf = clip.hitFrame;
        if (hf !== undefined) {
          const atHit = Math.abs(this.normalizedTime - hf) <= 0.045;
          this.hitBadgeEl.textContent = atHit
            ? `💥 HIT FRAME! (${hf.toFixed(2)})`
            : `Hit Frame: ${hf.toFixed(2)} | t=${this.normalizedTime.toFixed(2)}`;
          this.hitBadgeEl.classList.toggle('hit-now', atHit);
        } else {
          this.hitBadgeEl.textContent = `Hit Frame: N/A | t=${this.normalizedTime.toFixed(2)}`;
          this.hitBadgeEl.classList.remove('hit-now');
        }

        this.activeRenderer.sync({
          state: this.activeState,
          normalizedTime: this.normalizedTime,
          facing: this.facing,
          level: this.level,
          hitFlash: this.hitFlash,
          upgradeFlash: 0,
          showDebugBones: this.showDebugBones,
        });
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
