import { SPRITE_DATA_URLS, type SpriteKey } from '../assets/spriteData';
import { buildUnificationFinaleStages, PHASE1_STAGES } from '../data/campaign';
import { FACTIONS, getFactionInfo } from '../data/factions';
import { OUTPOST_DEFS, OUTPOST_LIST, SIEGE_LIST } from '../data/outposts';
import {
  DECREES,
  DIFFICULTIES,
  FORMATIONS,
  getActiveHeroBonds,
  HERO_BONDS,
  PLAYABLE_HERO_LIST,
  STRATEGIST_LIST,
  TACTICS,
  TROOP_TECH,
  UNITS,
} from '../data/units';
import { SoundEngine } from '../engine/audio';
import { GameEngine } from '../engine/GameEngine';
import { BattlefieldRenderer } from '../engine/Renderer';
import { SpriteAtlas } from '../engine/SpriteAtlas';
import { type GachaPullResult, PlayerProgressStore } from '../state/PlayerProgress';
import type {
  CoreTroopKind,
  DecreeId,
  DifficultyId,
  FactionId,
  FormationId,
  GameSnapshot,
  HeroKind,
  HeroStance,
  OrientationMode,
  OutpostKind,
  StageDefinition,
  TacticId,
  TroopBranchId,
  UnitKind,
  Vec2,
} from '../types';

type ActiveModal = null | 'prebattle' | 'tech' | 'gacha' | 'loadout' | 'unify_pick';

const SVG_COIN = `<svg class="svg-ico" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" fill="#facc15" stroke="#78350f" stroke-width="2"/><circle cx="12" cy="12" r="6.5" fill="#fef08a" stroke="#b45309" stroke-width="1.3"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.8" fill="#b45309"/></svg>`;
const SVG_HOURGLASS = `<svg class="svg-ico" viewBox="0 0 24 24" fill="none"><path d="M6 3h12M6 21h12M7 3v4c0 2.5 5 5 5 5s5-2.5 5-5V3M7 21v-4c0-2.5 5-5 5-5s5 2.5 5 5v4" stroke="#fef08a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 17.5h6l-3-3.5-3 3.5Z" fill="#f59e0b"/></svg>`;
const SVG_SHIELD = `<svg class="svg-ico" viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3Z" fill="#16a34a" stroke="#fef08a" stroke-width="1.8"/></svg>`;
const SVG_DRAGON_HEAD = `<svg class="dragon-head-svg" viewBox="0 0 36 32" fill="none"><path d="M4 16C4 9 11 4 20 5c6 1 11 5 12 10-3 1-5 3-5 6 0 4-4 7-9 7-8 0-14-5-14-12Z" fill="#d99b38" stroke="#3b1f0b" stroke-width="2.2"/><path d="M9 11l-4-6 7 3M15 8l-2-5 6 3" stroke="#fde047" stroke-width="2" stroke-linecap="round"/><circle cx="21" cy="13" r="2.2" fill="#991b1b"/><circle cx="21.5" cy="12.5" r="0.8" fill="#fef08a"/><path d="M13 20c4 2 9 1 13-1" stroke="#3b1f0b" stroke-width="2" stroke-linecap="round"/></svg>`;

export class ThreeKingdomsApp {
  private root: HTMLElement;
  private store = new PlayerProgressStore();
  private sound = new SoundEngine();
  private atlas = new SpriteAtlas();

  private mode: 'world' | 'battle' = 'world';
  private activeModal: ActiveModal = null;
  private selectedStage: StageDefinition = PHASE1_STAGES[0];
  private factionFilter: FactionId | 'all' = 'all';
  private lastGachaPulls: GachaPullResult[] = [];
  private battleRewardClaimed = false;
  private lastRewardSummary: { meritEarned: number; talliesEarned: number; firstClear: boolean } | null = null;
  private renderedDecreeKey = '';

  private engine: GameEngine | null = null;
  private renderer: BattlefieldRenderer | null = null;
  private orientationMode: OrientationMode = 'landscape';

  private shellEl!: HTMLElement;
  private worldScreenEl!: HTMLElement;
  private worldModalBackdropEl!: HTMLElement;
  private worldModalCardEl!: HTMLElement;
  private battleScreenEl!: HTMLElement;
  private canvasEl!: HTMLCanvasElement;

  // Battle HUD refs
  private supplyEl!: HTMLElement;
  private timerEl!: HTMLElement;
  private timerPlaqueEl!: HTMLElement;
  private playerCampEl!: HTMLElement;
  private playerCampPlaqueEl!: HTMLElement;
  private moraleEl!: HTMLElement;
  private moralePlaqueEl!: HTMLElement;
  private enemyCampEl!: HTMLElement;
  private enemyCampFillEl!: HTMLElement;
  private captureBadgeEl!: HTMLElement;
  private terrainBadgeEl!: HTMLElement;
  private bondBadgeEl!: HTMLElement;
  private beaconBadgeEl!: HTMLElement;
  private windBadgeEl!: HTMLElement;
  private aiStanceBadgeEl!: HTMLElement;
  private eventToastEl!: HTMLElement;
  private heroControlStripEl!: HTMLElement;
  private buildPadPopoverEl!: HTMLElement;
  private lastHeroStripKey = '';
  private lastBuildPadKey = '';
  private zoomOutBtnEl!: HTMLButtonElement;
  private zoomBtnEl!: HTMLButtonElement;
  private zoomInBtnEl!: HTMLButtonElement;
  private fullscreenBtnEl!: HTMLButtonElement;
  private speedBtnEl!: HTMLButtonElement;
  private bgmBtnEl!: HTMLButtonElement;
  private muteBtnEl!: HTMLButtonElement;
  private orientBtnEl!: HTMLButtonElement;
  private pauseBtnEl!: HTMLButtonElement;
  private medalsStripEl!: HTMLElement;
  private pauseOverlayEl!: HTMLElement;
  private decreeOverlayEl!: HTMLElement;
  private decreeCardEl!: HTMLElement;
  private resultOverlayEl!: HTMLElement;
  private resultCardEl!: HTMLElement;

  private unitButtons = new Map<UnitKind, HTMLButtonElement>();
  private tacticButtons = new Map<TacticId, HTMLButtonElement>();

  // Pointer drag, camera pan & two-finger pinch-zoom state
  private dragSquadId: number | null = null;
  private dragStartWorld: Vec2 | null = null;
  private dragMoved = false;
  private panActive = false;
  private panPointerId: number | null = null;
  private panLastX = 0;
  private panLastY = 0;
  private panMoved = false;
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchActive = false;
  private pinchLastDist = 0;
  private pinchLastMidX = 0;
  private pinchLastMidY = 0;
  private lastFrameMs = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.mountShell();
    this.bindGlobalEvents();
    this.renderWorldScreen();
    this.store.subscribe(() => {
      if (this.mode === 'world') {
        this.renderWorldScreen();
        if (this.activeModal) this.renderWorldModal();
      }
    });
    this.startLoop();
  }

  private mountShell(): void {
    this.root.innerHTML = `
      <div class="game-shell" id="game-shell">
        <section class="world-screen" id="world-screen"></section>

        <div class="overlay-backdrop hidden" id="world-modal-backdrop">
          <div class="modal-card" id="world-modal-card"></div>
        </div>

        <section class="battle-screen hidden" id="battle-screen">
          <div class="canvas-stage">
            <canvas id="battle-canvas"></canvas>
          </div>

          <header class="battle-hud-float">
            <div class="hud-group">
              <div class="wood-plaque" title="軍糧資源">${SVG_COIN}<span id="hud-supply">175</span></div>
              <div class="wood-plaque" id="hud-timer-plaque" title="剩餘時間">${SVG_HOURGLASS}<span id="hud-timer">05:00</span></div>
              <div class="wood-plaque" id="hud-pcamp-plaque" title="我方大營血量">${SVG_SHIELD}<span id="hud-pcamp">3200</span></div>
              <div class="wood-plaque" id="hud-morale-plaque" title="全軍士氣（達 80 以上觸發士氣高昂！）">🔥 <span id="hud-morale">55</span></div>
            </div>

            <div class="hud-center-cluster">
              <div class="dragon-hp-bar" title="敵方大營血量">
                ${SVG_DRAGON_HEAD}
                <div class="dragon-track">
                  <div class="dragon-fill" id="hud-ecamp-fill" style="width:100%"></div>
                  <span class="dragon-hp-text" id="hud-ecamp">敵營 4000</span>
                </div>
                ${SVG_DRAGON_HEAD.replace('class="dragon-head-svg"', 'class="dragon-head-svg right"')}
              </div>
              <div class="hud-pills-row">
                <span class="hud-terrain-pill" id="hud-terrain">普通・地形</span>
                <span class="shield-pill" id="hud-capture">⚑ 糧倉:中立</span>
                <span class="beacon-pill hidden" id="hud-beacon">🔥 烽火援軍</span>
                <span class="hud-bond-pill hidden" id="hud-bond">🍑 羈絆</span>
                <span class="ai-stance-pill" id="hud-ai-stance">🧠 敵帥: 偵察布陣</span>
                <span class="wind-pill hidden" id="hud-wind">🌬 東風起</span>
              </div>
            </div>

            <div class="hud-group">
              <div class="zoom-pill-group" title="自由縮放戰場鏡頭（滾輪、雙指捏合、或 +/- 鍵）">
                <button class="wood-btn zoom-step-btn" id="btn-zoom-out" title="縮小鏡頭（- 鍵）">－</button>
                <button class="wood-btn zoom-pct-btn" id="btn-zoom" title="點擊切換：全景／滿版／特寫（Z 鍵）">100%</button>
                <button class="wood-btn zoom-step-btn" id="btn-zoom-in" title="放大鏡頭（+ 鍵）">＋</button>
              </div>
              <button class="wood-btn" id="btn-fullscreen" title="切換全屏橫屏（F 鍵）">⛶ 全屏</button>
              <button class="wood-btn active" id="btn-orient" title="切換直屏／橫屏">螢幕:橫屏</button>
              <button class="wood-btn" id="btn-speed">1×</button>
              <button class="wood-btn active" id="btn-bgm" title="開關古風背景音樂">🎵</button>
              <button class="wood-btn" id="btn-mute" title="靜音">🔊</button>
              <button class="wood-btn" id="btn-pause">⏸</button>
            </div>
          </header>

          <div class="event-toast hidden" id="battle-event-toast"></div>
          <div class="build-pad-popover hidden" id="build-pad-popover"></div>
          <div class="hero-control-strip hidden" id="hero-control-strip"></div>

          <footer class="battle-dock-float">
            <div class="tactical-cmds">
              <button class="tactical-cmd-btn charge" id="btn-cmd-charge">⚔ 突擊</button>
              <button class="tactical-cmd-btn defend" id="btn-cmd-defend">🛡 回防</button>
            </div>
            <div class="dock-divider"></div>
            <div class="medals-strip" id="battle-medals-strip"></div>
          </footer>

          <div class="overlay-backdrop hidden" id="overlay-pause">
            <div class="modal-card" style="max-width:340px;text-align:center;">
              <div class="modal-kicker">軍議暫停</div>
              <h2 class="modal-title" id="pause-stage-title" style="margin:4px 0 14px;">戰場暫停</h2>
              <button class="primary-btn" id="btn-resume">繼續指揮</button>
              <button class="secondary-btn" id="btn-restart-pause">重新挑戰本關</button>
              <button class="secondary-btn" id="btn-exit-world">返回三國大地圖</button>
            </div>
          </div>

          <div class="overlay-backdrop hidden" id="overlay-decree">
            <div class="modal-card" id="decree-card" style="max-width:620px;"></div>
          </div>

          <div class="overlay-backdrop hidden" id="overlay-result">
            <div class="modal-card" id="result-card" style="max-width:460px;"></div>
          </div>
        </section>
      </div>
    `;

    this.shellEl = this.root.querySelector('#game-shell')!;
    this.worldScreenEl = this.root.querySelector('#world-screen')!;
    this.worldModalBackdropEl = this.root.querySelector('#world-modal-backdrop')!;
    this.worldModalCardEl = this.root.querySelector('#world-modal-card')!;
    this.battleScreenEl = this.root.querySelector('#battle-screen')!;
    this.canvasEl = this.root.querySelector('#battle-canvas')!;

    this.supplyEl = this.root.querySelector('#hud-supply')!;
    this.timerEl = this.root.querySelector('#hud-timer')!;
    this.timerPlaqueEl = this.root.querySelector('#hud-timer-plaque')!;
    this.playerCampEl = this.root.querySelector('#hud-pcamp')!;
    this.playerCampPlaqueEl = this.root.querySelector('#hud-pcamp-plaque')!;
    this.moraleEl = this.root.querySelector('#hud-morale')!;
    this.moralePlaqueEl = this.root.querySelector('#hud-morale-plaque')!;
    this.enemyCampEl = this.root.querySelector('#hud-ecamp')!;
    this.enemyCampFillEl = this.root.querySelector('#hud-ecamp-fill')!;
    this.captureBadgeEl = this.root.querySelector('#hud-capture')!;
    this.terrainBadgeEl = this.root.querySelector('#hud-terrain')!;
    this.bondBadgeEl = this.root.querySelector('#hud-bond')!;
    this.beaconBadgeEl = this.root.querySelector('#hud-beacon')!;
    this.windBadgeEl = this.root.querySelector('#hud-wind')!;
    this.aiStanceBadgeEl = this.root.querySelector('#hud-ai-stance')!;
    this.eventToastEl = this.root.querySelector('#battle-event-toast')!;
    this.heroControlStripEl = this.root.querySelector('#hero-control-strip')!;
    this.buildPadPopoverEl = this.root.querySelector('#build-pad-popover')!;
    this.zoomOutBtnEl = this.root.querySelector('#btn-zoom-out')!;
    this.zoomBtnEl = this.root.querySelector('#btn-zoom')!;
    this.zoomInBtnEl = this.root.querySelector('#btn-zoom-in')!;
    this.fullscreenBtnEl = this.root.querySelector('#btn-fullscreen')!;
    this.speedBtnEl = this.root.querySelector('#btn-speed')!;
    this.bgmBtnEl = this.root.querySelector('#btn-bgm')!;
    this.muteBtnEl = this.root.querySelector('#btn-mute')!;
    this.orientBtnEl = this.root.querySelector('#btn-orient')!;
    this.pauseBtnEl = this.root.querySelector('#btn-pause')!;
    this.medalsStripEl = this.root.querySelector('#battle-medals-strip')!;
    this.pauseOverlayEl = this.root.querySelector('#overlay-pause')!;
    this.decreeOverlayEl = this.root.querySelector('#overlay-decree')!;
    this.decreeCardEl = this.root.querySelector('#decree-card')!;
    this.resultOverlayEl = this.root.querySelector('#overlay-result')!;
    this.resultCardEl = this.root.querySelector('#result-card')!;

    this.renderer = new BattlefieldRenderer(this.canvasEl, this.atlas);
    this.renderer.setOrientationMode(this.orientationMode);
  }

  private isFullscreen(): boolean {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
  }

  private syncFullscreenUI(): void {
    const fs = this.isFullscreen();
    if (this.fullscreenBtnEl) {
      this.fullscreenBtnEl.textContent = fs ? '⛶ 退出全屏' : '⛶ 全屏';
      this.fullscreenBtnEl.classList.toggle('active', fs);
    }
    const worldFsBtn = this.worldScreenEl?.querySelector('#world-btn-fullscreen');
    if (worldFsBtn) {
      worldFsBtn.textContent = fs ? '⛶ 退出全屏' : '⛶ 全屏';
      worldFsBtn.classList.toggle('active', fs);
    }
  }

  private syncZoomUI(): void {
    if (!this.zoomBtnEl || !this.renderer) return;
    const z = this.renderer.cameraZoom;
    const pct = Math.round(z * 100);
    this.zoomBtnEl.textContent = `${pct}%`;
    this.zoomBtnEl.classList.toggle('active', Math.abs(z - 1) > 0.03);
    if (this.zoomOutBtnEl) this.zoomOutBtnEl.disabled = z <= BattlefieldRenderer.MIN_ZOOM + 0.01;
    if (this.zoomInBtnEl) this.zoomInBtnEl.disabled = z >= BattlefieldRenderer.MAX_ZOOM - 0.01;
  }

  private enterFullscreenLandscape(): void {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
    if (!this.isFullscreen()) {
      try {
        const req = el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.();
        if (req && typeof (req as Promise<void>).catch === 'function') {
          (req as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore browser/iframe fullscreen restrictions gracefully
      }
    }
    try {
      const ori = screen.orientation as (ScreenOrientation & { lock?: (orientation: string) => Promise<void> }) | undefined;
      ori?.lock?.('landscape')?.catch?.(() => {});
    } catch {
      // Orientation lock is mobile/fullscreen only
    }
    this.syncFullscreenUI();
  }

  private toggleFullscreen(): void {
    if (this.isFullscreen()) {
      const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> | void };
      try {
        const res = document.exitFullscreen?.() ?? doc.webkitExitFullscreen?.();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore
      }
    } else {
      this.enterFullscreenLandscape();
    }
    this.syncFullscreenUI();
  }

  private cycleOrientation(): void {
    const order: OrientationMode[] = ['landscape', 'portrait', 'auto'];
    const next = order[(order.indexOf(this.orientationMode) + 1) % order.length];
    this.orientationMode = next;
    this.renderer?.setOrientationMode(next);
    this.shellEl.classList.toggle('force-portrait', next === 'portrait');
    const labels: Record<OrientationMode, string> = {
      auto: '螢幕:自動',
      portrait: '螢幕:直屏',
      landscape: '螢幕:橫屏',
    };
    this.orientBtnEl.textContent = labels[next];
    this.orientBtnEl.classList.toggle('active', next !== 'auto');
    if (this.mode === 'world') this.renderWorldScreen();
  }

  private bindGlobalEvents(): void {
    // Unlock Web Audio BGM cleanly on first user interaction!
    const unlockOnce = () => {
      this.sound.unlockAndStartBgm(this.mode === 'battle' ? 'battle' : 'world');
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });

    const onFsChange = () => {
      this.syncFullscreenUI();
      this.renderer?.resize();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);

    this.worldModalBackdropEl.addEventListener('click', (e) => {
      if (e.target === this.worldModalBackdropEl) this.closeWorldModal();
    });

    this.root.querySelector('#btn-cmd-charge')!.addEventListener('click', () => this.engine?.issueArmyCharge());
    this.root.querySelector('#btn-cmd-defend')!.addEventListener('click', () => this.engine?.issueArmyDefend());
    this.zoomOutBtnEl.addEventListener('click', () => {
      if (!this.renderer) return;
      this.renderer.setZoom(this.renderer.cameraZoom - 0.14);
      this.syncZoomUI();
    });
    this.zoomBtnEl.addEventListener('click', () => {
      this.renderer?.cycleZoomPreset();
      this.syncZoomUI();
    });
    this.zoomInBtnEl.addEventListener('click', () => {
      if (!this.renderer) return;
      this.renderer.setZoom(this.renderer.cameraZoom + 0.14);
      this.syncZoomUI();
    });
    this.fullscreenBtnEl.addEventListener('click', () => this.toggleFullscreen());
    this.speedBtnEl.addEventListener('click', () => this.engine?.toggleSpeed());
    this.pauseBtnEl.addEventListener('click', () => this.engine?.togglePause());
    this.orientBtnEl.addEventListener('click', () => this.cycleOrientation());

    this.bgmBtnEl.addEventListener('click', () => {
      const on = this.sound.toggleBgm();
      this.bgmBtnEl.classList.toggle('active', on);
      this.bgmBtnEl.textContent = on ? '🎵' : '🎶';
    });

    this.muteBtnEl.addEventListener('click', () => {
      const muted = this.sound.toggleMute();
      this.muteBtnEl.textContent = muted ? '🔇' : '🔊';
    });

    this.root.querySelector('#btn-resume')!.addEventListener('click', () => this.engine?.togglePause());
    this.root.querySelector('#btn-restart-pause')!.addEventListener('click', () => {
      this.battleRewardClaimed = false;
      this.lastRewardSummary = null;
      this.renderedDecreeKey = '';
      this.renderer?.resetCamera();
      this.syncZoomUI();
      this.engine?.reset(false);
    });
    this.root.querySelector('#btn-exit-world')!.addEventListener('click', () => this.returnToWorldMap());

    this.canvasEl.addEventListener('pointerdown', (e) => {
      if (!this.engine || !this.renderer || this.engine.status !== 'playing') return;

      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Two-finger pinch-to-zoom on touchscreens!
      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.pinchActive = true;
        this.panActive = false;
        this.dragSquadId = null;
        this.renderer.dragPreview = null;
        this.pinchLastDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchLastMidX = (pts[0].x + pts[1].x) * 0.5;
        this.pinchLastMidY = (pts[0].y + pts[1].y) * 0.5;
        return;
      }

      // 1) Tactical mini-map jump takes priority when visible
      if (this.renderer.tryMiniMapJump(e.clientX, e.clientY)) return;

      const worldPos = this.renderer.screenToWorld(e.clientX, e.clientY);
      this.renderer.pointerWorldPos = worldPos;

      if (this.engine.armedHeroAction) {
        this.engine.executeHeroActionAt(worldPos);
        return;
      }
      if (this.engine.armedTactic) {
        this.engine.castArmedTacticAt(worldPos);
        return;
      }
      if (this.engine.armedDeployKind) {
        this.engine.deployArmedUnitAt(worldPos);
        return;
      }

      // Check Build Pad click first (tap any empty or built pad to build / upgrade!)
      const hitPad = this.engine.findBuildPadAt(worldPos);
      if (hitPad) {
        this.engine.selectBuildPad(hitPad.id);
        return;
      }
      if (this.engine.selectedBuildPadId) {
        this.engine.selectBuildPad(null);
      }

      const hitSquad = this.engine.findPlayerSquadAt(worldPos);
      if (hitSquad !== null) {
        this.engine.selectSquad(hitSquad);
        this.dragSquadId = hitSquad;
        this.dragStartWorld = worldPos;
        this.dragMoved = false;
        this.canvasEl.setPointerCapture?.(e.pointerId);
      } else {
        // Start smooth ground-drag camera panning (simple click still issues squad order!)
        this.panActive = true;
        this.panPointerId = e.pointerId;
        this.panLastX = e.clientX;
        this.panLastY = e.clientY;
        this.panMoved = false;
        this.canvasEl.setPointerCapture?.(e.pointerId);
      }
    });

    this.canvasEl.addEventListener('pointermove', (e) => {
      if (!this.renderer) return;

      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (this.pinchActive && this.activePointers.size >= 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        if (this.pinchLastDist > 12 && dist > 12) {
          this.renderer.zoomBy(dist / this.pinchLastDist, midX, midY);
          this.renderer.panByScreenDelta(midX - this.pinchLastMidX, midY - this.pinchLastMidY);
          this.syncZoomUI();
        }
        this.pinchLastDist = dist;
        this.pinchLastMidX = midX;
        this.pinchLastMidY = midY;
        return;
      }

      if (this.panActive && this.panPointerId === e.pointerId) {
        const dx = e.clientX - this.panLastX;
        const dy = e.clientY - this.panLastY;
        if (this.panMoved || Math.hypot(dx, dy) > 5) {
          this.panMoved = true;
          this.renderer.panByScreenDelta(dx, dy);
          this.panLastX = e.clientX;
          this.panLastY = e.clientY;
        }
        return;
      }

      const worldPos = this.renderer.screenToWorld(e.clientX, e.clientY);
      this.renderer.pointerWorldPos = worldPos;

      if (this.dragSquadId !== null && this.dragStartWorld) {
        if (Math.hypot(worldPos.u - this.dragStartWorld.u, worldPos.v - this.dragStartWorld.v) > 22) {
          this.dragMoved = true;
        }
        if (this.dragMoved) {
          this.renderer.dragPreview = {
            squadId: this.dragSquadId,
            from: this.dragStartWorld,
            to: worldPos,
          };
        }
      }
    });

    const finishDrag = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (this.pinchActive) {
        if (this.activePointers.size < 2) {
          this.pinchActive = false;
          this.pinchLastDist = 0;
        }
        return;
      }

      if (this.panActive && this.panPointerId === e.pointerId) {
        if (!this.panMoved && this.engine && this.renderer && this.engine.selectedSquadId !== null) {
          const worldPos = this.renderer.screenToWorld(e.clientX, e.clientY);
          this.engine.issueSquadOrder(this.engine.selectedSquadId, worldPos);
        }
        this.panActive = false;
        this.panPointerId = null;
        this.panMoved = false;
        return;
      }

      if (this.dragSquadId !== null && this.engine && this.renderer) {
        const worldPos = this.renderer.screenToWorld(e.clientX, e.clientY);
        if (this.dragMoved) {
          this.engine.issueSquadOrder(this.dragSquadId, worldPos);
        }
        this.dragSquadId = null;
        this.dragStartWorld = null;
        this.dragMoved = false;
        this.renderer.dragPreview = null;
      }
    };

    this.canvasEl.addEventListener('pointerup', finishDrag);
    this.canvasEl.addEventListener('pointercancel', finishDrag);
    this.canvasEl.addEventListener('pointerleave', () => {
      if (this.renderer) this.renderer.pointerWorldPos = null;
    });

    this.canvasEl.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'battle' || !this.renderer) return;
        e.preventDefault();
        // Smooth cursor-anchored continuous zoom in & out!
        const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
        this.renderer.zoomBy(factor, e.clientX, e.clientY);
        this.syncZoomUI();
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'battle' || !this.engine || this.engine.status !== 'playing') return;
      const heroes = this.engine.activeHeroes;
      const tactics = this.engine.activeTactics;
      if (e.key === '1') this.engine.onUnitCardClicked('shield');
      else if (e.key === '2') this.engine.onUnitCardClicked('spear');
      else if (e.key === '3') this.engine.onUnitCardClicked('cavalry');
      else if (e.key === '4') this.engine.onUnitCardClicked('archer');
      else if (e.key === '5') this.engine.onUnitCardClicked('ram');
      else if (e.key === '6') this.engine.onUnitCardClicked('siege_tower');
      else if (e.key === ' ') {
        e.preventDefault();
        if (this.engine.activeDuel) {
          this.engine.triggerDuelClash();
        } else {
          this.engine.armHeroAction('dash');
        }
      } else if (e.key.toLowerCase() === 'q' && heroes[0]) this.engine.onUnitCardClicked(heroes[0]);
      else if (e.key.toLowerCase() === 'w' && heroes[1]) this.engine.onUnitCardClicked(heroes[1]);
      else if (e.key.toLowerCase() === 'e' && tactics[0]) this.engine.armTactic(tactics[0]);
      else if (e.key.toLowerCase() === 'r' && tactics[1]) this.engine.armTactic(tactics[1]);
      else if (e.key === '+' || e.key === '=') {
        this.renderer?.setZoom((this.renderer.cameraZoom ?? 1) + 0.14);
        this.syncZoomUI();
      } else if (e.key === '-' || e.key === '_') {
        this.renderer?.setZoom((this.renderer.cameraZoom ?? 1) - 0.14);
        this.syncZoomUI();
      } else if (e.key === '0') {
        this.renderer?.resetCamera();
        this.syncZoomUI();
      } else if (e.key.toLowerCase() === 'z') {
        this.renderer?.cycleZoomPreset();
        this.syncZoomUI();
      } else if (e.key.toLowerCase() === 'f') {
        this.toggleFullscreen();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.renderer?.panByScreenDelta(60, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.renderer?.panByScreenDelta(-60, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.renderer?.panByScreenDelta(0, 60);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.renderer?.panByScreenDelta(0, -60);
      } else if (e.key === 'Escape') {
        this.engine.armedDeployKind = null;
        this.engine.armTactic(null);
        this.engine.armHeroAction(null);
        this.engine.selectBuildPad(null);
        this.engine.selectSquad(null);
      }
    });
  }

  /* =========================================================
     WORLD CAMPAIGN MAP RENDERING
     ========================================================= */
  private renderWorldScreen(): void {
    const st = this.store.state;
    const p1Cleared = this.store.getPhase1ClearedCount();
    const threeKingdomsDone = this.store.isThreeKingdomsAchieved();
    const totalStars = this.store.getTotalStars();
    const diffCfg = DIFFICULTIES[st.selectedDifficulty];
    const orientLabels: Record<OrientationMode, string> = {
      auto: '螢幕:自動',
      portrait: '螢幕:直屏',
      landscape: '螢幕:橫屏',
    };

    const canUpgradeAny = (['shield', 'spear', 'cavalry', 'archer'] as CoreTroopKind[]).some((k) => {
      const lv = st.troopLevels[k];
      return lv < 5 && st.merit >= TROOP_TECH[k].levelCosts[lv - 1];
    });

    const finaleStages = st.unificationFaction ? buildUnificationFinaleStages(st.unificationFaction) : [];

    const pinsHtml = PHASE1_STAGES.map((stage) => {
      const stars = st.clearedStages[stage.id] ?? 0;
      const shuraCleared = Boolean(st.shuraClearedStages[stage.id]);
      const unlocked = this.store.isStageUnlocked(stage);
      const dimmed = this.factionFilter !== 'all' && this.factionFilter !== stage.faction;
      const fInfo = getFactionInfo(stage.faction);
      const isNext = unlocked && stars === 0;
      return `
        <button
          class="map-stage-pin ${dimmed ? 'dimmed' : ''}"
          style="left:${stage.mapCoord.xPct}%;top:${stage.mapCoord.yPct}%"
          data-stage-id="${stage.id}"
          ${unlocked ? '' : 'disabled'}
        >
          <div class="pin-crest ${stage.faction} ${isNext ? 'pulse' : ''}" style="position:relative;">
            ${unlocked ? `${fInfo.shortName}${stage.stageNumber}` : '🔒'}
            ${shuraCleared ? '<span class="pin-shura-badge">🔥修羅</span>' : ''}
          </div>
          <div class="pin-label">${stage.title}</div>
          ${stars > 0 ? `<div class="pin-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` : ''}
        </button>
      `;
    }).join('');

    let finalePinsHtml = '';
    if (threeKingdomsDone && st.unificationFaction) {
      finalePinsHtml = finaleStages
        .map((stage) => {
          const stars = st.clearedStages[stage.id] ?? 0;
          const shuraCleared = Boolean(st.shuraClearedStages[stage.id]);
          const unlocked = this.store.isStageUnlocked(stage);
          return `
            <button
              class="map-stage-pin"
              style="left:${stage.mapCoord.xPct}%;top:${stage.mapCoord.yPct}%"
              data-finale-id="${stage.id}"
              ${unlocked ? '' : 'disabled'}
            >
              <div class="pin-crest finale ${unlocked && stars === 0 ? 'pulse' : ''}" style="position:relative;">
                👑
                ${shuraCleared ? '<span class="pin-shura-badge">🔥修羅</span>' : ''}
              </div>
              <div class="pin-label">${stage.title}</div>
              ${stars > 0 ? `<div class="pin-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` : ''}
            </button>
          `;
        })
        .join('');
    } else {
      finalePinsHtml = `
        <button class="map-stage-pin" style="left:50%;top:46%" id="btn-imperial-crown">
          <div class="pin-crest finale ${threeKingdomsDone ? 'pulse' : ''}">${threeKingdomsDone ? '👑' : '🏯'}</div>
          <div class="pin-label">${threeKingdomsDone ? '👑 開啟一統天下！' : `一統天下 (${p1Cleared}/9)`}</div>
        </button>
      `;
    }

    const shuDone = this.store.getFactionClearedCount('shu');
    const weiDone = this.store.getFactionClearedCount('wei');
    const wuDone = this.store.getFactionClearedCount('wu');

    this.worldScreenEl.innerHTML = `
      <div class="world-map-stage">
        <div class="world-map-canvas-wrap">
          <img class="world-map-img" src="${SPRITE_DATA_URLS.map_world}" alt="三國九州大地圖" draggable="false" />

          <header class="world-top-bar">
            <div class="world-title-group">
              <div class="world-brand">⚔ 三國破陣錄 v4.0${st.unifiedChampion ? `・👑${getFactionInfo(st.unifiedChampion).name}一統天下` : ''}</div>
            </div>
            <div class="world-resources">
              <div class="wood-plaque" style="border-color:${diffCfg.color};color:${diffCfg.color};" title="當前難度（點選關卡可切換）">🔥 ${diffCfg.badge}</div>
              <div class="wood-plaque" title="軍功">🏅 軍功 ${st.merit}</div>
              <div class="wood-plaque" title="虎符">🐯 虎符 ${st.tallies}</div>
              <div class="wood-plaque" title="總星數">★ ${totalStars}/27</div>
              <button class="wood-btn ${this.sound.bgmEnabled ? 'active' : ''}" id="world-btn-bgm" title="古風配樂">${this.sound.bgmEnabled ? '🎵 配樂' : '🎶 靜音'}</button>
              <button class="wood-btn ${this.isFullscreen() ? 'active' : ''}" id="world-btn-fullscreen" title="切換全屏橫屏">${this.isFullscreen() ? '⛶ 退出全屏' : '⛶ 全屏'}</button>
              <button class="wood-btn ${this.orientationMode !== 'auto' ? 'active' : ''}" id="world-btn-orient">${orientLabels[this.orientationMode]}</button>
            </div>
          </header>

          <div class="faction-filter-bar">
            <button class="faction-pill-btn ${this.factionFilter === 'all' ? 'active-shu' : ''}" data-filter="all">🗺 全九州 (${p1Cleared}/9)</button>
            <button class="faction-pill-btn ${this.factionFilter === 'shu' ? 'active-shu' : ''}" data-filter="shu">蜀漢 ${shuDone}/3</button>
            <button class="faction-pill-btn ${this.factionFilter === 'wei' ? 'active-wei' : ''}" data-filter="wei">曹魏 ${weiDone}/3</button>
            <button class="faction-pill-btn ${this.factionFilter === 'wu' ? 'active-wu' : ''}" data-filter="wu">東吳 ${wuDone}/3</button>
            <button class="faction-pill-btn finale-pill ${threeKingdomsDone ? '' : 'locked'}" id="btn-finale-banner">
              👑 一統天下 ${threeKingdomsDone ? (st.unificationFaction ? `(${getFactionInfo(st.unificationFaction).shortName})` : '三選一！') : `(${p1Cleared}/9解鎖)`}
            </button>
          </div>

          ${pinsHtml}
          ${finalePinsHtml}

          <nav class="world-nav-dock">
            <button class="nav-tab-btn ${this.activeModal === null ? 'active' : ''}" id="nav-map">
              <span>🗺</span><span>征戰天下</span>
            </button>
            <button class="nav-tab-btn ${this.activeModal === 'tech' ? 'active' : ''}" id="nav-tech">
              ${canUpgradeAny ? '<span class="nav-badge">可升</span>' : ''}
              <span>⚒</span><span>兵種與陣式</span>
            </button>
            <button class="nav-tab-btn ${this.activeModal === 'gacha' ? 'active' : ''}" id="nav-gacha">
              ${st.tallies > 0 ? `<span class="nav-badge">${st.tallies}</span>` : ''}
              <span>🏮</span><span>點將台</span>
            </button>
            <button class="nav-tab-btn ${this.activeModal === 'loadout' ? 'active' : ''}" id="nav-loadout">
              <span>🛡</span><span>武將與智將</span>
            </button>
          </nav>
        </div>
      </div>
    `;

    this.worldScreenEl.querySelector('#world-btn-fullscreen')?.addEventListener('click', () => this.toggleFullscreen());
    this.worldScreenEl.querySelector('#world-btn-orient')?.addEventListener('click', () => this.cycleOrientation());
    this.worldScreenEl.querySelector('#world-btn-bgm')?.addEventListener('click', () => {
      const on = this.sound.toggleBgm();
      this.bgmBtnEl.classList.toggle('active', on);
      this.bgmBtnEl.textContent = on ? '🎵' : '🎶';
      this.renderWorldScreen();
    });

    this.worldScreenEl.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.factionFilter = btn.dataset.filter as FactionId | 'all';
        if (this.factionFilter !== 'all') this.store.setActiveFaction(this.factionFilter);
        this.renderWorldScreen();
      });
    });

    this.worldScreenEl.querySelectorAll<HTMLButtonElement>('[data-stage-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stage = PHASE1_STAGES.find((s) => s.id === btn.dataset.stageId);
        if (stage) {
          this.selectedStage = stage;
          this.store.setActiveFaction(stage.faction);
          this.openWorldModal('prebattle');
        }
      });
    });

    this.worldScreenEl.querySelectorAll<HTMLButtonElement>('[data-finale-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!st.unificationFaction) return;
        const stage = buildUnificationFinaleStages(st.unificationFaction).find((s) => s.id === btn.dataset.finaleId);
        if (stage) {
          this.selectedStage = stage;
          this.openWorldModal('prebattle');
        }
      });
    });

    const openFinaleModal = () => this.openWorldModal('unify_pick');
    this.worldScreenEl.querySelector('#btn-imperial-crown')?.addEventListener('click', openFinaleModal);
    this.worldScreenEl.querySelector('#btn-finale-banner')?.addEventListener('click', openFinaleModal);

    this.worldScreenEl.querySelector('#nav-map')?.addEventListener('click', () => this.closeWorldModal());
    this.worldScreenEl.querySelector('#nav-tech')?.addEventListener('click', () => this.openWorldModal('tech'));
    this.worldScreenEl.querySelector('#nav-gacha')?.addEventListener('click', () => this.openWorldModal('gacha'));
    this.worldScreenEl.querySelector('#nav-loadout')?.addEventListener('click', () => this.openWorldModal('loadout'));
  }

  private openWorldModal(modal: ActiveModal): void {
    this.activeModal = modal;
    this.renderWorldModal();
    this.worldModalBackdropEl.classList.remove('hidden');
  }

  private closeWorldModal(): void {
    this.activeModal = null;
    this.worldModalBackdropEl.classList.add('hidden');
    this.renderWorldScreen();
  }

  private renderWorldModal(): void {
    const st = this.store.state;
    if (this.activeModal === 'prebattle') {
      const stage = this.selectedStage;
      const fInfo = getFactionInfo(stage.faction);
      const heroes = st.equippedHeroes[stage.faction];
      const activeBonds = getActiveHeroBonds(heroes);
      const tactics = st.equippedTactics;
      const form = FORMATIONS[st.selectedFormation];
      const bestStars = st.clearedStages[stage.id] ?? 0;
      const shuraCleared = Boolean(st.shuraClearedStages[stage.id]);
      const diffCfg = DIFFICULTIES[st.selectedDifficulty];
      const diffMerit = Math.round(stage.meritReward * diffCfg.meritMult);
      const diffTally = stage.tallyReward + diffCfg.bonusTally;

      const diffPickerHtml = (['normal', 'hard', 'shura'] as DifficultyId[])
        .map((did) => {
          const dc = DIFFICULTIES[did];
          const active = st.selectedDifficulty === did;
          const bonusTxt =
            did === 'normal' ? '標準 1.0× 軍功' : did === 'hard' ? '軍功 +35%｜+1 虎符' : '軍功 +80%｜+2 虎符';
          return `
            <button class="diff-btn ${active ? 'active' : ''}" style="--diff-color:${dc.color}" data-pick-diff="${did}">
              <span class="diff-btn-title" style="color:${dc.color}">${did === 'shura' ? '🔥 ' : did === 'hard' ? '⚔ ' : '🛡 '}${dc.badge}</span>
              <span class="diff-btn-sub">${bonusTxt}</span>
            </button>
          `;
        })
        .join('');

      const bondsHtml =
        activeBonds.length > 0
          ? `<div class="bond-banner">
              ${activeBonds
                .map(
                  (b) =>
                    `<span class="bond-pill" style="--bond-color:${b.color}" title="${b.summary}">${b.icon} 羈絆【${b.name}】：${b.summary}</span>`
                )
                .join('')}
            </div>`
          : '';

      this.worldModalCardEl.innerHTML = `
        <div class="modal-header">
          <div>
            <div class="modal-kicker">${stage.subtitle}・${stage.enemyFactionName}</div>
            <h2 class="modal-title">《${stage.title}》${shuraCleared ? ' <span style="font-size:12px;color:#f87171;">🔥修羅已破</span>' : ''}</h2>
          </div>
          <button class="close-x-btn" id="modal-close-x">×</button>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
          <div class="terrain-pill-tag">🗺 地形：${stage.terrainLabel}</div>
          <div class="gimmick-pill" style="margin-bottom:6px;">🎯 機關：${stage.gimmickLabel}</div>
        </div>
        <p class="modal-desc">${stage.briefing}</p>

        <div class="section-title">⚔ 選擇戰場難度（${diffCfg.desc}）</div>
        <div class="diff-picker-row">${diffPickerHtml}</div>

        ${bondsHtml}

        <div class="panel-grid-2">
          <div class="sub-card">
            <div class="section-title">👹 敵方鎮關名將與戰利品</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${stage.enemyHeroPool.map((ek) => `<span class="wood-plaque" style="font-size:11.5px;padding:3px 8px;">${UNITS[ek].name}</span>`).join('')}
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px;">
              ${diffCfg.badge}首次通關：<strong style="color:#fde047">+${diffMerit} 軍功・+${diffTally} 虎符</strong>
              ${bestStars > 0 ? `<br/>歷史最佳：${'★'.repeat(bestStars)}${'☆'.repeat(3 - bestStars)}` : ''}
            </div>
          </div>

          <div class="sub-card">
            <div class="section-title">🛡 ${fInfo.name}武將・智將・陣式</div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              ${heroes
                .map(
                  (h) => `<div style="display:flex;align-items:center;gap:4px;">
                    <img class="mini-avatar" style="width:32px;height:32px;" src="${SPRITE_DATA_URLS[`portrait_${h}` as SpriteKey]}" />
                    <span style="font-size:11.5px;font-weight:800;">${UNITS[h].name} <span style="color:#facc15;">★${st.ownedHeroes[h] ?? 1}</span></span>
                  </div>`
                )
                .join('')}
            </div>
            <div style="font-size:11.5px;color:#fde047;">智將奇謀：${tactics.map((t) => `${TACTICS[t].icon}${TACTICS[t].name}`).join(' ＋ ')}</div>
            <div style="font-size:11.5px;color:#86efac;">當前陣式：${form.icon} ${form.name}</div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px;">
          <button class="secondary-btn" style="margin-top:0" id="btn-pre-edit-loadout">⚙ 換武將／智將奇謀</button>
          <button class="primary-btn gold" id="btn-launch-battle">⚔ 以【${diffCfg.badge}】難度出征！</button>
        </div>
      `;

      this.worldModalCardEl.querySelector('#modal-close-x')?.addEventListener('click', () => this.closeWorldModal());
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-pick-diff]').forEach((b) => {
        b.addEventListener('click', () => {
          this.store.setDifficulty(b.dataset.pickDiff as DifficultyId);
          this.sound.playDeploy(false);
        });
      });
      this.worldModalCardEl.querySelector('#btn-pre-edit-loadout')?.addEventListener('click', () => this.openWorldModal('loadout'));
      this.worldModalCardEl.querySelector('#btn-launch-battle')?.addEventListener('click', () => this.launchBattle(stage));
      return;
    }

    if (this.activeModal === 'tech') {
      const troopsHtml = (['shield', 'spear', 'cavalry', 'archer'] as CoreTroopKind[])
        .map((kind) => {
          const tech = TROOP_TECH[kind];
          const lv = st.troopLevels[kind];
          const activeBranch = st.troopBranches[kind];
          const unlockedList = st.unlockedBranches[kind] ?? [];
          const nextCost = lv < 5 ? tech.levelCosts[lv - 1] : null;
          const bonusPct = (lv - 1) * 11;
          const displayTitle = activeBranch ? `★ ${tech.branches[activeBranch].name}` : tech.name;

          const branchesHtml = (['a', 'b'] as TroopBranchId[])
            .map((bid) => {
              const spec = tech.branches[bid];
              const isUnlocked = unlockedList.includes(bid);
              const isActive = activeBranch === bid;
              const canUnlock = !isUnlocked && lv >= 2 && st.merit >= spec.costMerit;
              const disabled = !isUnlocked && !canUnlock;
              const statusTag = isActive
                ? '✓ 啟用中'
                : isUnlocked
                  ? '點擊切換'
                  : lv < 2
                    ? 'Lv.2解鎖'
                    : `${spec.costMerit}功`;
              return `
                <button
                  class="branch-btn ${isActive ? 'active' : ''}"
                  data-branch-kind="${kind}"
                  data-branch-id="${bid}"
                  ${disabled ? 'disabled' : ''}
                >
                  <div class="branch-head">
                    <span>${spec.icon} ${spec.name}</span>
                    <span style="color:${isActive ? '#86efac' : '#fde047'};font-size:10px;">${statusTag}</span>
                  </div>
                  <div class="branch-desc">${spec.desc}</div>
                </button>
              `;
            })
            .join('');

          return `
            <div class="sub-card ${activeBranch ? 'active-choice' : ''}">
              <div class="sub-card-head">
                <img class="mini-avatar" src="${SPRITE_DATA_URLS[`portrait_${kind}` as SpriteKey]}" />
                <div style="flex:1;">
                  <div style="font-weight:900;font-size:14px;color:#fef08a;">
                    ${displayTitle} <span style="color:#86efac;font-size:12px;">Lv.${lv}/5</span>
                  </div>
                  <div style="font-size:11px;color:var(--text-muted);">基礎全屬性 +${bonusPct}%</div>
                </div>
                <button class="wood-btn" style="padding:5px 10px;" data-upgrade-troop="${kind}" ${nextCost === null || st.merit < nextCost ? 'disabled' : ''}>
                  ${nextCost === null ? '已滿級' : `升級 (${nextCost}功)`}
                </button>
              </div>
              <div style="font-size:10.5px;color:#fde047;margin-top:2px;">⚔ 二選一精銳分支（Lv.2 起可轉職，解鎖後隨時免費切換）：</div>
              <div class="branch-row">${branchesHtml}</div>
            </div>
          `;
        })
        .join('');

      const formationsHtml = (['yulin', 'fengshi', 'heyi'] as FormationId[])
        .map((fid) => {
          const f = FORMATIONS[fid];
          const unlocked = st.unlockedFormations.includes(fid);
          const equipped = st.selectedFormation === fid;
          return `
            <div class="sub-card ${equipped ? 'active-choice' : ''}">
              <div style="font-weight:900;font-size:14px;color:#fef08a;">${f.icon} ${f.name}</div>
              <div style="font-size:11.5px;color:#e7dec8;line-height:1.4;flex:1;">${f.summary}</div>
              <button class="wood-btn ${equipped ? 'active' : ''}" data-pick-formation="${fid}" ${!unlocked && st.merit < f.costMerit ? 'disabled' : ''}>
                ${equipped ? '✓ 當前陣式' : unlocked ? '切換啟用' : `研習 (${f.costMerit}功)`}
              </button>
            </div>
          `;
        })
        .join('');

      this.worldModalCardEl.innerHTML = `
        <div class="modal-header">
          <div>
            <div class="modal-kicker">軍政強化・Kingdom Rush 式雙分支轉職・全陣營共享</div>
            <h2 class="modal-title">⚒ 兵種雙分支科技與戰場陣式</h2>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="wood-plaque">🏅 軍功 ${st.merit}</span>
            <button class="close-x-btn" id="modal-close-x">×</button>
          </div>
        </div>
        <div class="section-title">四大兵種進階（先升至 Lv.2，再揀選專屬精銳流派！）</div>
        <div class="panel-grid-2">${troopsHtml}</div>
        <div class="section-title">三大古代戰陣</div>
        <div class="panel-grid-3">${formationsHtml}</div>
      `;

      this.worldModalCardEl.querySelector('#modal-close-x')?.addEventListener('click', () => this.closeWorldModal());
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-upgrade-troop]').forEach((b) => {
        b.addEventListener('click', () => {
          if (this.store.upgradeTroop(b.dataset.upgradeTroop as CoreTroopKind)) this.sound.playDeploy(false);
        });
      });
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-branch-kind]').forEach((b) => {
        b.addEventListener('click', () => {
          const k = b.dataset.branchKind as CoreTroopKind;
          const bid = b.dataset.branchId as TroopBranchId;
          if (this.store.unlockOrSelectTroopBranch(k, bid)) this.sound.playHorn();
        });
      });
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-pick-formation]').forEach((b) => {
        b.addEventListener('click', () => {
          if (this.store.unlockOrSelectFormation(b.dataset.pickFormation as FormationId)) this.sound.playDeploy(true);
        });
      });
      return;
    }

    if (this.activeModal === 'gacha') {
      const totalStars = this.store.getTotalStars();
      const milestones = [
        { stars: 3, merit: 120, tallies: 2 },
        { stars: 9, merit: 200, tallies: 3 },
        { stars: 18, merit: 320, tallies: 4 },
        { stars: 27, merit: 500, tallies: 6 },
      ];

      const pullsHtml =
        this.lastGachaPulls.length > 0
          ? `<div class="gacha-results-strip">
              ${this.lastGachaPulls
                .map((r) => {
                  const def = UNITS[r.heroKind];
                  return `
                    <div class="gacha-pull-card">
                      <span class="rarity-tag ${def.rarity ?? 'SR'}">${def.rarity ?? 'SR'}</span>
                      <img class="mini-avatar" src="${SPRITE_DATA_URLS[`portrait_${r.heroKind}` as SpriteKey]}" />
                      <div style="font-weight:900;font-size:12.5px;color:#fef08a;">${def.name}</div>
                      <div style="font-size:10.5px;color:${r.isNew ? '#4ade80' : '#fde047'};font-weight:800;">
                        ${r.isNew ? '🎉 新招募！' : r.bonusMerit > 0 ? `滿星 +${r.bonusMerit}功` : `⬆ 升至 ★${r.newStars}`}
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : '';

      const rosterHtml = PLAYABLE_HERO_LIST.map((h) => {
        const def = UNITS[h];
        const stars = st.ownedHeroes[h] ?? 0;
        return `
          <div class="sub-card" style="padding:7px;align-items:center;text-align:center;${stars === 0 ? 'opacity:0.62' : ''}">
            <span class="rarity-tag ${def.rarity ?? 'SR'}">${def.rarity ?? 'SR'}</span>
            <img class="mini-avatar" src="${SPRITE_DATA_URLS[`portrait_${h}` as SpriteKey]}" />
            <div style="font-weight:900;font-size:12px;color:#fef9c3;">${def.name}</div>
            <div style="font-size:10.5px;color:#facc15;">${stars > 0 ? '★'.repeat(stars) : '未招募'}</div>
          </div>
        `;
      }).join('');

      this.worldModalCardEl.innerHTML = `
        <div class="modal-header">
          <div>
            <div class="modal-kicker">爽快單機招募・每 5 抽必中稀有／新名將・重複自動升星</div>
            <h2 class="modal-title">🏮 三國點將台</h2>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="wood-plaque">🐯 虎符 ${st.tallies}</span>
            <button class="close-x-btn" id="modal-close-x">×</button>
          </div>
        </div>

        ${pullsHtml}

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">
          <button class="primary-btn" id="btn-pull-1" ${st.tallies < 1 ? 'disabled' : ''}>🏮 單次點將（1 虎符）</button>
          <button class="primary-btn gold" id="btn-pull-5" ${st.tallies < 5 ? 'disabled' : ''}>🔥 五連點將・必得名將（5 虎符）</button>
        </div>

        <div class="section-title">🎁 三分天下星級寶箱（總星數：★${totalStars}）</div>
        <div class="panel-grid-4">
          ${milestones
            .map((m) => {
              const claimed = st.claimedChestMilestones.includes(m.stars);
              const ready = totalStars >= m.stars && !claimed;
              return `<button class="wood-btn ${ready ? 'active' : ''}" data-chest-stars="${m.stars}" data-chest-merit="${m.merit}" data-chest-tallies="${m.tallies}" ${ready ? '' : 'disabled'}>${claimed ? `✓ ${m.stars}★已領` : `★${m.stars} 領${m.tallies}符`}</button>`;
            })
            .join('')}
        </div>

        <div class="section-title">名將圖鑑（UR 呂布全陣營通用！）</div>
        <div class="panel-grid-4">${rosterHtml}</div>
      `;

      this.worldModalCardEl.querySelector('#modal-close-x')?.addEventListener('click', () => this.closeWorldModal());
      this.worldModalCardEl.querySelector('#btn-pull-1')?.addEventListener('click', () => {
        const res = this.store.pullGacha(1);
        if (res) {
          this.lastGachaPulls = res;
          this.sound.playGachaBell();
          this.renderWorldModal();
        }
      });
      this.worldModalCardEl.querySelector('#btn-pull-5')?.addEventListener('click', () => {
        const res = this.store.pullGacha(5);
        if (res) {
          this.lastGachaPulls = res;
          this.sound.playVictory();
          this.renderWorldModal();
        }
      });
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-chest-stars]').forEach((b) => {
        b.addEventListener('click', () => {
          if (this.store.claimStarChest(Number(b.dataset.chestStars), Number(b.dataset.chestMerit), Number(b.dataset.chestTallies))) {
            this.sound.playVictory();
          }
        });
      });
      return;
    }

    if (this.activeModal === 'loadout') {
      const f = st.activeFaction;
      const equipped = st.equippedHeroes[f];
      const activeBonds = getActiveHeroBonds(equipped);
      const eqTactics = st.equippedTactics;

      const stratCards = STRATEGIST_LIST.map((tid) => {
        const td = TACTICS[tid];
        const unlocked = st.unlockedTactics.includes(tid);
        const inSlot = eqTactics[0] === tid ? 1 : eqTactics[1] === tid ? 2 : 0;
        return `
          <div class="sub-card ${inSlot ? 'active-choice' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <strong style="color:#fef08a;font-size:13.5px;">${td.icon} ${td.name}</strong>
              <span style="font-size:10.5px;color:#86efac;">${td.strategist}</span>
            </div>
            <div style="font-size:11px;color:#fde047;">被動【${td.passiveTitle}】：${td.passiveDesc}</div>
            <div style="font-size:11px;color:var(--text-muted);line-height:1.35;">${td.description}</div>
            ${
              unlocked
                ? `<div style="display:flex;gap:5px;margin-top:auto;">
                    <button class="wood-btn ${inSlot === 1 ? 'active' : ''}" style="flex:1;font-size:11px;" data-equip-tactic="${tid}" data-tslot="0">${inSlot === 1 ? '✓ 錦囊位 1' : '配至位 1'}</button>
                    <button class="wood-btn ${inSlot === 2 ? 'active' : ''}" style="flex:1;font-size:11px;" data-equip-tactic="${tid}" data-tslot="1">${inSlot === 2 ? '✓ 錦囊位 2' : '配至位 2'}</button>
                  </div>`
                : `<button class="wood-btn" style="margin-top:auto;" data-unlock-tactic="${tid}" ${st.merit < td.costMerit ? 'disabled' : ''}>解鎖智將 (${td.costMerit} 軍功)</button>`
            }
          </div>
        `;
      }).join('');

      const fTabs = FACTIONS.map(
        (fi) => `<button class="wood-btn ${fi.id === f ? 'active' : ''}" data-loadout-faction="${fi.id}">${fi.name}武將</button>`
      ).join('');

      const activeBondBannerHtml =
        activeBonds.length > 0
          ? `<div class="bond-banner">
              ${activeBonds
                .map(
                  (b) =>
                    `<span class="bond-pill" style="--bond-color:${b.color}">${b.icon} 已激活羈絆【${b.name}】：${b.summary}</span>`
                )
                .join('')}
            </div>`
          : `<div style="font-size:11px;color:#cbd5e1;margin-bottom:8px;">💡 搭配指定名將可激活強力【三國羈絆】！</div>`;

      const bondLegendHtml = HERO_BONDS.map((b) => {
        const isActive = activeBonds.some((ab) => ab.id === b.id);
        const pairNames = b.anySecondHero
          ? `${UNITS[b.heroes[0]].name}＋任意武將`
          : b.heroes.map((h) => UNITS[h].name).join('＋');
        return `<span class="bond-pill" style="--bond-color:${isActive ? b.color : 'rgba(217,164,65,0.35)'};opacity:${isActive ? '1' : '0.72'}" title="${b.summary}">${b.icon} ${b.name}（${pairNames}）</span>`;
      }).join('');

      const heroCards = PLAYABLE_HERO_LIST.map((h) => {
        const def = UNITS[h];
        const stars = st.ownedHeroes[h] ?? 0;
        const owned = stars > 0;
        const inSlot = equipped[0] === h ? 1 : equipped[1] === h ? 2 : 0;
        return `
          <div class="sub-card ${inSlot ? 'active-choice' : ''}" style="${owned ? '' : 'opacity:0.52'}">
            <div class="sub-card-head">
              <img class="mini-avatar" src="${SPRITE_DATA_URLS[`portrait_${h}` as SpriteKey]}" />
              <div style="flex:1">
                <div style="display:flex;align-items:center;gap:5px;">
                  <strong style="color:#fef08a;">${def.name}</strong>
                  <span class="rarity-tag ${def.rarity ?? 'SR'}">${def.rarity ?? 'SR'}</span>
                  <span style="color:#facc15;font-size:11px;">${owned ? `★${stars}` : '未招募'}</span>
                </div>
                <div style="font-size:10.5px;color:#86efac;">無雙：${def.ultimateName}</div>
              </div>
            </div>
            <div style="font-size:11px;color:var(--text-muted);line-height:1.35;">${def.ultimateDesc}</div>
            ${
              owned
                ? `<div style="display:flex;gap:5px;margin-top:auto;">
                    <button class="wood-btn ${inSlot === 1 ? 'active' : ''}" style="flex:1;font-size:11px;" data-equip-hero="${h}" data-slot="0">${inSlot === 1 ? '✓ 主將位' : '設為主將'}</button>
                    <button class="wood-btn ${inSlot === 2 ? 'active' : ''}" style="flex:1;font-size:11px;" data-equip-hero="${h}" data-slot="1">${inSlot === 2 ? '✓ 副將位' : '設為副將'}</button>
                  </div>`
                : `<div style="font-size:11px;color:#fca5a5;text-align:center;">請前往【點將台】招募解鎖</div>`
            }
          </div>
        `;
      }).join('');

      this.worldModalCardEl.innerHTML = `
        <div class="modal-header">
          <div>
            <div class="modal-kicker">智將被動光環＋名將羈絆＋奇謀 Combo（試下 ⛓鐵索連環 ＋ 🔥火計連營！）</div>
            <h2 class="modal-title">🛡 武將羈絆與智將出征編隊</h2>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="wood-plaque">🏅 軍功 ${st.merit}</span>
            <button class="close-x-btn" id="modal-close-x">×</button>
          </div>
        </div>
        <div class="section-title">📜 智將奇謀配置（帶 2 位智將上陣，享雙被動光環！）</div>
        <div class="panel-grid-2">${stratCards}</div>
        <div class="section-title">⚔ 各國出戰武將配置與三國名將羈絆</div>
        <div style="display:flex;gap:6px;margin-bottom:8px;">${fTabs}</div>
        ${activeBondBannerHtml}
        <div class="bond-banner" style="margin-bottom:8px;">${bondLegendHtml}</div>
        <div class="panel-grid-2">${heroCards}</div>
      `;

      this.worldModalCardEl.querySelector('#modal-close-x')?.addEventListener('click', () => this.closeWorldModal());
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-unlock-tactic]').forEach((b) => {
        b.addEventListener('click', () => {
          if (this.store.unlockTactic(b.dataset.unlockTactic as TacticId)) {
            this.sound.playGachaBell();
            this.renderWorldModal();
          }
        });
      });
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-equip-tactic]').forEach((b) => {
        b.addEventListener('click', () => {
          this.store.equipTactic(Number(b.dataset.tslot) as 0 | 1, b.dataset.equipTactic as TacticId);
          this.sound.playDeploy(false);
          this.renderWorldModal();
        });
      });
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-loadout-faction]').forEach((b) => {
        b.addEventListener('click', () => {
          this.store.setActiveFaction(b.dataset.loadoutFaction as FactionId);
          this.renderWorldModal();
        });
      });
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-equip-hero]').forEach((b) => {
        b.addEventListener('click', () => {
          this.store.equipHero(f, Number(b.dataset.slot) as 0 | 1, b.dataset.equipHero as HeroKind);
          this.sound.playDeploy(false);
          this.renderWorldModal();
        });
      });
      return;
    }

    if (this.activeModal === 'unify_pick') {
      const done = this.store.isThreeKingdomsAchieved();
      const p1Count = this.store.getPhase1ClearedCount();
      this.worldModalCardEl.innerHTML = `
        <div class="modal-header">
          <div>
            <div class="modal-kicker">第二階段終局篇章</div>
            <h2 class="modal-title">👑 一統天下・終極三選一</h2>
          </div>
          <button class="close-x-btn" id="modal-close-x">×</button>
        </div>
        <p class="modal-desc">
          ${
            done
              ? '恭喜主公達成【三分天下】！請選擇最終陣營，攻破其餘兩國皇城，成就【一統天下】！'
              : `須先完成魏、蜀、吳三陣營全部 9 關達成【三分天下】，方可開啟最終章【一統天下】！<br/><strong style="color:#fde047">當前進度：${p1Count} / 9 關（蜀 ${this.store.getFactionClearedCount('shu')}/3・魏 ${this.store.getFactionClearedCount('wei')}/3・吳 ${this.store.getFactionClearedCount('wu')}/3）</strong>`
          }
        </p>
        <div class="panel-grid-3">
          ${FACTIONS.map(
            (fi) => `
              <div class="sub-card ${st.unificationFaction === fi.id ? 'active-choice' : ''}" style="text-align:center;">
                <div style="font-size:18px;font-weight:900;color:${fi.accentColor}">${fi.name}</div>
                <div style="font-size:11.5px;color:var(--text-muted);">${fi.title}</div>
                <button class="primary-btn ${fi.id === 'wei' ? '' : 'gold'}" style="margin-top:6px;padding:8px;" data-pick-unifier="${fi.id}" ${done ? '' : 'disabled'}>
                  ${st.unificationFaction === fi.id ? '✓ 當前主導陣營' : done ? `選${fi.name}一統天下` : '未解鎖'}
                </button>
              </div>
            `
          ).join('')}
        </div>
      `;

      this.worldModalCardEl.querySelector('#modal-close-x')?.addEventListener('click', () => this.closeWorldModal());
      this.worldModalCardEl.querySelectorAll<HTMLButtonElement>('[data-pick-unifier]').forEach((b) => {
        b.addEventListener('click', () => {
          if (this.store.chooseUnificationFaction(b.dataset.pickUnifier as FactionId)) {
            this.sound.playVictory();
            this.closeWorldModal();
          }
        });
      });
    }
  }

  /* =========================================================
     BATTLE SCREEN LAUNCH & LIVE SYNC
     ========================================================= */
  private launchBattle(stage: StageDefinition): void {
    this.closeWorldModal();
    this.selectedStage = stage;
    this.mode = 'battle';
    this.battleRewardClaimed = false;
    this.lastRewardSummary = null;
    this.renderedDecreeKey = '';

    // v3.1: Always enter Full-Bleed Fullscreen Landscape when launching a stage!
    this.orientationMode = 'landscape';
    this.renderer?.setOrientationMode('landscape');
    this.renderer?.resetCamera();
    this.shellEl.classList.remove('force-portrait');
    this.orientBtnEl.textContent = '螢幕:橫屏';
    this.orientBtnEl.classList.add('active');
    this.syncZoomUI();
    this.enterFullscreenLandscape();

    this.worldScreenEl.classList.add('hidden');
    this.battleScreenEl.classList.remove('hidden');
    this.pauseOverlayEl.classList.add('hidden');
    this.decreeOverlayEl.classList.add('hidden');
    this.resultOverlayEl.classList.add('hidden');

    const titleEl = this.root.querySelector('#pause-stage-title');
    if (titleEl) titleEl.textContent = `《${stage.title}》`;

    const loadout = this.store.computeLoadoutModifiers(stage.faction);
    this.engine = new GameEngine(
      stage,
      this.sound,
      (snap) => {
        if (this.mode === 'battle') this.syncBattleUI(snap);
      },
      loadout
    );

    this.buildBattleDockMedals(stage, loadout.equippedHeroes, loadout.equippedTactics);
    this.sound.unlockAndStartBgm('battle');
    this.engine.startBattle();
    this.syncBattleUI(this.engine.getSnapshot());
  }

  private returnToWorldMap(): void {
    this.mode = 'world';
    this.engine = null;
    this.sound.setBattleIntense(false);
    this.sound.setBgmMode('world');
    this.battleScreenEl.classList.add('hidden');
    this.worldScreenEl.classList.remove('hidden');
    this.renderWorldScreen();
  }

  private buildBattleDockMedals(
    stage: StageDefinition,
    heroes: [HeroKind, HeroKind],
    tactics: [TacticId, TacticId]
  ): void {
    this.medalsStripEl.innerHTML = '';
    this.unitButtons.clear();
    this.tacticButtons.clear();

    const st = this.store.state;

    for (const kind of stage.availableUnits) {
      const def = UNITS[kind];
      const portraitUrl = SPRITE_DATA_URLS[`portrait_${kind}` as SpriteKey];
      const activeBranch = st.troopBranches[kind];
      const branchSpec = activeBranch ? TROOP_TECH[kind].branches[activeBranch] : null;
      const displayName = branchSpec ? branchSpec.name.slice(0, 2) : def.name;
      const btn = document.createElement('button');
      btn.className = 'medal-btn';
      btn.title = branchSpec ? `${branchSpec.icon} ${branchSpec.name}：${branchSpec.desc}` : def.description;
      btn.innerHTML = `
        <div class="portrait-ring" style="background:radial-gradient(circle at 35% 30%, ${def.accentColor}55, ${def.color} 88%)">
          <img class="portrait-img" src="${portraitUrl}" alt="${def.name}" draggable="false" />
          <span class="corner-badge">${branchSpec ? branchSpec.icon : `×${def.squadSize}`}</span>
        </div>
        <div class="medal-caption">${displayName} <span class="medal-cost">${def.cost}</span></div>
      `;
      btn.addEventListener('click', () => this.engine?.onUnitCardClicked(kind));
      btn.addEventListener('dblclick', () => this.engine?.quickDeployUnit(kind));
      this.medalsStripEl.appendChild(btn);
      this.unitButtons.set(kind, btn);
    }

    const divSiege = document.createElement('div');
    divSiege.className = 'dock-divider';
    this.medalsStripEl.appendChild(divSiege);

    for (const siegeKind of SIEGE_LIST) {
      const def = UNITS[siegeKind];
      const portraitUrl = SPRITE_DATA_URLS[`portrait_${siegeKind}` as SpriteKey];
      const btn = document.createElement('button');
      btn.className = 'medal-btn siege-medal-btn';
      btn.title = def.description;
      btn.innerHTML = `
        <div class="siege-ring">
          <img class="portrait-img" style="width:38px;height:38px;border-radius:8px;" src="${portraitUrl}" alt="${def.name}" />
          <span class="corner-badge" style="background:#78350f;border-color:#fde047;color:#fef08a;">攻城</span>
        </div>
        <div class="medal-caption">${def.name} <span class="medal-cost">${def.cost}</span></div>
      `;
      btn.addEventListener('click', () => this.engine?.onUnitCardClicked(siegeKind));
      btn.addEventListener('dblclick', () => this.engine?.quickDeployUnit(siegeKind));
      this.medalsStripEl.appendChild(btn);
      this.unitButtons.set(siegeKind, btn);
    }

    const div1 = document.createElement('div');
    div1.className = 'dock-divider';
    this.medalsStripEl.appendChild(div1);

    for (const heroKind of heroes) {
      const def = UNITS[heroKind];
      const portraitUrl = SPRITE_DATA_URLS[`portrait_${heroKind}` as SpriteKey];
      const stars = st.ownedHeroes[heroKind] ?? 1;
      const btn = document.createElement('button');
      btn.className = 'medal-btn hero-medal-btn';
      btn.innerHTML = `
        <div class="portrait-ring" style="background:radial-gradient(circle at 35% 30%, ${def.accentColor}66, ${def.color} 88%)">
          <img class="portrait-img" src="${portraitUrl}" alt="${def.name}" draggable="false" />
          <span class="star-corner">★${stars}</span>
        </div>
        <div class="medal-caption"><span data-role="hero-label">${def.name}</span> <span class="medal-cost" data-role="hero-meta">${def.cost}</span></div>
      `;
      btn.addEventListener('click', () => this.engine?.onUnitCardClicked(heroKind));
      this.medalsStripEl.appendChild(btn);
      this.unitButtons.set(heroKind, btn);
    }

    const div2 = document.createElement('div');
    div2.className = 'dock-divider';
    this.medalsStripEl.appendChild(div2);

    // 2 Equipped Strategist Tactics (painted scroll images for fire/rally + glowing rune emblems for chain/thunder/frost!)
    for (const tacticId of tactics) {
      const def = TACTICS[tacticId];
      const btn = document.createElement('button');
      btn.className = 'medal-btn tactic-medal-btn';
      const innerArt =
        tacticId === 'fire' || tacticId === 'rally'
          ? `<img class="scroll-img" src="${SPRITE_DATA_URLS[tacticId === 'fire' ? 'tactic_fire' : 'tactic_rally']}" alt="${def.name}" draggable="false" />`
          : `<span class="scroll-glyph">${def.icon}</span>`;
      btn.innerHTML = `
        <div class="scroll-ring ${tacticId}">${innerArt}</div>
        <div class="medal-caption">${def.name}</div>
      `;
      btn.addEventListener('click', () => this.engine?.armTactic(tacticId));
      this.medalsStripEl.appendChild(btn);
      this.tacticButtons.set(tacticId, btn);
    }
  }

  private syncBattleUI(snap: GameSnapshot): void {
    if (!this.engine) return;
    this.supplyEl.textContent = `${snap.supply} (+${snap.supplyRate})`;
    this.playerCampEl.textContent = String(snap.playerCampHp);
    this.playerCampPlaqueEl.classList.toggle('danger', snap.playerCampHp < snap.playerCampMaxHp * 0.45);

    this.moraleEl.textContent = snap.moraleHigh ? `高昂 ${snap.morale}` : String(snap.morale);
    this.moralePlaqueEl.classList.toggle('morale-high', snap.moraleHigh);

    const mins = Math.floor(snap.timeRemaining / 60);
    const secs = snap.timeRemaining % 60;
    this.timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.timerPlaqueEl.classList.toggle('danger', snap.timeRemaining <= 35);

    const ePct = Math.max(0, Math.min(100, (snap.enemyCampHp / snap.enemyCampMaxHp) * 100));
    this.enemyCampFillEl.style.width = `${ePct}%`;
    this.enemyCampEl.textContent = `敵營 ${Math.round(ePct)}% (${snap.enemyCampHp})`;

    // v4.0 Difficulty + Terrain Archetype Pill
    const diffCfg = DIFFICULTIES[snap.difficulty];
    this.terrainBadgeEl.textContent = `${diffCfg.badge}・${snap.terrainLabel.split('（')[0]}`;
    this.terrainBadgeEl.className = `hud-terrain-pill ${snap.difficulty}`;

    // v4.0 Active Hero Bonds Pill
    if (snap.activeBonds.length > 0) {
      this.bondBadgeEl.textContent = snap.activeBonds.map((b) => `${b.icon}${b.name}`).join('・');
      this.bondBadgeEl.title = snap.activeBonds.map((b) => `${b.name}：${b.summary}`).join('\n');
      this.bondBadgeEl.classList.remove('hidden');
    } else {
      this.bondBadgeEl.classList.add('hidden');
    }

    // v4.0 Enemy Beacon Countdown / Fortress Outer Gate Pill
    if (snap.beaconCountdown !== null) {
      this.beaconBadgeEl.textContent = `🔥 烽火援軍 ${snap.beaconCountdown}s`;
      this.beaconBadgeEl.classList.remove('hidden');
    } else if (snap.outerGateHp > 0) {
      this.beaconBadgeEl.textContent = `🏯 外城巨門 ${snap.outerGateHp}/${snap.outerGateMaxHp}`;
      this.beaconBadgeEl.classList.remove('hidden');
    } else {
      this.beaconBadgeEl.classList.add('hidden');
    }

    // Capture Point(s) summary pill
    const fShort = getFactionInfo(this.engine.stage.faction).shortName;
    if (snap.capturePointsSummary.length >= 2) {
      const pCount = snap.capturePointsSummary.filter((c) => c.owner === 'player').length;
      const eCount = snap.capturePointsSummary.filter((c) => c.owner === 'enemy').length;
      this.captureBadgeEl.textContent = `⚑ 雙糧倉：${fShort}${pCount} / 敵${eCount}`;
      this.captureBadgeEl.className = pCount === 2 ? 'shield-pill locked-shu' : pCount > 0 ? 'shield-pill captured-shu' : eCount > 0 ? 'shield-pill broken' : 'shield-pill';
    } else {
      if (snap.captureOwner === 'player') {
        if (snap.captureLockRemaining > 0) {
          this.captureBadgeEl.textContent = `🛡 糧倉:${fShort}保護 ${snap.captureLockRemaining}s`;
          this.captureBadgeEl.className = 'shield-pill locked-shu';
        } else {
          this.captureBadgeEl.textContent = `★ 糧倉:${fShort}軍 (+4.5/s)`;
          this.captureBadgeEl.className = 'shield-pill captured-shu';
        }
      } else if (snap.captureOwner === 'enemy') {
        if (snap.captureLockRemaining > 0) {
          this.captureBadgeEl.textContent = `🛡 糧倉:敵保護 ${snap.captureLockRemaining}s`;
          this.captureBadgeEl.className = 'shield-pill locked-enemy';
        } else {
          this.captureBadgeEl.textContent = '⚠ 糧倉:敵佔';
          this.captureBadgeEl.className = 'shield-pill broken';
        }
      } else {
        this.captureBadgeEl.textContent = `⚑ ${this.engine.stage.capturePoint.name}:中立`;
        this.captureBadgeEl.className = 'shield-pill';
      }
    }

    // East Wind pill (Chibi / Finale)
    const hasWind = this.engine.stage.gimmick === 'chibi_east_wind' || this.engine.stage.gimmick === 'finale_imperial';
    this.windBadgeEl.classList.toggle('hidden', !hasWind);
    if (hasWind) {
      this.windBadgeEl.textContent = snap.eastWindActive
        ? `🌬 東風起 (${snap.eastWindTimer}s・火攻強化)`
        : `🍃 江風平緩 (${snap.eastWindTimer}s)`;
      this.windBadgeEl.classList.toggle('calm', !snap.eastWindActive);
    }

    // Smart Enemy Commander AI Stance Pill
    if (snap.enemyTelegraphCount > 0) {
      this.aiStanceBadgeEl.textContent = `⚠ 敵計預警！快避紅圈`;
      this.aiStanceBadgeEl.className = 'ai-stance-pill alert';
    } else if (snap.enemyCampShieldRemaining > 0) {
      this.aiStanceBadgeEl.textContent = `🌋 背水一戰・鐵門護陣 ${snap.enemyCampShieldRemaining}s`;
      this.aiStanceBadgeEl.className = 'ai-stance-pill desperation';
    } else if (snap.enemyDesperationActive) {
      this.aiStanceBadgeEl.textContent = `🌋 敵帥: ${snap.enemyAiStance}`;
      this.aiStanceBadgeEl.className = 'ai-stance-pill desperation';
    } else {
      this.aiStanceBadgeEl.textContent = `🧠 敵帥: ${snap.enemyAiStance}`;
      this.aiStanceBadgeEl.className = 'ai-stance-pill';
    }

    // Event Toast Banner
    if (snap.activeEventBanner) {
      this.eventToastEl.textContent = snap.activeEventBanner;
      this.eventToastEl.classList.remove('hidden');
    } else {
      this.eventToastEl.classList.add('hidden');
    }

    this.speedBtnEl.textContent = `${snap.speedMultiplier}×`;
    this.speedBtnEl.classList.toggle('active', snap.speedMultiplier > 1);

    for (const [kind, btn] of this.unitButtons.entries()) {
      const def = UNITS[kind];
      const ringEl = btn.querySelector('.portrait-ring, .siege-ring')!;
      ringEl.querySelector('.medal-cd-mask')?.remove();
      const isArmed = snap.armedDeployKind === kind;
      btn.classList.toggle('deploy-armed', isArmed);

      if (def.isHero) {
        const alive = Boolean(snap.heroAlive[kind]);
        const metaEl = btn.querySelector('[data-role="hero-meta"]')!;
        if (alive) {
          const isFocused = snap.focusedHeroKind === kind;
          const ultCd = snap.heroUltCooldowns[kind] ?? 0;
          const ultReady = ultCd <= 0 || (isFocused && (snap.heroControl?.rage ?? 0) >= 100);
          metaEl.textContent = ultReady ? '⚡無雙' : isFocused ? '👑親控' : `${Math.ceil(ultCd)}s`;
          btn.classList.toggle('hero-ult-ready', ultReady);
          btn.disabled = snap.status !== 'playing';
          if (!ultReady && ultCd > 0) {
            const m = document.createElement('div');
            m.className = 'medal-cd-mask';
            m.textContent = `${Math.ceil(ultCd)}s`;
            ringEl.appendChild(m);
          }
        } else {
          const cd = snap.unitCooldowns[kind] ?? 0;
          metaEl.textContent = isArmed ? '落兵' : String(def.cost);
          btn.classList.remove('hero-ult-ready');
          btn.disabled = cd > 0 || snap.supply < def.cost || snap.status !== 'playing';
          if (cd > 0) {
            const m = document.createElement('div');
            m.className = 'medal-cd-mask';
            m.textContent = `${Math.ceil(cd)}s`;
            ringEl.appendChild(m);
          }
        }
      } else {
        const cd = snap.unitCooldowns[kind] ?? 0;
        btn.disabled = cd > 0 || snap.supply < def.cost || snap.status !== 'playing';
        if (cd > 0.05) {
          const m = document.createElement('div');
          m.className = 'medal-cd-mask';
          m.textContent = `${cd.toFixed(1)}s`;
          ringEl.appendChild(m);
        }
      }
    }

    for (const [tacticId, btn] of this.tacticButtons.entries()) {
      const ringEl = btn.querySelector('.scroll-ring')!;
      ringEl.querySelector('.medal-cd-mask')?.remove();
      const cd = snap.tacticCooldowns[tacticId] ?? 0;
      btn.classList.toggle('tactic-armed', snap.armedTactic === tacticId);
      btn.disabled = cd > 0 || snap.status !== 'playing';
      if (cd > 0.05) {
        const m = document.createElement('div');
        m.className = 'medal-cd-mask';
        m.textContent = `${Math.ceil(cd)}s`;
        ringEl.appendChild(m);
      }
    }

    // === v3.0 / v4.0 HERO ACTIVE CONTROL & 一騎討 DUEL STRIP ===
    this.renderHeroControlStrip(snap);

    // === v3.0 FORWARD BUILD PAD POPOVER MENU ===
    this.renderBuildPadPopover(snap);

    this.pauseOverlayEl.classList.toggle('hidden', snap.status !== 'paused');

    // Roguelike 3-Choice Mid-Battle Decree Overlay!
    if (snap.status === 'decree' && snap.pendingDecrees && snap.pendingDecrees.length > 0) {
      const key = snap.pendingDecrees.join(',');
      if (key !== this.renderedDecreeKey) {
        this.renderedDecreeKey = key;
        this.renderDecreeModal(snap.pendingDecrees);
      }
      this.decreeOverlayEl.classList.remove('hidden');
    } else {
      this.renderedDecreeKey = '';
      this.decreeOverlayEl.classList.add('hidden');
    }

    if (snap.status === 'victory' || snap.status === 'defeat') {
      if (snap.status === 'victory' && !this.battleRewardClaimed) {
        this.battleRewardClaimed = true;
        this.lastRewardSummary = this.store.recordStageVictory(this.engine.stage, snap.stats.stars, snap.difficulty);
      }
      this.renderResultModal(snap);
      this.resultOverlayEl.classList.remove('hidden');
    } else {
      this.resultOverlayEl.classList.add('hidden');
    }
  }

  private renderHeroControlStrip(snap: GameSnapshot): void {
    const hc = snap.heroControl;
    if (!hc || snap.status !== 'playing') {
      this.heroControlStripEl.classList.add('hidden');
      this.lastHeroStripKey = '';
      return;
    }
    this.heroControlStripEl.classList.remove('hidden');
    const inActiveDuel = hc.duelRemaining > 0;
    const key = [
      hc.kind,
      Math.floor(hc.hp / 20),
      Math.floor(hc.shieldHp / 20),
      Math.floor(hc.rage / 5),
      hc.dashCd > 0 ? Math.ceil(hc.dashCd) : 0,
      hc.ultReady ? 'R' : hc.ultCd,
      hc.stance,
      hc.inDuel ? 'D' : '',
      hc.canChallengeDuel ? `C:${hc.duelOpponentName ?? ''}` : '',
      inActiveDuel ? `AD:${Math.ceil(hc.duelRemaining)}:${Math.round(hc.duelMomentum)}:${hc.duelClashWindow ? 1 : 0}` : '',
      snap.armedHeroAction ?? '',
    ].join('|');
    if (key === this.lastHeroStripKey) return;
    this.lastHeroStripKey = key;

    const portraitUrl = SPRITE_DATA_URLS[`portrait_${hc.kind}` as SpriteKey];

    // v4.0 Active「一騎討」1v1 Hero Duel Bar!
    if (inActiveDuel) {
      const momPct = Math.max(0, Math.min(100, Math.round(hc.duelMomentum)));
      this.heroControlStripEl.innerHTML = `
        <div class="duel-strip-wrap">
          <div class="hero-ctrl-id">
            <img class="hero-ctrl-avatar" src="${portraitUrl}" alt="${hc.name}" draggable="false" />
            <div class="duel-gauge-box">
              <div class="duel-gauge-title">
                <span>⚔ 一騎討 vs ${hc.duelOpponentName ?? '敵將'}</span>
                <span>${Math.ceil(hc.duelRemaining)}s・氣勢 ${momPct}%</span>
              </div>
              <div class="duel-gauge-track">
                <div class="duel-gauge-fill" style="width:${momPct}%"></div>
              </div>
            </div>
          </div>
          <button class="duel-clash-btn ${hc.duelClashWindow ? 'flash' : ''}" id="btn-duel-clash">
            ${hc.duelClashWindow ? '⚡ 破招斬擊！(空白鍵！)' : '⚔ 連擊壓制 (空白鍵)'}
          </button>
        </div>
      `;
      this.heroControlStripEl.querySelector('#btn-duel-clash')?.addEventListener('click', () => {
        this.engine?.triggerDuelClash();
      });
      return;
    }

    const dashReady = hc.dashCd <= 0;
    const isDashArmed = snap.armedHeroAction === 'dash';
    const isUltArmed = snap.armedHeroAction === 'ult';

    this.heroControlStripEl.innerHTML = `
      <div class="hero-ctrl-id">
        <img class="hero-ctrl-avatar" src="${portraitUrl}" alt="${hc.name}" draggable="false" />
        <div class="hero-ctrl-meta">
          <div class="hero-ctrl-name">
            👑 ${hc.name}
            ${hc.inDuel ? '<span style="color:#f87171;font-size:10px;">⚔鬥將</span>' : ''}
            ${hc.shieldHp > 0 ? `<span style="color:#38bdf8;font-size:10px;">🛡${hc.shieldHp}</span>` : ''}
          </div>
          <div class="hero-rage-track" title="無雙怒氣 ${hc.rage}%">
            <div class="hero-rage-fill" style="width:${Math.min(100, hc.rage)}%"></div>
          </div>
        </div>
      </div>

      ${
        hc.canChallengeDuel
          ? `<button class="hero-action-btn duel" id="btn-hero-duel" title="向敵方名將發起 1v1「一騎討」！勝者獲 +120 糧草與震懾全軍">
              ⚔ 單挑 ${hc.duelOpponentName ?? '敵將'}！
            </button>`
          : ''
      }

      <button class="hero-action-btn ${isDashArmed ? 'armed' : ''}" id="btn-hero-dash" ${dashReady ? '' : 'disabled'} title="瞬步突進閃避紅圈並斬擊路徑敵人（快捷鍵 Space）">
        💨 ${dashReady ? (isDashArmed ? '點方向突進!' : '突進閃避') : `突進 ${Math.ceil(hc.dashCd)}s`}
      </button>

      <button class="hero-action-btn ult ${isUltArmed ? 'armed' : ''}" id="btn-hero-ult" ${hc.ultReady ? '' : 'disabled'} title="施放專屬無雙奧義（怒氣 100% 亦可即時爆發）">
        ⚡ ${hc.ultReady ? (isUltArmed ? '點目標施放!' : hc.ultName) : `無雙 ${hc.ultCd}s`}
      </button>

      <div class="hero-stance-group" title="切換武將戰術姿態">
        <button class="stance-btn ${hc.stance === 'assault' ? 'active' : ''}" data-stance="assault">⚔突陣</button>
        <button class="stance-btn ${hc.stance === 'escort' ? 'active' : ''}" data-stance="escort">🛡護車</button>
        <button class="stance-btn ${hc.stance === 'hold' ? 'active' : ''}" data-stance="hold">✋駐守</button>
      </div>
    `;

    this.heroControlStripEl.querySelector('#btn-hero-duel')?.addEventListener('click', () => {
      this.engine?.startHeroDuel();
    });
    this.heroControlStripEl.querySelector('#btn-hero-dash')?.addEventListener('click', () => {
      this.engine?.armHeroAction('dash');
    });
    this.heroControlStripEl.querySelector('#btn-hero-ult')?.addEventListener('click', () => {
      this.engine?.armHeroAction('ult');
    });
    this.heroControlStripEl.querySelectorAll<HTMLButtonElement>('[data-stance]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = btn.dataset.stance as HeroStance;
        this.engine?.setFocusedHeroStance(st);
      });
    });
  }

  private renderBuildPadPopover(snap: GameSnapshot): void {
    const padId = snap.selectedBuildPadId;
    const pad = padId ? snap.buildPads.find((p) => p.id === padId) : null;
    if (!pad || snap.status !== 'playing') {
      this.buildPadPopoverEl.classList.add('hidden');
      this.lastBuildPadKey = '';
      return;
    }
    this.buildPadPopoverEl.classList.remove('hidden');
    const affordMask = OUTPOST_LIST.map((k) => (snap.supply >= OUTPOST_DEFS[k].cost ? '1' : '0')).join('');
    const upgAfford =
      pad.outpostKind && snap.supply >= OUTPOST_DEFS[pad.outpostKind].upgradeCost ? '1' : '0';
    const key = `${pad.id}|${pad.outpostKind ?? 'empty'}|${pad.level}|${affordMask}|${upgAfford}`;
    if (key === this.lastBuildPadKey) return;
    this.lastBuildPadKey = key;

    if (!pad.towerId || !pad.outpostKind) {
      this.buildPadPopoverEl.innerHTML = `
        <div class="build-pad-head">
          <div class="build-pad-title">🔨 【${pad.label}】選擇前線建造</div>
          <button class="close-x-btn" id="btn-close-pad" style="width:24px;height:24px;font-size:13px;">×</button>
        </div>
        <div class="build-pad-grid">
          ${OUTPOST_LIST.map((kind) => {
            const def = OUTPOST_DEFS[kind];
            const canBuy = snap.supply >= def.cost;
            const shortHints: Record<OutpostKind, string> = {
              arrow_tower: '高速連射・防偷襲',
              outpost_barracks: '定期免費自動出兵',
              catapult: '超遠程轟炸敵塔',
              outpost_medic: '範圍持續回血清火',
            };
            return `
              <button class="build-opt-btn" data-build-kind="${kind}" ${canBuy ? '' : 'disabled'} title="${def.desc}">
                <span style="font-size:20px;line-height:1;">${def.icon}</span>
                <span style="font-size:11.5px;font-weight:900;">${def.name}</span>
                <span style="font-size:10.5px;color:#fde047;font-weight:900;">${def.cost} 軍糧</span>
                <span style="font-size:9.5px;color:#dfd0b6;line-height:1.25;">${shortHints[kind]}</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
      this.buildPadPopoverEl.querySelector('#btn-close-pad')?.addEventListener('click', () => {
        this.engine?.selectBuildPad(null);
      });
      this.buildPadPopoverEl.querySelectorAll<HTMLButtonElement>('[data-build-kind]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.buildKind as OutpostKind;
          this.engine?.buildOutpostOnPad(pad.id, k);
        });
      });
    } else {
      const def = OUTPOST_DEFS[pad.outpostKind];
      const canUpg = pad.level === 1 && snap.supply >= def.upgradeCost;
      const refund = Math.round((def.cost + (pad.level === 2 ? def.upgradeCost : 0)) * 0.5);
      this.buildPadPopoverEl.innerHTML = `
        <div class="build-pad-head">
          <div class="build-pad-title">${def.icon} 【${pad.label}】${def.name} Lv.${pad.level}</div>
          <button class="close-x-btn" id="btn-close-pad" style="width:24px;height:24px;font-size:13px;">×</button>
        </div>
        <div style="font-size:11.5px;color:#e7dec8;margin-bottom:8px;">${pad.level === 1 ? def.lv2Desc : '★ 已升至滿級 Lv.2，戰力全開！'}</div>
        <div style="display:flex;gap:8px;">
          ${
            pad.level === 1
              ? `<button class="primary-btn gold" id="btn-pad-upgrade" style="padding:7px 10px;font-size:12.5px;" ${canUpg ? '' : 'disabled'}>⬆ 升級 Lv.2 (${def.upgradeCost} 軍糧)</button>`
              : ''
          }
          <button class="secondary-btn" id="btn-pad-demolish" style="margin-top:0;padding:7px 10px;font-size:12px;">🔨 拆除返還 (+${refund}糧)</button>
        </div>
      `;
      this.buildPadPopoverEl.querySelector('#btn-close-pad')?.addEventListener('click', () => {
        this.engine?.selectBuildPad(null);
      });
      this.buildPadPopoverEl.querySelector('#btn-pad-upgrade')?.addEventListener('click', () => {
        this.engine?.upgradeOutpostOnPad(pad.id);
      });
      this.buildPadPopoverEl.querySelector('#btn-pad-demolish')?.addEventListener('click', () => {
        this.engine?.demolishOutpostOnPad(pad.id);
      });
    }
  }

  private renderDecreeModal(choices: DecreeId[]): void {
    this.decreeCardEl.innerHTML = `
      <div class="modal-header">
        <div>
          <div class="modal-kicker">局內肉鴿構築・本局立即生效</div>
          <h2 class="modal-title">📜 軍師獻策：請頒佈一項軍令</h2>
        </div>
      </div>
      <div class="panel-grid-3">
        ${choices
          .map((id) => {
            const d = DECREES[id];
            return `
              <button class="decree-card-btn" data-choose-decree="${id}">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                  <span style="font-size:26px;">${d.icon}</span>
                  <span class="decree-tag">${d.tag}</span>
                </div>
                <div style="font-size:15px;font-weight:900;color:${d.color};">${d.name}</div>
                <div style="font-size:12px;color:#f3e8d2;line-height:1.45;">${d.description}</div>
              </button>
            `;
          })
          .join('')}
      </div>
    `;

    this.decreeCardEl.querySelectorAll<HTMLButtonElement>('[data-choose-decree]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine?.chooseDecree(b.dataset.chooseDecree as DecreeId);
      });
    });
  }

  private renderResultModal(snap: GameSnapshot): void {
    if (!this.engine) return;
    const stage = this.engine.stage;
    const isWin = snap.status === 'victory';
    const isCampFallen = snap.defeatReason === 'camp_fallen';
    const starsStr = isWin ? '★'.repeat(snap.stats.stars) + '☆'.repeat(3 - snap.stats.stars) : '☆☆☆';
    const reward = this.lastRewardSummary;
    const diffCfg = DIFFICULTIES[snap.difficulty];
    const threeKingdomsJustReady = isWin && this.store.isThreeKingdomsAchieved() && !this.store.state.unificationFaction;
    const unifiedDone = isWin && stage.isFinale && stage.finaleIndex === 2;

    this.resultCardEl.innerHTML = `
      <div class="modal-kicker" style="color:${diffCfg.color}">【${diffCfg.name}】・${unifiedDone ? '👑 大一統帝業告成！' : isWin ? '原野大捷！凱旋而歸' : isCampFallen ? '我方大營失守' : '戰局超時'}</div>
      <h2 class="modal-title">${unifiedDone ? `${getFactionInfo(stage.faction).name}・一統天下！` : isWin ? `攻破《${stage.title}》！` : '勝負乃兵家常事'}</h2>
      <div class="stars-row">${starsStr}</div>
      ${
        reward
          ? `<div class="sub-card active-choice" style="text-align:center;margin-bottom:10px;">
               <div style="font-weight:900;color:#fde047;">戰利品入庫（${diffCfg.badge}${reward.firstClear ? '・首次通關！' : ''}）</div>
               <div style="font-size:15px;font-weight:900;color:#bbf7d0;">🏅 +${reward.meritEarned} 軍功　｜　🐯 +${reward.talliesEarned} 虎符</div>
             </div>`
          : ''
      }
      ${
        threeKingdomsJustReady
          ? `<div class="sub-card" style="border-color:#fde047;text-align:center;margin-bottom:10px;">
               <strong style="color:#fde047;">🎉 魏、蜀、吳三國全破——達成【三分天下】！</strong>
               <div style="font-size:12px;">返回大地圖即可三選一開啟終局【一統天下】！</div>
             </div>`
          : ''
      }
      <div class="result-stats" style="grid-template-columns:repeat(4,minmax(0,1fr));">
        <div class="result-stat"><div class="val">${snap.stats.enemyHeroesDefeated}</div><div class="lbl">斬退敵將</div></div>
        <div class="result-stat"><div class="val">${snap.stats.duelsWon}</div><div class="lbl">一騎討勝場</div></div>
        <div class="result-stat"><div class="val">${snap.stats.combosTriggered}</div><div class="lbl">奇謀COMBO</div></div>
        <div class="result-stat"><div class="val">${snap.timeRemaining}s</div><div class="lbl">剩餘時間</div></div>
      </div>
      <button class="primary-btn gold" id="btn-res-world">🗺 返回大地圖（升級兵種／點將／智將）</button>
      <button class="secondary-btn" id="btn-res-replay">⚔ 再戰本關</button>
    `;

    this.resultCardEl.querySelector('#btn-res-world')?.addEventListener('click', () => this.returnToWorldMap());
    this.resultCardEl.querySelector('#btn-res-replay')?.addEventListener('click', () => {
      this.battleRewardClaimed = false;
      this.lastRewardSummary = null;
      this.renderedDecreeKey = '';
      this.engine?.reset(false);
    });
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (!this.lastFrameMs) this.lastFrameMs = nowMs;
      const dt = (nowMs - this.lastFrameMs) / 1000;
      this.lastFrameMs = nowMs;

      if (this.mode === 'battle' && this.engine && this.renderer) {
        this.engine.update(dt);
        this.renderer.render(this.engine, nowMs / 1000);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
