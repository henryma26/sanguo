import { AudioManager } from '../audio/AudioManager';
import { ResourceManager } from '../core/ResourceManager';
import { loadGameDataBundle, type GameDataBundle } from '../data/registry';
import { BattleStageView } from '../render/BattleStageView';
import { TowerDefenseSimulation } from '../simulation/TowerDefenseSimulation';
import type { SimulationSnapshot } from '../simulation/types';

export class GameApp {
  private readonly root: HTMLElement;
  private readonly data: GameDataBundle;
  private readonly resources = new ResourceManager();
  private readonly audio = new AudioManager();
  private readonly sim: TowerDefenseSimulation;
  private stageView!: BattleStageView;

  private goldEl!: HTMLElement;
  private livesPlaqueEl!: HTMLElement;
  private livesEl!: HTMLElement;
  private waveEl!: HTMLElement;
  private bossBarWrapEl!: HTMLElement;
  private bossNameEl!: HTMLElement;
  private bossHpTxtEl!: HTMLElement;
  private bossHpFillEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private popoverEl!: HTMLElement;
  private waveBtnEl!: HTMLButtonElement;
  private heroDockEl!: HTMLElement;
  private speedBtnEl!: HTMLButtonElement;
  private bgmBtnEl!: HTMLButtonElement;
  private pauseBtnEl!: HTMLButtonElement;
  private backendBtnEl!: HTMLButtonElement;
  private overlayEl!: HTMLElement;
  private modalEl!: HTMLElement;
  private cutinEl!: HTMLElement;
  private shellEl!: HTMLElement;
  private feverFillEl!: HTMLElement;
  private feverTxtEl!: HTMLElement;
  private fireBtnEl!: HTMLButtonElement;
  private inspireBtnEl!: HTMLButtonElement;
  private minimapEl: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private minimapDragging = false;

  private fireTargeting = false;
  private backendMode: 'cutout' | 'spritesheet' = 'cutout';
  private portraitUrls = new Map<string, string>();
  private lastPopoverKey = '';
  private lastDockKey = '';
  private lastResultKey = '';
  private lastFrameMs = 0;
  private cutinTimeoutId: number | null = null;
  private cutinFadeTimeoutId: number | null = null;
  private showHomeLobby = false;
  private lobbyStageId = 'stage1_shu_twilight';
  private lobbyHeroIds: string[] = [];

  constructor(root: HTMLElement) {
    this.root = root;
    this.data = loadGameDataBundle();
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const requestedStageId = params?.get('stage') ?? null;
    const playDirect = params?.get('play') === '1' || Boolean(requestedStageId && !params?.get('lobby'));
    this.showHomeLobby = !playDirect;

    const baseStage = (requestedStageId && this.data.stages.get(requestedStageId)) || this.data.defaultStage;
    this.lobbyStageId = baseStage.id;

    // Load saved hero squad (or URL ?heroes=...)
    const defaultSquad = ['guan_yu', 'zhang_fei', 'zhao_yun', 'huang_zhong', 'zhuge_liang', 'lu_bu', 'taishi_ci', 'sun_ce'];
    let savedSquad: string[] = [];
    const paramHeroes = params?.get('heroes');
    if (paramHeroes) {
      savedSquad = paramHeroes.split(',').filter((id) => this.data.characters.has(id));
    } else if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('sanguo_td_squad_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            savedSquad = parsed.filter((id): id is string => typeof id === 'string' && this.data.characters.has(id));
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    this.lobbyHeroIds = (savedSquad.length > 0 ? savedSquad : defaultSquad).filter((id) => this.data.characters.has(id)).slice(0, 8);
    if (this.lobbyHeroIds.length === 0) {
      this.lobbyHeroIds = baseStage.allowedHeroIds.slice(0, 8);
    }

    const stage =
      paramHeroes || (savedSquad.length > 0 && playDirect)
        ? { ...baseStage, allowedHeroIds: this.lobbyHeroIds }
        : baseStage;
    this.sim = new TowerDefenseSimulation(stage, this.data);
  }

  public async mount(): Promise<void> {
    if (this.showHomeLobby) {
      this.mountHomeLobby();
      return;
    }
    this.mountDom();
    this.audio.setBgmTrack(this.sim.stage.bgmPath, 0.42);

    this.sim.events.on('sfx', ({ id, volume }) => {
      this.audio.playSfx(id, volume ?? 1);
    });
    this.sim.events.on('ultimateCast', ({ hero, skill }) => {
      this.triggerUltimateCutin(
        hero.characterId,
        hero.def.name,
        hero.def.title,
        hero.def.rarity,
        skill.name,
        hero.def.visual.accentColor,
        hero.def.visual.portraitPath
      );
    });
    this.sim.events.on('snapshot', (snap) => {
      this.syncUi(snap);
    });

    const host = this.root.querySelector<HTMLElement>('#pixi-host')!;
    this.stageView = new BattleStageView(host, this.sim, this.resources);

    // Preload & cache stage hero UR portraits as Blob URLs so UI cards, dock & Cut-in render instantaneously
    const portraitPreloads = this.sim.stage.allowedHeroIds.map(async (cid) => {
      const p = this.data.characters.get(cid)?.visual.portraitPath;
      if (!p) return;
      try {
        const res = await fetch(`./${p}`);
        if (res.ok) {
          const blob = await res.blob();
          this.portraitUrls.set(cid, URL.createObjectURL(blob));
        }
      } catch {
        // fallback to direct path
      }
    });

    await Promise.all([this.stageView.init(), ...portraitPreloads]);

    // On grand tactical maps (e.g. Stage 6 2200x1240), start comfortably zoomed on the central pass so players can pan right away
    if (this.sim.stage.worldWidth > 1400) {
      this.stageView.zoomBy(1.55);
      this.stageView.focusWorldPoint(this.sim.stage.worldWidth * 0.54, this.sim.stage.worldHeight * 0.5);
    }

    this.bindMinimap();
    this.bindEvents();
    this.syncUi(this.sim.getSnapshot());
    this.startLoop();
  }

  private getPortraitSrc(characterId: string, fallbackPath?: string): string | null {
    const cached = this.portraitUrls.get(characterId);
    if (cached) return cached;
    return fallbackPath ? `./${fallbackPath}` : null;
  }

  private triggerUltimateCutin(
    characterId: string,
    heroName: string,
    _heroTitle: string,
    _rarity: string,
    skillName: string,
    accent: string,
    portraitPath?: string
  ): void {
    if (this.cutinTimeoutId !== null) {
      window.clearTimeout(this.cutinTimeoutId);
      this.cutinTimeoutId = null;
    }
    if (this.cutinFadeTimeoutId !== null) {
      window.clearTimeout(this.cutinFadeTimeoutId);
      this.cutinFadeTimeoutId = null;
    }
    const imgSrc = this.getPortraitSrc(characterId, portraitPath);
    this.cutinEl.style.setProperty('--cutin-accent', accent);
    this.cutinEl.innerHTML = `
      <div class="cutin-band">
        ${imgSrc ? `<img class="cutin-art" src="${imgSrc}" alt="${heroName}" />` : ''}
        <div class="cutin-skill">${skillName}</div>
      </div>
    `;
    this.cutinEl.classList.remove('hidden', 'fade-out', 'active');
    void this.cutinEl.offsetWidth;
    this.cutinEl.classList.add('active');
    this.cutinFadeTimeoutId = window.setTimeout(() => {
      this.cutinEl.classList.add('fade-out');
    }, 1150);
    this.cutinTimeoutId = window.setTimeout(() => {
      this.cutinEl.classList.add('hidden');
      this.cutinEl.classList.remove('active', 'fade-out');
    }, 1450);
  }

  private mountDom(): void {
    this.root.innerHTML = `
      <div class="td-shell">
        <div class="ambient-backdrop" aria-hidden="true" style="background-image: url('./${this.sim.stage.mapTexturePath}')"></div>
        <div id="pixi-host"></div>

        <header class="top-hud">
          <div class="status-slip" aria-label="戰場狀態">
            <div class="slip-item gold">
              <span class="slip-label">軍費</span>
              <span class="slip-val" id="hud-gold">240</span>
            </div>
            <span class="slip-sep" aria-hidden="true"></span>
            <div class="slip-item" id="hud-lives-plaque">
              <span class="slip-label">防線</span>
              <span class="slip-val" id="hud-lives">10 / 10</span>
            </div>
            <span class="slip-sep" aria-hidden="true"></span>
            <div class="slip-item">
              <span class="slip-label">波次</span>
              <span class="slip-val" id="hud-wave">0 / 8</span>
            </div>
            <span class="slip-sep" aria-hidden="true"></span>
            <div class="slip-item fever-item">
              <span class="slip-label">狂熱</span>
              <div class="fever-mini-track"><div class="fever-mini-fill" id="fever-fill" style="width:0%"></div></div>
              <span class="slip-val fever-val" id="fever-txt">0%</span>
            </div>
          </div>

          <div class="hud-group">
            <a class="hud-btn" href="./index.html?lobby=1" title="返回主頁（選關卡／選武將）" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">🏠</a>
            <button class="hud-btn" id="btn-speed" title="切換倍速">1×</button>
            <button class="hud-btn active" id="btn-bgm" title="背景音樂">🎵</button>
            <button class="hud-btn" id="btn-pause" title="暫停／繼續">⏸</button>
            <button class="hud-btn" id="btn-restart" title="重新開始">🔄</button>
            <div class="tools-menu-wrap">
              <button class="hud-btn hud-btn-subtle" id="btn-tools" title="選項與開發工具" aria-expanded="false">⚙</button>
              <div class="tools-dropdown hidden" id="tools-dropdown">
                <a class="tools-item" href="./index.html?stage=stage1_shu_twilight">🗺 第 1 關：烽火古道</a>
                <a class="tools-item" href="./index.html?stage=stage2_yellow_turban_altar">🗺 第 2 關：黃巾祭壇</a>
                <a class="tools-item" href="./index.html?stage=stage3_wheat_valley">🗺 第 3 關：焚麥雙隘（雙路）</a>
                <a class="tools-item" href="./index.html?stage=stage4_chibi_naval">🗺 第 4 關：赤壁水寨（雙路）</a>
                <a class="tools-item" href="./index.html?stage=stage5_changban_bamboo">🗺 第 5 關：長阪坡竹海</a>
                <a class="tools-item" href="./index.html?stage=stage6_hulao_grand">🗺 第 6 關：虎牢關・大戰場（3路）</a>
                <button class="tools-item" id="btn-backend" title="切換渲染後端：分件骨骼 vs 逐幀精靈表">🦴 渲染：分件骨骼</button>
                <a class="tools-item" href="./workbench.html" title="開啟內部角色工廠與 Hit Frame 工具台">🛠 開啟角色工作台</a>
              </div>
            </div>
          </div>
        </header>

        <div class="boss-bar-wrap hidden" id="boss-bar">
          <div class="boss-bar-head">
            <span id="boss-name">👹 Boss</span>
            <span id="boss-hp-txt">0 / 0</span>
          </div>
          <div class="boss-bar-track"><div class="boss-bar-fill" id="boss-hp-fill" style="width:100%"></div></div>
        </div>

        <div class="banner hidden" id="hud-banner"></div>
        <div class="ult-cutin hidden" id="ult-cutin"></div>
        <div class="popover hidden" id="hud-popover"></div>

        <div class="tactics-rail" aria-label="主公錦囊">
          <button class="tactic-btn fire" id="btn-tactic-fire" title="火計：點選戰場區域造成範圍傷害與緩速">
            <span>🔥</span>
            <small id="tactic-fire-txt">火計</small>
          </button>
          <button class="tactic-btn inspire" id="btn-tactic-inspire" title="鼓舞：全軍攻速+55% 攻擊+20%">
            <span>🥁</span>
            <small id="tactic-inspire-txt">鼓舞</small>
          </button>
        </div>

        <div class="zoom-controls" aria-label="縮放控制">
          <button class="zoom-btn" id="btn-zoom-in" title="放大地圖">＋</button>
          <button class="zoom-btn" id="btn-zoom-reset" title="重設全景">1×</button>
          <button class="zoom-btn" id="btn-zoom-out" title="縮小地圖">－</button>
        </div>

        ${this.sim.stage.worldWidth > 1400 ? `<canvas class="tactical-minimap" id="tactical-minimap" width="176" height="100" title="點擊或拖曳跳轉戰場視角"></canvas>` : ''}

        <footer class="bottom-dock">
          <button class="wave-btn" id="btn-wave">⚔ 開始第 1 波</button>
          <div class="hero-dock" id="hero-dock">
            <span class="dock-hint">點擊石台「將」位部署名將（關羽免費首發）</span>
          </div>
        </footer>

        <div class="overlay hidden" id="result-overlay">
          <div class="modal" id="result-modal"></div>
        </div>

        <div class="rotate-guard" id="rotate-guard" aria-live="polite">
          <div class="rotate-card">
            <div class="rotate-icon" aria-hidden="true">📱</div>
            <h2>請橫向旋轉手機</h2>
            <p>《三國無雙點將防線》為橫屏戰場設計，旋轉手機至橫向即可全螢幕暢玩。</p>
          </div>
        </div>
      </div>
    `;

    this.shellEl = this.root.querySelector('.td-shell')!;
    this.goldEl = this.root.querySelector('#hud-gold')!;
    this.livesPlaqueEl = this.root.querySelector('#hud-lives-plaque')!;
    this.livesEl = this.root.querySelector('#hud-lives')!;
    this.waveEl = this.root.querySelector('#hud-wave')!;
    this.feverFillEl = this.root.querySelector('#fever-fill')!;
    this.feverTxtEl = this.root.querySelector('#fever-txt')!;
    this.fireBtnEl = this.root.querySelector('#btn-tactic-fire')!;
    this.inspireBtnEl = this.root.querySelector('#btn-tactic-inspire')!;
    this.bossBarWrapEl = this.root.querySelector('#boss-bar')!;
    this.bossNameEl = this.root.querySelector('#boss-name')!;
    this.bossHpTxtEl = this.root.querySelector('#boss-hp-txt')!;
    this.bossHpFillEl = this.root.querySelector('#boss-hp-fill')!;
    this.bannerEl = this.root.querySelector('#hud-banner')!;
    this.popoverEl = this.root.querySelector('#hud-popover')!;
    this.waveBtnEl = this.root.querySelector('#btn-wave')!;
    this.heroDockEl = this.root.querySelector('#hero-dock')!;
    this.speedBtnEl = this.root.querySelector('#btn-speed')!;
    this.bgmBtnEl = this.root.querySelector('#btn-bgm')!;
    this.pauseBtnEl = this.root.querySelector('#btn-pause')!;
    this.backendBtnEl = this.root.querySelector('#btn-backend')!;
    this.overlayEl = this.root.querySelector('#result-overlay')!;
    this.modalEl = this.root.querySelector('#result-modal')!;
    this.cutinEl = this.root.querySelector('#ult-cutin')!;
  }

  private bindEvents(): void {
    const unlockAudio = (ev?: Event) => {
      if (ev?.target instanceof Element && ev.target.closest('#btn-bgm')) return;
      this.audio.preloadCommonSfx().catch(() => {});
      if (!this.audio.bgmEnabled) return;
      this.audio.unlockAndPlayBgm();
      if (this.audio.isBgmPlaying()) {
        window.removeEventListener('pointerdown', unlockAudio);
        window.removeEventListener('click', unlockAudio);
        window.removeEventListener('keydown', unlockAudio);
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio);

    this.waveBtnEl.addEventListener('click', () => this.sim.callNextWave());
    this.speedBtnEl.addEventListener('click', () => this.sim.toggleSpeed());
    this.pauseBtnEl.addEventListener('click', () => this.sim.togglePause());
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => {
      this.lastResultKey = '';
      this.sim.reset();
    });
    this.bgmBtnEl.addEventListener('click', () => {
      const on = this.audio.toggleBgm();
      this.bgmBtnEl.classList.toggle('active', on);
      this.bgmBtnEl.textContent = on ? '🎵' : '🔇';
    });

    const resetBtn = this.root.querySelector<HTMLButtonElement>('#btn-zoom-reset');
    const syncZoomLabel = () => {
      if (resetBtn && this.stageView) {
        const z = this.stageView.getZoom();
        resetBtn.textContent = z <= 1.02 ? '1×' : `${z.toFixed(1)}×`;
      }
    };
    this.root.querySelector('#btn-zoom-in')?.addEventListener('click', () => {
      this.stageView.zoomBy(1.28);
      syncZoomLabel();
    });
    this.root.querySelector('#btn-zoom-out')?.addEventListener('click', () => {
      this.stageView.zoomBy(1 / 1.28);
      syncZoomLabel();
    });
    resetBtn?.addEventListener('click', () => {
      this.stageView.resetCamera();
      syncZoomLabel();
    });

    const toolsBtn = this.root.querySelector<HTMLButtonElement>('#btn-tools');
    const toolsDropdown = this.root.querySelector<HTMLElement>('#tools-dropdown');
    toolsBtn?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const willOpen = toolsDropdown?.classList.contains('hidden');
      toolsDropdown?.classList.toggle('hidden');
      toolsBtn.setAttribute('aria-expanded', String(Boolean(willOpen)));
    });
    window.addEventListener('pointerdown', (ev) => {
      if (!toolsDropdown || toolsDropdown.classList.contains('hidden')) return;
      if (ev.target instanceof Element && ev.target.closest('.tools-menu-wrap')) return;
      toolsDropdown.classList.add('hidden');
      toolsBtn?.setAttribute('aria-expanded', 'false');
    });

    this.backendBtnEl.addEventListener('click', () => {
      this.backendMode = this.backendMode === 'cutout' ? 'spritesheet' : 'cutout';
      this.stageView.setRendererBackend(this.backendMode);
      this.backendBtnEl.textContent =
        this.backendMode === 'cutout' ? '🦴 渲染：分件骨骼' : '🎞 渲染：精靈圖表';
      toolsDropdown?.classList.add('hidden');
      toolsBtn?.setAttribute('aria-expanded', 'false');
      this.sim.showBanner(
        this.backendMode === 'cutout'
          ? '已切換為分件骨骼渲染'
          : '已切換為逐幀精靈表渲染',
        2.2
      );
    });

    this.fireBtnEl.addEventListener('click', () => {
      if (this.sim.status !== 'playing' || this.sim.fireCooldown > 0) return;
      this.fireTargeting = !this.fireTargeting;
      this.fireBtnEl.classList.toggle('targeting', this.fireTargeting);
      this.stageView.setFireTargetingMode(this.fireTargeting, (active) => {
        this.fireTargeting = active;
        this.fireBtnEl.classList.toggle('targeting', active);
      });
      if (this.fireTargeting) {
        this.sim.showBanner('點選戰場施放火計！', 1.8);
      }
    });

    this.inspireBtnEl.addEventListener('click', () => {
      this.sim.castInspireTactic();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        this.sim.callNextWave();
      } else if (['1', '2', '3'].includes(e.key)) {
        const heroes = Array.from(this.sim.heroes.values());
        const target = heroes[Number(e.key) - 1];
        if (target) this.sim.castUltimate(target.characterId);
      } else if (e.key === 'Escape') {
        this.sim.selectPedestal(null);
      }
    });
  }

  private syncUi(snap: SimulationSnapshot): void {
    this.goldEl.textContent = String(snap.gold);
    this.livesEl.textContent = `${snap.lives} / ${snap.maxLives}`;
    this.livesPlaqueEl.className = snap.lives <= 3 ? 'slip-item danger' : 'slip-item jade';
    this.waveEl.textContent = `${Math.max(0, snap.waveIndex + 1)} / ${snap.totalWaves}`;

    const feverPct = snap.feverActive ? Math.max(0, Math.min(100, (snap.feverTimer / 6) * 100)) : snap.fever;
    this.feverFillEl.style.width = `${feverPct}%`;
    this.feverTxtEl.textContent = snap.feverActive ? `${Math.ceil(snap.feverTimer)}s` : `${snap.fever}%`;
    this.shellEl.classList.toggle('fever-active', snap.feverActive);

    const fireTxt = this.root.querySelector('#tactic-fire-txt');
    const inspireTxt = this.root.querySelector('#tactic-inspire-txt');
    const canFire = snap.status === 'playing' && snap.fireCooldown <= 0;
    const canInspire = snap.status === 'playing' && snap.inspireCooldown <= 0;
    this.fireBtnEl.disabled = !canFire;
    this.inspireBtnEl.disabled = !canInspire;
    this.inspireBtnEl.classList.toggle('buff-active', snap.inspireActive);
    if (fireTxt) fireTxt.textContent = snap.fireCooldown > 0 ? `${Math.ceil(snap.fireCooldown)}s` : this.fireTargeting ? '點戰場' : '火計';
    if (inspireTxt) inspireTxt.textContent = snap.inspireActive ? `${Math.ceil(snap.inspireTimer)}s` : snap.inspireCooldown > 0 ? `${Math.ceil(snap.inspireCooldown)}s` : '鼓舞';

    this.speedBtnEl.textContent = `${snap.speedMultiplier}×`;
    this.speedBtnEl.classList.toggle('active', snap.speedMultiplier > 1);
    this.pauseBtnEl.textContent = snap.status === 'paused' ? '▶' : '⏸';
    this.pauseBtnEl.classList.toggle('active', snap.status === 'paused');

    if (snap.activeBoss) {
      this.bossBarWrapEl.classList.remove('hidden');
      this.bossNameEl.textContent = `👹 ${snap.activeBoss.name}`;
      this.bossHpTxtEl.textContent = `${snap.activeBoss.hp} / ${snap.activeBoss.maxHp}`;
      this.bossHpFillEl.style.width = `${Math.max(0, Math.min(100, (snap.activeBoss.hp / snap.activeBoss.maxHp) * 100))}%`;
    } else {
      this.bossBarWrapEl.classList.add('hidden');
    }

    if (snap.bannerText && !snap.activeBoss) {
      this.bannerEl.textContent = snap.bannerText;
      this.bannerEl.classList.remove('hidden');
    } else {
      this.bannerEl.classList.add('hidden');
    }

    if (snap.waveIndex < 0) {
      this.waveBtnEl.textContent = '⚔ 開始第 1 波';
      this.waveBtnEl.disabled = false;
    } else if (snap.waveIndex >= snap.totalWaves - 1) {
      this.waveBtnEl.textContent = '🔥 最終波激戰';
      this.waveBtnEl.disabled = true;
    } else if (snap.canCallWaveEarly) {
      const b = snap.earlyCallBonus > 0 ? ` +${snap.earlyCallBonus}金` : '';
      this.waveBtnEl.textContent = `⚡ 提前第 ${snap.waveIndex + 2} 波${b} (${snap.nextWaveCountdown}s)`;
      this.waveBtnEl.disabled = false;
    } else {
      this.waveBtnEl.textContent = `⚔ 第 ${snap.waveIndex + 1} 波進行中`;
      this.waveBtnEl.disabled = true;
    }

    this.renderPopover(snap);
    this.renderDock(snap);
    this.renderResult(snap);
  }

  private popoverOpenedAt = 0;
  private lastOpenedPedId: string | null = null;

  private renderPopover(snap: SimulationSnapshot): void {
    const pedId = snap.selectedPedestalId;
    if (!pedId) {
      this.popoverEl.classList.add('hidden');
      this.lastPopoverKey = '';
      this.lastOpenedPedId = null;
      return;
    }

    if (pedId !== this.lastOpenedPedId) {
      this.lastOpenedPedId = pedId;
      this.popoverOpenedAt = performance.now();
    }
    const guardTap = () => performance.now() - this.popoverOpenedAt >= 240;

    const ped = this.sim.stage.pedestals.find((p) => p.id === pedId);
    if (!ped) return;
    const hero = this.sim.heroes.get(pedId) ?? null;
    const key = [
      pedId,
      hero ? `${hero.characterId}:${hero.level}:${Math.ceil(hero.ultimateCooldown)}:${hero.kills}:${hero.targetPriority ?? 'first'}` : 'empty',
      snap.gold,
      snap.status,
    ].join('|');
    if (key === this.lastPopoverKey) return;
    this.lastPopoverKey = key;
    this.popoverEl.classList.remove('hidden');

    if (!hero) {
      this.popoverEl.innerHTML = `
        <div class="pop-head">
          <div>
            <div class="pop-title">⚔ 【${ped.name}】點將出陣（軍費：💰${snap.gold}）</div>
            <div class="pop-sub">${ped.hint}</div>
          </div>
          <button class="pop-close" id="pop-x">×</button>
        </div>
        <div class="hero-grid">
          ${this.sim.stage.allowedHeroIds
            .map((cid) => {
              const def = this.data.characters.get(cid)!;
              const basic = this.data.skills.get(def.basicSkillId)!;
              const ult = this.data.skills.get(def.ultimateSkillId)!;
              const deployed = this.sim.isHeroDeployed(cid);
              const canBuy = !deployed && snap.gold >= def.stats.deployCost;
              const imgSrc = this.getPortraitSrc(cid, def.visual.portraitPath);
              return `
                <button class="hero-card" style="--accent:${def.visual.accentColor}" data-deploy="${cid}" ${canBuy ? '' : 'disabled'}>
                  <div class="hero-card-top">
                    ${imgSrc ? `<img class="hero-portrait" src="${imgSrc}" alt="${def.name}" style="border-color:${def.visual.accentColor}" />` : ''}
                    <div>
                      <div class="hero-card-name" style="color:${def.visual.accentColor}"><span class="rarity-badge rarity-${def.rarity.toLowerCase()}">${def.rarity}</span> ${def.name}・${def.title}</div>
                      <div class="hero-card-meta">${deployed ? '✓ 已鎮守' : def.stats.deployCost === 0 ? '🎁 免費首發' : `💰 ${def.stats.deployCost}`} ｜ 射程 ${def.stats.range}</div>
                    </div>
                  </div>
                  <div class="hero-card-desc">
                    <div>${def.roleTag}</div>
                    <div>普攻：${basic.icon}${basic.name}</div>
                    <div>無雙：${ult.icon}${ult.name}</div>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      `;
      this.popoverEl.querySelector('#pop-x')?.addEventListener('click', () => {
        if (guardTap()) this.sim.selectPedestal(null);
      });
      this.popoverEl.querySelectorAll<HTMLButtonElement>('[data-deploy]').forEach((b) => {
        b.addEventListener('click', () => {
          if (guardTap()) this.sim.deployHero(pedId, b.dataset.deploy!);
        });
      });
    } else {
      const def = hero.def;
      const basic = this.data.skills.get(def.basicSkillId)!;
      const ult = this.data.skills.get(def.ultimateSkillId)!;
      const nextCost = hero.level < 3 ? def.stats.upgradeCosts[hero.level - 1] : null;
      const refund = Math.round(hero.totalSpent * 0.8);
      const imgSrc = this.getPortraitSrc(hero.characterId, def.visual.portraitPath);

      this.popoverEl.innerHTML = `
        <div class="pop-head">
          <div style="display:flex;align-items:center;gap:10px;">
            ${imgSrc ? `<img class="hero-portrait" src="${imgSrc}" alt="${def.name}" style="border-color:${def.visual.accentColor}" />` : ''}
            <div>
              <div class="pop-title" style="color:${def.visual.accentColor}"><span class="rarity-badge rarity-${def.rarity.toLowerCase()}">${def.rarity}</span> ${def.name}・${def.title} ${'★'.repeat(hero.level)} Lv.${hero.level}/3</div>
              <div class="pop-sub">坐鎮【${ped.name}】｜攻擊 ${this.sim.getHeroEffectiveAttack(hero)} ｜射程 ${this.sim.getHeroEffectiveRange(hero)} ｜斬敵 ${hero.kills}</div>
            </div>
          </div>
          <button class="pop-close" id="pop-x">×</button>
        </div>
        <div class="hero-card-desc">
          <div><strong>${basic.icon} ${basic.name}：</strong>${basic.description}</div>
          <div style="margin-top:4px;"><strong>${ult.icon} ${ult.name}：</strong>${ult.description}</div>
        </div>
        <div class="priority-row" role="group" aria-label="優先目標">
          <span class="priority-label">目標</span>
          <button class="priority-btn ${(hero.targetPriority ?? 'first') === 'first' ? 'active' : ''}" data-prio="first">最前</button>
          <button class="priority-btn ${hero.targetPriority === 'strong' ? 'active' : ''}" data-prio="strong">最厚血</button>
          <button class="priority-btn ${hero.targetPriority === 'support' ? 'active' : ''}" data-prio="support">特殊兵</button>
        </div>
        <div class="pop-actions">
          <button class="act-btn" id="btn-pop-ult" ${hero.ultimateCooldown <= 0 && snap.status === 'playing' ? '' : 'disabled'}>
            ${hero.ultimateCooldown > 0 ? `⏳ 冷卻 ${Math.ceil(hero.ultimateCooldown)}s` : `${ult.icon} 施放【${ult.name}】`}
          </button>
          ${
            nextCost !== null
              ? `<button class="act-btn gold" id="btn-pop-upg" ${snap.gold >= nextCost ? '' : 'disabled'}>⬆ 進階 Lv.${hero.level + 1} (💰${nextCost})</button>`
              : `<button class="act-btn gold" disabled>★ 已達滿級</button>`
          }
          <button class="act-btn danger" id="btn-pop-recall">↩ 調離 (+${refund})</button>
        </div>
      `;
      this.popoverEl.querySelector('#pop-x')?.addEventListener('click', () => this.sim.selectPedestal(null));
      this.popoverEl.querySelectorAll<HTMLButtonElement>('[data-prio]').forEach((b) => {
        b.addEventListener('click', () => {
          this.sim.setHeroTargetPriority(pedId, b.dataset.prio as 'first' | 'strong' | 'support');
        });
      });
      this.popoverEl.querySelector('#btn-pop-ult')?.addEventListener('click', () => {
        this.sim.castUltimate(hero.characterId);
        this.sim.selectPedestal(null);
      });
      this.popoverEl.querySelector('#btn-pop-upg')?.addEventListener('click', () => this.sim.upgradeHero(pedId));
      this.popoverEl.querySelector('#btn-pop-recall')?.addEventListener('click', () => this.sim.recallHero(pedId));
    }
  }

  private renderDock(snap: SimulationSnapshot): void {
    const key =
      snap.heroes.map((h) => `${h.characterId}:${h.level}:${Math.ceil(h.ultimateCooldown)}:${h.kills}`).join('|') +
      `|${snap.status}`;
    if (key === this.lastDockKey) return;
    this.lastDockKey = key;

    if (snap.heroes.length === 0) {
      this.heroDockEl.innerHTML = `<span class="dock-hint">⚔ 點擊地圖石台【將】部署關羽（免費）、黃忠、諸葛亮！</span>`;
      return;
    }

    this.heroDockEl.innerHTML = snap.heroes
      .map((h, i) => {
        const ready = h.ultimateCooldown <= 0 && snap.status === 'playing';
        const portraitPath = this.data.characters.get(h.characterId)?.visual.portraitPath;
        const imgSrc = this.getPortraitSrc(h.characterId, portraitPath);
        return `
          <div class="dock-hero-pill" style="border-color:${ready ? h.accentColor : 'rgba(255,255,255,0.18)'}">
            ${imgSrc ? `<img class="dock-portrait" src="${imgSrc}" alt="${h.name}" style="border-color:${h.accentColor}" />` : ''}
            <span style="font-size:12.5px;font-weight:900;color:${h.accentColor}">${h.name} ${'★'.repeat(h.level)}</span>
            <span style="font-size:11px;color:#a8a29e">斬 ${h.kills}</span>
            <button class="ult-btn" data-ult="${h.characterId}" ${ready ? '' : 'disabled'}>
              ${h.ultimateCooldown > 0 ? `${Math.ceil(h.ultimateCooldown)}s` : `${h.ultimateIcon} 無雙[${i + 1}]`}
            </button>
          </div>
        `;
      })
      .join('');

    this.heroDockEl.querySelectorAll<HTMLButtonElement>('[data-ult]').forEach((b) => {
      b.addEventListener('click', () => this.sim.castUltimate(b.dataset.ult!));
    });
  }

  private renderResult(snap: SimulationSnapshot): void {
    if (snap.status !== 'victory' && snap.status !== 'defeat') {
      this.overlayEl.classList.add('hidden');
      this.lastResultKey = '';
      return;
    }
    const key = `${snap.status}:${snap.lives}:${snap.kills}`;
    if (key === this.lastResultKey) return;
    this.lastResultKey = key;
    this.overlayEl.classList.remove('hidden');

    const win = snap.status === 'victory';
    const nextStageUrl =
      win && snap.stageId === 'stage1_shu_twilight' ? './index.html?stage=stage2_yellow_turban_altar' : null;
    this.modalEl.innerHTML = `
      <div style="font-size:12px;font-weight:900;color:${win ? '#4ade80' : '#f87171'}">${snap.stageName}</div>
      <h2>${win ? '🏆 蜀漢名將守關大捷！' : '💔 防線告破'}</h2>
      <div style="font-size:26px;color:#facc15;letter-spacing:6px;">${win ? '★'.repeat(snap.stars) + '☆'.repeat(3 - snap.stars) : '☆☆☆'}</div>
      <div class="stats-row">
        <div class="stat-box"><div class="v">${snap.lives}/${snap.maxLives}</div><div class="l">剩餘防線</div></div>
        <div class="stat-box"><div class="v">${snap.kills}</div><div class="l">殲滅敵軍</div></div>
        <div class="stat-box"><div class="v">${Math.max(0, snap.waveIndex + 1)}/${snap.totalWaves}</div><div class="l">抵禦波次</div></div>
      </div>
      ${nextStageUrl ? `<a class="act-btn gold" href="${nextStageUrl}" style="display:block;width:100%;margin-bottom:8px;text-decoration:none;">▶ 前往第 2 關：黃巾祭壇</a>` : ''}
      <button class="act-btn ${nextStageUrl ? '' : 'gold'}" id="btn-retry" style="width:100%;">⚔ 再戰一次</button>
    `;
    this.modalEl.querySelector('#btn-retry')?.addEventListener('click', () => {
      this.lastResultKey = '';
      this.sim.reset();
    });
  }

  private mountHomeLobby(): void {
    const stages = Array.from(this.data.stages.values());
    const heroes = Array.from(this.data.characters.values());
    const saveSquad = () => {
      try {
        window.localStorage.setItem('sanguo_td_squad_v1', JSON.stringify(this.lobbyHeroIds));
      } catch {
        // ignore storage errors
      }
    };

    const render = () => {
      const selectedStage = this.data.stages.get(this.lobbyStageId) ?? stages[0];
      this.root.innerHTML = `
        <div class="lobby-shell">
          <div class="lobby-bg" style="background-image:url('./${selectedStage.mapTexturePath}')"></div>
          <div class="lobby-scrim"></div>

          <header class="lobby-header">
            <div class="lobby-brand">
              <div class="lobby-badge">v5.16</div>
              <div>
                <h1 class="lobby-title">三國無雙點將防線</h1>
                <p class="lobby-sub">選擇戰役地圖與出陣名將（最多 8 位）</p>
              </div>
            </div>
            <div class="lobby-actions">
              <a class="lobby-ghost-btn" href="./workbench.html">🛠 角色工作台</a>
              <button class="lobby-play-btn" id="lobby-start-btn">⚔ 進入戰場</button>
            </div>
          </header>

          <main class="lobby-grid">
            <section class="lobby-panel">
              <div class="lobby-panel-head">
                <h2>🗺 選擇關卡（${stages.length}）</h2>
                <span class="lobby-pill">${selectedStage.name}</span>
              </div>
              <div class="lobby-stage-list">
                ${stages
                  .map((s, idx) => {
                    const active = s.id === this.lobbyStageId;
                    const lanes = s.paths && s.paths.length > 1 ? `${s.paths.length} 路` : '單路';
                    return `
                      <button class="lobby-stage-card ${active ? 'active' : ''}" data-stage-id="${s.id}">
                        <div class="lobby-stage-thumb" style="background-image:url('./${s.mapTexturePath}')"></div>
                        <div class="lobby-stage-meta">
                          <div class="lobby-stage-name">${idx + 1}. ${s.name}</div>
                          <div class="lobby-stage-tags">
                            <span>${lanes}</span>
                            <span>${s.waves.length} 波</span>
                            <span>${s.pedestals.length} 將台</span>
                          </div>
                        </div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </section>

            <section class="lobby-panel">
              <div class="lobby-panel-head">
                <h2>🪖 點將出陣 <small>(${this.lobbyHeroIds.length} / 8)</small></h2>
                <div class="lobby-presets">
                  <button class="lobby-chip-btn" id="preset-shu">蜀漢五虎</button>
                  <button class="lobby-chip-btn" id="preset-all">高星猛將</button>
                </div>
              </div>
              <div class="lobby-hero-grid">
                ${heroes
                  .map((h) => {
                    const selected = this.lobbyHeroIds.includes(h.id);
                    const pSrc = h.visual.portraitPath ? `./${h.visual.portraitPath}` : '';
                    const rarityCls = h.rarity.toLowerCase();
                    return `
                      <button class="lobby-hero-card ${selected ? 'selected' : ''}" data-hero-id="${h.id}" style="--hero-accent:${h.visual.accentColor}">
                        <div class="lobby-hero-portrait-wrap">
                          ${pSrc ? `<img class="lobby-hero-portrait" src="${pSrc}" alt="${h.name}" />` : ''}
                          <span class="lobby-rarity ${rarityCls}">${h.rarity}</span>
                          ${selected ? `<span class="lobby-check">✓</span>` : ''}
                        </div>
                        <div class="lobby-hero-name">${h.name}</div>
                        <div class="lobby-hero-role">${h.styleTag} · ${h.title}</div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </section>
          </main>

          <div class="rotate-guard" aria-live="polite">
            <div class="rotate-card">
              <div class="rotate-icon" aria-hidden="true">📱</div>
              <h2>請橫向旋轉手機</h2>
              <p>《三國無雙點將防線》為橫屏戰場設計，旋轉手機至橫向即可全螢幕暢玩。</p>
            </div>
          </div>
        </div>
      `;

      this.root.querySelectorAll<HTMLButtonElement>('[data-stage-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.lobbyStageId = btn.dataset.stageId!;
          render();
        });
      });

      this.root.querySelectorAll<HTMLButtonElement>('[data-hero-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const hid = btn.dataset.heroId!;
          const idx = this.lobbyHeroIds.indexOf(hid);
          if (idx >= 0) {
            if (this.lobbyHeroIds.length > 1) {
              this.lobbyHeroIds.splice(idx, 1);
            }
          } else if (this.lobbyHeroIds.length < 8) {
            this.lobbyHeroIds.push(hid);
          }
          saveSquad();
          render();
        });
      });

      this.root.querySelector('#preset-shu')?.addEventListener('click', () => {
        this.lobbyHeroIds = ['guan_yu', 'zhang_fei', 'zhao_yun', 'huang_zhong', 'ma_chao', 'liu_bei', 'zhuge_liang']
          .filter((id) => this.data.characters.has(id));
        saveSquad();
        render();
      });

      this.root.querySelector('#preset-all')?.addEventListener('click', () => {
        this.lobbyHeroIds = ['lu_bu', 'guan_yu', 'zhang_liao', 'taishi_ci', 'gan_ning', 'sun_ce', 'xu_chu', 'dian_wei']
          .filter((id) => this.data.characters.has(id));
        saveSquad();
        render();
      });

      this.root.querySelector('#lobby-start-btn')?.addEventListener('click', () => {
        saveSquad();
        const url = `./index.html?stage=${encodeURIComponent(this.lobbyStageId)}&heroes=${encodeURIComponent(this.lobbyHeroIds.join(','))}&play=1`;
        window.location.href = url;
      });
    };

    render();
  }

  private bindMinimap(): void {
    const el = this.root.querySelector<HTMLCanvasElement>('#tactical-minimap');
    if (!el) return;
    this.minimapEl = el;
    this.minimapCtx = el.getContext('2d');

    const jumpTo = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      this.stageView.focusWorldPoint(nx * this.sim.stage.worldWidth, ny * this.sim.stage.worldHeight);
    };

    el.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      this.minimapDragging = true;
      jumpTo(ev.clientX, ev.clientY);
      try {
        el.setPointerCapture(ev.pointerId);
      } catch {
        // ignore capture errors
      }
    });
    el.addEventListener('pointermove', (ev) => {
      if (!this.minimapDragging) return;
      ev.stopPropagation();
      jumpTo(ev.clientX, ev.clientY);
    });
    const end = () => {
      this.minimapDragging = false;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  private drawMinimap(): void {
    const ctx = this.minimapCtx;
    const el = this.minimapEl;
    if (!ctx || !el) return;
    const w = el.width;
    const h = el.height;
    const ww = this.sim.stage.worldWidth;
    const wh = this.sim.stage.worldHeight;
    const sx = w / ww;
    const sy = h / wh;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(14, 20, 24, 0.88)';
    ctx.fillRect(0, 0, w, h);

    // Draw lanes
    const lanes = this.sim.stage.paths ?? [this.sim.stage.path];
    ctx.strokeStyle = 'rgba(208, 182, 132, 0.72)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const lane of lanes) {
      if (lane.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(lane[0].x * sx, lane[0].y * sy);
      for (let i = 1; i < lane.length; i++) {
        ctx.lineTo(lane[i].x * sx, lane[i].y * sy);
      }
      ctx.stroke();
    }

    // Draw pedestals (cyan=high-ground, slate=standard)
    for (const ped of this.sim.stage.pedestals) {
      const hasHero = this.sim.heroes.has(ped.id);
      ctx.fillStyle = hasHero ? '#4ade80' : (ped.elevation ?? 0) >= 1 ? '#facc15' : '#60a5fa';
      ctx.beginPath();
      ctx.arc(ped.pos.x * sx, ped.pos.y * sy, hasHero ? 3.4 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw living enemies
    ctx.fillStyle = '#ef4444';
    for (const e of this.sim.enemies) {
      if (!e.alive) continue;
      ctx.beginPath();
      ctx.arc(e.pos.x * sx, e.pos.y * sy, e.def.isBoss ? 3.8 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw camera viewport box
    const vp = this.stageView.getViewportWorldRect();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      Math.max(1, vp.x * sx),
      Math.max(1, vp.y * sy),
      Math.min(w - 2, vp.w * sx),
      Math.min(h - 2, vp.h * sy)
    );
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (!this.lastFrameMs) this.lastFrameMs = nowMs;
      const dt = Math.min(0.05, (nowMs - this.lastFrameMs) / 1000);
      this.lastFrameMs = nowMs;
      this.sim.update(dt);
      this.stageView.renderFrame(dt);
      this.drawMinimap();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
