import { SoundEngine } from '../engine/audio';
import { ENEMY_SPAWN_POS, STAGE1_HERO_PEDESTALS, TD_HERO_LIST, TD_HEROES } from './data';
import { STAGE1_BATTLE_BGM_BASE64 } from './stageBgm';
import { StylishAtlas } from './StylishAtlas';
import { STYLISH_SPRITES } from './stylishSprites';
import { TdEngine } from './TdEngine';
import { TdRenderer } from './TdRenderer';
import type { TdHeroKind, TdSnapshot } from './types';

export class ThreeKingdomsTdApp {
  private root: HTMLElement;
  private sound = new SoundEngine();
  private atlas = new StylishAtlas();
  private engine: TdEngine;
  private renderer!: TdRenderer;

  private canvasEl!: HTMLCanvasElement;
  private goldEl!: HTMLElement;
  private livesPlaqueEl!: HTMLElement;
  private livesEl!: HTMLElement;
  private waveEl!: HTMLElement;
  private bossBarWrapEl!: HTMLElement;
  private bossNameEl!: HTMLElement;
  private bossHpFillEl!: HTMLElement;
  private bossHpTxtEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private popoverEl!: HTMLElement;
  private waveBtnEl!: HTMLButtonElement;
  private heroDockEl!: HTMLElement;
  private speedBtnEl!: HTMLButtonElement;
  private bgmBtnEl!: HTMLButtonElement;
  private pauseBtnEl!: HTMLButtonElement;
  private resultOverlayEl!: HTMLElement;
  private resultModalEl!: HTMLElement;

  private lastPopoverKey = '';
  private lastHeroDockKey = '';
  private lastResultKey = '';
  private lastFrameMs = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.sound.setBattleBgmBase64(STAGE1_BATTLE_BGM_BASE64, 0.42);
    this.sound.setBgmMode('battle');
    this.mountDom();
    this.engine = new TdEngine(this.sound, (snap) => this.syncUi(snap));
    this.renderer = new TdRenderer(this.canvasEl, this.atlas);
    this.bindEvents();
    this.engine.reset();
    this.startLoop();
  }

  private mountDom(): void {
    this.root.innerHTML = `
      <div class="td-shell">
        <canvas id="td-canvas"></canvas>

        <header class="td-top-hud">
          <div class="hud-row">
            <div class="plaque gold" title="招募與進階點將台名將">💰 軍費 <span id="td-gold">240</span></div>
            <div class="plaque lives-ok" id="td-lives-plaque" title="只要有 10 隻敵兵跨越我方據點即敗北">🏯 防線 <span id="td-lives">10 / 10</span></div>
            <div class="plaque" title="目前黃巾進攻波次">⚔ 波次 <span id="td-wave">0 / 8</span></div>
          </div>

          <div class="route-pills" title="三國三大名將守城路線">
            <button class="route-pill active-shu" id="btn-route-shu">蜀漢・烽火古道</button>
            <button class="route-pill locked" id="btn-route-wei">曹魏路線（待開放）</button>
            <button class="route-pill locked" id="btn-route-wu">東吳路線（待開放）</button>
          </div>

          <div class="hud-row">
            <button class="hud-btn" id="btn-td-speed">1×</button>
            <button class="hud-btn active" id="btn-td-bgm" title="背景音樂開關">🎵</button>
            <button class="hud-btn" id="btn-td-pause">⏸</button>
            <button class="hud-btn" id="btn-td-restart" title="重新開始本關">🔄</button>
          </div>
        </header>

        <div class="boss-bar-wrap hidden" id="td-boss-bar">
          <div class="boss-bar-head">
            <span id="td-boss-name">👹 Boss</span>
            <span id="td-boss-hp-txt">0 / 0</span>
          </div>
          <div class="boss-bar-track">
            <div class="boss-bar-fill" id="td-boss-fill" style="width:100%"></div>
          </div>
        </div>

        <div class="td-banner hidden" id="td-banner"></div>
        <div class="td-popover hidden" id="td-popover"></div>

        <footer class="td-bottom-dock">
          <button class="dock-wave-btn" id="btn-td-wave">⚔ 開始第 1 波</button>
          <div class="dock-sep"></div>
          <div class="hero-dock-list" id="td-hero-dock">
            <span class="hero-empty-hint">⚔ 點擊地圖石台【將】免費部署關羽並招募名將！</span>
          </div>
        </footer>

        <div class="td-overlay hidden" id="td-result-overlay">
          <div class="td-modal" id="td-result-modal"></div>
        </div>
      </div>
    `;

    this.canvasEl = this.root.querySelector('#td-canvas')!;
    this.goldEl = this.root.querySelector('#td-gold')!;
    this.livesPlaqueEl = this.root.querySelector('#td-lives-plaque')!;
    this.livesEl = this.root.querySelector('#td-lives')!;
    this.waveEl = this.root.querySelector('#td-wave')!;
    this.bossBarWrapEl = this.root.querySelector('#td-boss-bar')!;
    this.bossNameEl = this.root.querySelector('#td-boss-name')!;
    this.bossHpFillEl = this.root.querySelector('#td-boss-fill')!;
    this.bossHpTxtEl = this.root.querySelector('#td-boss-hp-txt')!;
    this.bannerEl = this.root.querySelector('#td-banner')!;
    this.popoverEl = this.root.querySelector('#td-popover')!;
    this.waveBtnEl = this.root.querySelector('#btn-td-wave')!;
    this.heroDockEl = this.root.querySelector('#td-hero-dock')!;
    this.speedBtnEl = this.root.querySelector('#btn-td-speed')!;
    this.bgmBtnEl = this.root.querySelector('#btn-td-bgm')!;
    this.pauseBtnEl = this.root.querySelector('#btn-td-pause')!;
    this.resultOverlayEl = this.root.querySelector('#td-result-overlay')!;
    this.resultModalEl = this.root.querySelector('#td-result-modal')!;
  }

  private bindEvents(): void {
    const tryUnlockBgm = (ev?: Event) => {
      if (ev?.target instanceof Element && ev.target.closest('#btn-td-bgm')) return;
      if (!this.sound.bgmEnabled) return;
      this.sound.unlockAndStartBgm('battle');
      if (this.sound.isBattleBgmPlaying()) {
        window.removeEventListener('pointerdown', tryUnlockBgm);
        window.removeEventListener('click', tryUnlockBgm);
        window.removeEventListener('keydown', tryUnlockBgm);
      }
    };
    window.addEventListener('pointerdown', tryUnlockBgm, { passive: true });
    window.addEventListener('click', tryUnlockBgm, { passive: true });
    window.addEventListener('keydown', tryUnlockBgm);

    this.root.querySelector('#btn-route-wei')?.addEventListener('click', () => {
      this.engine.showBanner('曹魏路線（曹操・夏侯惇・張遼・郭嘉）將於你確認本關風格後擴展！', 3.5);
    });
    this.root.querySelector('#btn-route-wu')?.addEventListener('click', () => {
      this.engine.showBanner('東吳路線（孫策・周瑜・太史慈・甘寧）將於你確認本關風格後擴展！', 3.5);
    });

    this.waveBtnEl.addEventListener('click', () => this.engine.callNextWave());
    this.speedBtnEl.addEventListener('click', () => this.engine.toggleSpeed());
    this.pauseBtnEl.addEventListener('click', () => this.engine.togglePause());
    this.root.querySelector('#btn-td-restart')?.addEventListener('click', () => {
      this.lastResultKey = '';
      this.engine.reset();
    });
    this.bgmBtnEl.addEventListener('click', () => {
      const on = this.sound.toggleBgm();
      this.bgmBtnEl.classList.toggle('active', on);
      this.bgmBtnEl.textContent = on ? '🎵' : '🔇';
    });

    this.canvasEl.addEventListener('pointermove', (e) => {
      this.renderer.pointerWorld = this.renderer.screenToWorld(e.clientX, e.clientY);
    });
    this.canvasEl.addEventListener('pointerleave', () => {
      this.renderer.pointerWorld = null;
    });

    this.canvasEl.addEventListener('pointerdown', (e) => {
      const wp = this.renderer.screenToWorld(e.clientX, e.clientY);
      this.renderer.pointerWorld = wp;

      // Clicking Enemy Entrance call-wave badge
      if (Math.hypot(wp.x - (ENEMY_SPAWN_POS.x + 42), wp.y - (ENEMY_SPAWN_POS.y - 36)) <= 48) {
        if (this.engine.callNextWave()) return;
      }

      // Check 6 Carved Hero Pedestals
      for (const ped of STAGE1_HERO_PEDESTALS) {
        if (Math.hypot(wp.x - ped.pos.x, wp.y - ped.pos.y) <= 42) {
          this.engine.selectPedestal(this.engine.selectedPedestalId === ped.id ? null : ped.id);
          return;
        }
      }

      this.engine.clearSelections();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        this.engine.callNextWave();
      } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const heroes = Array.from(this.engine.heroes.values());
        if (heroes[idx]) this.engine.castHeroSpecial(heroes[idx].kind);
      } else if (e.key === 'Escape') {
        this.engine.clearSelections();
      }
    });
  }

  private syncUi(snap: TdSnapshot): void {
    this.goldEl.textContent = String(snap.gold);
    this.livesEl.textContent = `${snap.lives} / ${snap.maxLives}`;
    this.livesPlaqueEl.className = snap.lives <= 3 ? 'plaque lives-danger' : 'plaque lives-ok';
    this.waveEl.textContent = `${Math.max(0, snap.waveIndex + 1)} / ${snap.totalWaves}`;

    this.speedBtnEl.textContent = `${snap.speedMultiplier}×`;
    this.speedBtnEl.classList.toggle('active', snap.speedMultiplier > 1);
    this.pauseBtnEl.textContent = snap.status === 'paused' ? '▶' : '⏸';
    this.pauseBtnEl.classList.toggle('active', snap.status === 'paused');

    // Dedicated Top-Center Boss Health Bar!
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
      const bonusTxt = snap.earlyCallBonus > 0 ? ` +${snap.earlyCallBonus}金` : '';
      const cdTxt = snap.nextWaveCountdown > 0 ? ` (${snap.nextWaveCountdown}s)` : '';
      this.waveBtnEl.textContent = `⚡ 提前第 ${snap.waveIndex + 2} 波${bonusTxt}${cdTxt}`;
      this.waveBtnEl.disabled = false;
    } else {
      this.waveBtnEl.textContent = `⚔ 第 ${snap.waveIndex + 1} 波進行中`;
      this.waveBtnEl.disabled = true;
    }

    this.renderPopover(snap);
    this.renderHeroDock(snap);
    this.renderResultOverlay(snap);
  }

  private renderPopover(snap: TdSnapshot): void {
    const pedId = snap.selectedPedestalId;
    if (!pedId) {
      this.popoverEl.classList.add('hidden');
      this.lastPopoverKey = '';
      return;
    }

    const ped = STAGE1_HERO_PEDESTALS.find((p) => p.id === pedId)!;
    const hero = this.engine.heroes.get(pedId) ?? null;
    const key = [
      pedId,
      hero ? `${hero.kind}:${hero.level}:${Math.ceil(hero.specialCd)}:${hero.kills}` : 'empty',
      snap.gold,
      this.engine.heroes.size,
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
          <button class="pop-close" id="pop-close-x">×</button>
        </div>
        <div class="pop-grid-6">
          ${TD_HERO_LIST.map((hk) => {
            const def = TD_HEROES[hk];
            const deployed = this.engine.isHeroDeployed(hk);
            const canBuy = !deployed && snap.gold >= def.deployCost;
            return `
              <button class="pop-card" style="--accent:${def.glowColor}" data-deploy-hero="${hk}" ${canBuy ? '' : 'disabled'}>
                <div class="pop-avatar-wrap">
                  <img class="pop-avatar" src="${STYLISH_SPRITES[def.portraitKey]}" alt="${def.name}" />
                  <span class="pop-style-tag">${def.styleTag}</span>
                </div>
                <div class="pop-hero-name" style="color:${def.glowColor}">${def.name}・${def.title}</div>
                <div class="pop-cost">${deployed ? '✓ 已鎮守' : def.deployCost === 0 ? '🎁 免費首發' : `💰 ${def.deployCost}`}</div>
                <div class="pop-role">${def.roleTag}</div>
                <div class="pop-desc"><strong>自動技：</strong>${def.autoSkillName}<br/><strong>無雙：</strong>${def.specialIcon}${def.specialName}</div>
              </button>
            `;
          }).join('')}
        </div>
      `;
      this.popoverEl.querySelector('#pop-close-x')?.addEventListener('click', () => this.engine.clearSelections());
      this.popoverEl.querySelectorAll<HTMLButtonElement>('[data-deploy-hero]').forEach((b) => {
        b.addEventListener('click', () => this.engine.deployHero(pedId, b.dataset.deployHero as TdHeroKind));
      });
    } else {
      const def = TD_HEROES[hero.kind];
      const nextCost = hero.level < 3 ? def.upgradeCosts[hero.level - 1] : null;
      const recallRefund = Math.round(hero.totalSpent * 0.8);
      const nextTierLabel = hero.level === 1 ? '翡翠金龍台 Lv.2' : '帝王四龍壇 Lv.3';
      this.popoverEl.innerHTML = `
        <div class="pop-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <img class="pop-avatar" style="width:48px;height:48px;border-color:${def.glowColor}" src="${STYLISH_SPRITES[def.portraitKey]}" alt="${def.name}" />
            <div>
              <div class="pop-title" style="color:${def.glowColor}">${def.name}・${def.title} <span style="color:#fef08a;font-size:12px;">${'★'.repeat(hero.level)} Lv.${hero.level}/3</span></div>
              <div class="pop-sub">坐鎮【${ped.name}】｜射程 ${this.engine.getHeroEffectiveRange(hero)}｜本戰斬敵 ${hero.kills}</div>
            </div>
          </div>
          <button class="pop-close" id="pop-close-x">×</button>
        </div>
        <div class="hero-detail-box">
          <div><strong style="color:#86efac;">自動攻擊技【${def.autoSkillName}】：</strong>${def.autoSkillDesc}</div>
          <div style="margin-top:4px;"><strong style="color:#fde047;">特別技能【${def.specialIcon} ${def.specialName}】：</strong>${def.specialDesc}</div>
        </div>
        <div class="pop-actions-row">
          <button class="act-btn" id="btn-hero-pop-skill" ${hero.specialCd <= 0 && snap.status === 'playing' ? '' : 'disabled'}>
            ${hero.specialCd > 0 ? `⏳ 大招冷卻 ${Math.ceil(hero.specialCd)}s` : `${def.specialIcon} 施放【${def.specialName}】`}
          </button>
          ${
            nextCost !== null
              ? `<button class="act-btn gold" id="btn-hero-pop-upg" ${snap.gold >= nextCost ? '' : 'disabled'}>⬆ 進階 ${nextTierLabel} (💰${nextCost})</button>`
              : `<button class="act-btn gold" disabled>★ 帝王龍壇滿級</button>`
          }
          <button class="act-btn danger" id="btn-hero-pop-recall" style="flex:0.62;">↩ 調離 (+${recallRefund})</button>
        </div>
      `;
      this.popoverEl.querySelector('#pop-close-x')?.addEventListener('click', () => this.engine.clearSelections());
      this.popoverEl.querySelector('#btn-hero-pop-skill')?.addEventListener('click', () => {
        this.engine.castHeroSpecial(hero.kind);
        this.engine.clearSelections();
      });
      this.popoverEl.querySelector('#btn-hero-pop-upg')?.addEventListener('click', () => this.engine.upgradeHero(pedId));
      this.popoverEl.querySelector('#btn-hero-pop-recall')?.addEventListener('click', () => this.engine.recallHero(pedId));
    }
  }

  private renderHeroDock(snap: TdSnapshot): void {
    const key =
      snap.heroes.map((h) => `${h.kind}:${h.level}:${Math.ceil(h.specialCd)}:${h.kills}`).join('|') + `|${snap.status}`;
    if (key === this.lastHeroDockKey) return;
    this.lastHeroDockKey = key;

    if (snap.heroes.length === 0) {
      this.heroDockEl.innerHTML = `<span class="hero-empty-hint">⚔ 點擊地圖發光石台【將】免費部署關羽並招募名將！</span>`;
      return;
    }

    this.heroDockEl.innerHTML = snap.heroes
      .map((h, i) => {
        const ready = h.specialCd <= 0 && snap.status === 'playing';
        const btnLabel = h.specialCd > 0 ? `${Math.ceil(h.specialCd)}s` : `${h.specialIcon} 無雙[${i + 1}]`;
        return `
          <div class="hero-skill-card" style="border-color:${ready ? h.color : 'rgba(212,168,75,0.36)'}">
            <img src="${STYLISH_SPRITES[h.portraitKey]}" alt="${h.name}" style="border-color:${h.color}" />
            <div style="display:flex;flex-direction:column;gap:2px;">
              <div style="font-size:11.5px;font-weight:900;color:${h.color};">${h.name} <span style="color:#fef08a;font-size:10px;">${'★'.repeat(h.level)}</span></div>
              <div style="font-size:9.5px;color:#cbd5e1;">斬敵 ${h.kills}</div>
            </div>
            <button class="hero-skill-btn ${ready ? 'ready' : ''}" data-cast-hero="${h.kind}" ${ready ? '' : 'disabled'} title="${h.specialName}">
              ${btnLabel}
            </button>
          </div>
        `;
      })
      .join('');

    this.heroDockEl.querySelectorAll<HTMLButtonElement>('[data-cast-hero]').forEach((b) => {
      b.addEventListener('click', () => this.engine.castHeroSpecial(b.dataset.castHero as TdHeroKind));
    });
  }

  private renderResultOverlay(snap: TdSnapshot): void {
    if (snap.status !== 'victory' && snap.status !== 'defeat') {
      this.resultOverlayEl.classList.add('hidden');
      this.lastResultKey = '';
      return;
    }
    const key = `${snap.status}:${snap.lives}:${snap.kills}`;
    if (key === this.lastResultKey) return;
    this.lastResultKey = key;
    this.resultOverlayEl.classList.remove('hidden');

    const isWin = snap.status === 'victory';
    const stars = isWin ? '★'.repeat(snap.stars) + '☆'.repeat(3 - snap.stars) : '☆☆☆';
    this.resultModalEl.innerHTML = `
      <div style="font-size:12px;font-weight:900;letter-spacing:0.08em;color:${isWin ? '#4ade80' : '#f87171'};">
        ${isWin ? '蜀漢路線・《烽火古道》大捷' : '據點失守・10 敵兵突破防線'}
      </div>
      <h2>${isWin ? '🏆 蜀漢名將守關大捷！' : '💔 防線告破'}</h2>
      <div class="td-stars">${stars}</div>
      <p style="font-size:13px;color:#d6d3d1;margin:0 0 12px;line-height:1.5;">
        ${isWin ? '成功單靠點將台六大名將全殲 8 波黃巾大軍！你覺得呢個純站台名將塔防＋全新 AAA 實景畫風點？' : '敵軍長驅突破 10 條防線！善用【張飛】緩速定身、【諸葛亮】連環雷破甲、【黃忠】遠距狙擊同升級【帝王龍壇】！'}
      </p>
      <div class="td-stats-grid">
        <div class="td-stat"><div class="v">${snap.lives}/${snap.maxLives}</div><div class="l">剩餘防線</div></div>
        <div class="td-stat"><div class="v">${snap.kills}</div><div class="l">殲滅敵軍</div></div>
        <div class="td-stat"><div class="v">${Math.max(0, snap.waveIndex + 1)}/${snap.totalWaves}</div><div class="l">抵禦波次</div></div>
      </div>
      <button class="act-btn gold" id="btn-td-retry" style="width:100%;padding:11px;font-size:15px;">⚔ 再守一次烽火古道！</button>
    `;
    this.resultModalEl.querySelector('#btn-td-retry')?.addEventListener('click', () => {
      this.lastResultKey = '';
      this.engine.reset();
    });
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (!this.lastFrameMs) this.lastFrameMs = nowMs;
      const dt = (nowMs - this.lastFrameMs) / 1000;
      this.lastFrameMs = nowMs;
      this.engine.update(dt);
      this.renderer.render(this.engine, nowMs / 1000);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
