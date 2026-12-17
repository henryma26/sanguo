import { SPRITE_DATA_URLS } from '../assets/spriteData';
import { SoundEngine } from '../engine/audio';
import { SpriteAtlas } from '../engine/SpriteAtlas';
import {
  ENEMY_SPAWN_POS,
  STAGE1_HERO_PEDESTALS,
  STAGE1_TOWER_SLOTS,
  TD_HERO_LIST,
  TD_HEROES,
  TD_TOWER_LIST,
  TD_TOWERS,
} from './data';
import { TdEngine } from './TdEngine';
import { TdRenderer } from './TdRenderer';
import type { TdHeroKind, TdSnapshot, TdTowerKind } from './types';

export class ThreeKingdomsTdApp {
  private root: HTMLElement;
  private sound = new SoundEngine();
  private atlas = new SpriteAtlas();
  private engine: TdEngine;
  private renderer!: TdRenderer;

  private canvasEl!: HTMLCanvasElement;
  private goldEl!: HTMLElement;
  private livesPlaqueEl!: HTMLElement;
  private livesEl!: HTMLElement;
  private waveEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private popoverEl!: HTMLElement;
  private waveBtnEl!: HTMLButtonElement;
  private reinforceBtnEl!: HTMLButtonElement;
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
            <div class="plaque" title="建造防禦塔與招募升級英雄">💰 軍費 <span id="td-gold">260</span></div>
            <div class="plaque lives-ok" id="td-lives-plaque" title="只要有 10 隻敵兵跨越我方據點即敗北">🏯 據點防線 <span id="td-lives">10 / 10</span></div>
            <div class="plaque" title="目前敵軍波次">⚔ 波次 <span id="td-wave">0 / 8</span></div>
          </div>

          <div class="route-pills" title="三國三大路線規劃">
            <button class="route-pill active-shu" id="btn-route-shu">🟢 蜀漢・第一關《涿郡守城戰》</button>
            <button class="route-pill locked" id="btn-route-wei">🔵 曹魏路線（待開放）</button>
            <button class="route-pill locked" id="btn-route-wu">🔴 東吳路線（待開放）</button>
          </div>

          <div class="hud-row">
            <button class="hud-btn" id="btn-td-speed">1×</button>
            <button class="hud-btn active" id="btn-td-bgm" title="背景音樂開關">🎵</button>
            <button class="hud-btn" id="btn-td-pause">⏸</button>
            <button class="hud-btn" id="btn-td-restart" title="重新開始本關">🔄</button>
          </div>
        </header>

        <div class="td-banner hidden" id="td-banner"></div>
        <div class="td-popover hidden" id="td-popover"></div>

        <footer class="td-bottom-dock">
          <button class="dock-wave-btn" id="btn-td-wave">⚔ 開始第 1 波</button>
          <button class="dock-reinforce-btn" id="btn-td-reinforce" title="免費呼叫 2 名蜀軍義勇兵空降道路攔截敵人（快捷鍵 R）">
            📯 徵召援軍 (免費)
          </button>
          <div class="dock-sep"></div>
          <div class="hero-dock-list" id="td-hero-dock">
            <span class="hero-empty-hint">👑 點擊地圖金色【點將台】免費部署關羽！</span>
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
    this.bannerEl = this.root.querySelector('#td-banner')!;
    this.popoverEl = this.root.querySelector('#td-popover')!;
    this.waveBtnEl = this.root.querySelector('#btn-td-wave')!;
    this.reinforceBtnEl = this.root.querySelector('#btn-td-reinforce')!;
    this.heroDockEl = this.root.querySelector('#td-hero-dock')!;
    this.speedBtnEl = this.root.querySelector('#btn-td-speed')!;
    this.bgmBtnEl = this.root.querySelector('#btn-td-bgm')!;
    this.pauseBtnEl = this.root.querySelector('#btn-td-pause')!;
    this.resultOverlayEl = this.root.querySelector('#td-result-overlay')!;
    this.resultModalEl = this.root.querySelector('#td-result-modal')!;
  }

  private bindEvents(): void {
    const unlockOnce = () => {
      this.sound.unlockAndStartBgm('battle');
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });

    this.root.querySelector('#btn-route-wei')?.addEventListener('click', () => {
      this.engine.showBanner('🔵 曹魏路線（官渡固守戰）將於你試完第一關俾意見後接續開發！', 3.5);
    });
    this.root.querySelector('#btn-route-wu')?.addEventListener('click', () => {
      this.engine.showBanner('🔴 東吳路線（赤壁江防戰）將於你試完第一關俾意見後接續開發！', 3.5);
    });

    this.waveBtnEl.addEventListener('click', () => this.engine.callNextWave());
    this.reinforceBtnEl.addEventListener('click', () => this.engine.armReinforcements());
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

      // 1) Armed Reinforcements / Barracks Rally Point placement
      if (this.engine.armedMode === 'reinforce') {
        this.engine.deployReinforcementsAt(wp);
        return;
      }
      if (this.engine.armedMode && typeof this.engine.armedMode === 'object' && this.engine.armedMode.type === 'rally') {
        this.engine.setBarracksRally(this.engine.armedMode.slotId, wp);
        return;
      }

      // 2) Clicking Enemy Gate early-wave badge calls next wave
      if (Math.hypot(wp.x - (ENEMY_SPAWN_POS.x + 24), wp.y - (ENEMY_SPAWN_POS.y - 36)) <= 44) {
        if (this.engine.callNextWave()) return;
      }

      // 3) Check Golden Hero Pedestals (點將台)
      for (const ped of STAGE1_HERO_PEDESTALS) {
        if (Math.hypot(wp.x - ped.pos.x, wp.y - ped.pos.y) <= 34) {
          this.engine.selectPedestal(this.engine.selectedPedestalId === ped.id ? null : ped.id);
          return;
        }
      }

      // 4) Check clicking directly on a deployed Hero on the road -> select their pedestal!
      for (const hero of this.engine.heroes.values()) {
        if (hero.alive && Math.hypot(wp.x - hero.pos.x, wp.y - hero.pos.y) <= 30) {
          this.engine.selectPedestal(hero.pedestalId);
          return;
        }
      }

      // 5) Check Tower Build Slots
      for (const slot of STAGE1_TOWER_SLOTS) {
        if (Math.hypot(wp.x - slot.pos.x, wp.y - slot.pos.y) <= 34) {
          this.engine.selectTowerSlot(this.engine.selectedTowerSlotId === slot.id ? null : slot.id);
          return;
        }
      }

      // Otherwise close open popovers
      this.engine.clearSelections();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        this.engine.callNextWave();
      } else if (e.key.toLowerCase() === 'r') {
        this.engine.armReinforcements();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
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

    if (snap.bannerText) {
      this.bannerEl.textContent = snap.bannerText;
      this.bannerEl.classList.remove('hidden');
    } else {
      this.bannerEl.classList.add('hidden');
    }

    // Wave Call Button
    if (snap.waveIndex < 0) {
      this.waveBtnEl.textContent = '⚔ 開始第 1 波';
      this.waveBtnEl.disabled = false;
    } else if (snap.waveIndex >= snap.totalWaves - 1) {
      this.waveBtnEl.textContent = '🔥 最終波激戰中';
      this.waveBtnEl.disabled = true;
    } else if (snap.canCallWaveEarly) {
      const bonusTxt = snap.earlyCallBonus > 0 ? ` (+${snap.earlyCallBonus}金)` : '';
      const cdTxt = snap.nextWaveCountdown > 0 ? ` ${snap.nextWaveCountdown}s` : '';
      this.waveBtnEl.textContent = `⚡ 提前第 ${snap.waveIndex + 2} 波${bonusTxt}${cdTxt}`;
      this.waveBtnEl.disabled = false;
    } else {
      this.waveBtnEl.textContent = `⚔ 第 ${snap.waveIndex + 1} 波進行中`;
      this.waveBtnEl.disabled = true;
    }

    // Reinforcements Button
    const rfArmed = snap.armedMode === 'reinforce';
    this.reinforceBtnEl.classList.toggle('armed', rfArmed);
    this.reinforceBtnEl.disabled = snap.reinforceCd > 0 || (snap.status !== 'playing' && snap.status !== 'ready');
    this.reinforceBtnEl.textContent =
      snap.reinforceCd > 0
        ? `📯 援軍冷卻 ${Math.ceil(snap.reinforceCd)}s`
        : rfArmed
          ? '📍 請點道路落兵!'
          : '📯 徵召援軍 (免費)';

    this.renderPopover(snap);
    this.renderHeroDock(snap);
    this.renderResultOverlay(snap);
  }

  private renderPopover(snap: TdSnapshot): void {
    const slotId = snap.selectedTowerSlotId;
    const pedId = snap.selectedPedestalId;
    if (!slotId && !pedId) {
      this.popoverEl.classList.add('hidden');
      this.lastPopoverKey = '';
      return;
    }

    const tower = slotId ? this.engine.towers.get(slotId) : null;
    const hero = pedId ? this.engine.heroes.get(pedId) : null;
    const key = [
      slotId ?? '',
      pedId ?? '',
      tower ? `${tower.kind}:${tower.level}` : 'emptyT',
      hero ? `${hero.kind}:${hero.level}:${hero.alive}:${Math.ceil(hero.specialCd)}` : 'emptyH',
      snap.gold,
      this.engine.heroes.size,
    ].join('|');
    if (key === this.lastPopoverKey) return;
    this.lastPopoverKey = key;
    this.popoverEl.classList.remove('hidden');

    if (slotId) {
      if (!tower) {
        this.popoverEl.innerHTML = `
          <div class="pop-head">
            <div class="pop-title">🔨 選擇建造防禦塔（軍費：💰${snap.gold}）</div>
            <button class="pop-close" id="pop-close-x">×</button>
          </div>
          <div class="pop-grid-4">
            ${TD_TOWER_LIST.map((kind) => {
              const def = TD_TOWERS[kind];
              const lv1 = def.levels[0];
              const canBuy = snap.gold >= lv1.cost;
              return `
                <button class="pop-card" data-build-tower="${kind}" ${canBuy ? '' : 'disabled'}>
                  <img class="pop-avatar" src="${SPRITE_DATA_URLS[def.spriteKey]}" alt="${def.label}" />
                  <div style="font-size:12.5px;font-weight:900;">${def.icon} ${def.label}</div>
                  <div class="pop-cost">💰 ${lv1.cost}</div>
                  <div class="pop-role">${def.role}</div>
                  <div class="pop-desc">${lv1.desc}</div>
                </button>
              `;
            }).join('')}
          </div>
        `;
        this.popoverEl.querySelector('#pop-close-x')?.addEventListener('click', () => this.engine.clearSelections());
        this.popoverEl.querySelectorAll<HTMLButtonElement>('[data-build-tower]').forEach((b) => {
          b.addEventListener('click', () => this.engine.buildTower(slotId, b.dataset.buildTower as TdTowerKind));
        });
      } else {
        const def = TD_TOWERS[tower.kind];
        const cur = def.levels[tower.level - 1];
        const next = tower.level === 1 ? def.levels[1] : tower.level === 2 ? def.levels[2] : null;
        const refund = Math.round(tower.totalSpent * 0.72);
        this.popoverEl.innerHTML = `
          <div class="pop-head">
            <div class="pop-title">${def.icon} ${cur.name}（Lv.${tower.level}/3）</div>
            <button class="pop-close" id="pop-close-x">×</button>
          </div>
          <div style="font-size:12px;color:#f3e8d2;margin-bottom:6px;">
            ${cur.desc}
            ${next ? `<br/><strong style="color:#86efac;">下一級【${next.name}】：${next.desc}</strong>` : '<br/><strong style="color:#fde047;">★ 已達最高等級！</strong>'}
          </div>
          <div class="pop-actions-row">
            ${
              next
                ? `<button class="act-btn gold" id="btn-pop-upg" ${snap.gold >= next.cost ? '' : 'disabled'}>⬆ 升級 ${next.name} (💰${next.cost})</button>`
                : ''
            }
            ${
              tower.kind === 'barracks'
                ? `<button class="act-btn blue" id="btn-pop-rally">📍 移動攔截集結點</button>`
                : ''
            }
            <button class="act-btn danger" id="btn-pop-sell">💰 拆除返還 (+${refund})</button>
          </div>
        `;
        this.popoverEl.querySelector('#pop-close-x')?.addEventListener('click', () => this.engine.clearSelections());
        this.popoverEl.querySelector('#btn-pop-upg')?.addEventListener('click', () => this.engine.upgradeTower(slotId));
        this.popoverEl.querySelector('#btn-pop-rally')?.addEventListener('click', () => this.engine.armRallyMode(slotId));
        this.popoverEl.querySelector('#btn-pop-sell')?.addEventListener('click', () => this.engine.sellTower(slotId));
      }
      return;
    }

    if (pedId) {
      const ped = STAGE1_HERO_PEDESTALS.find((p) => p.id === pedId)!;
      if (!hero) {
        this.popoverEl.innerHTML = `
          <div class="pop-head">
            <div class="pop-title">👑 【${ped.name}】派遣蜀漢名將鎮守（軍費：💰${snap.gold}）</div>
            <button class="pop-close" id="pop-close-x">×</button>
          </div>
          <div class="pop-grid-3">
            ${TD_HERO_LIST.map((hk) => {
              const def = TD_HEROES[hk];
              const deployed = this.engine.isHeroDeployed(hk);
              const canBuy = !deployed && snap.gold >= def.deployCost;
              return `
                <button class="pop-card" data-deploy-hero="${hk}" ${canBuy ? '' : 'disabled'}>
                  <img class="pop-avatar" src="${SPRITE_DATA_URLS[def.portraitKey]}" alt="${def.name}" />
                  <div style="font-size:13.5px;font-weight:900;color:${def.color};">${def.name}・${def.title.split('・')[0]}</div>
                  <div class="pop-cost">${deployed ? '✓ 已上陣' : def.deployCost === 0 ? '🎁 免費派遣！' : `💰 ${def.deployCost}`}</div>
                  <div class="pop-role">自動技：${def.autoSkillName}</div>
                  <div class="pop-desc">${def.autoSkillDesc}</div>
                  <div class="pop-role" style="color:#fde047;margin-top:2px;">大招：${def.specialIcon}${def.specialName}</div>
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
        this.popoverEl.innerHTML = `
          <div class="pop-head">
            <div class="pop-title">👑 【${ped.name}】${def.name} Lv.${hero.level}/3（血量 ${Math.round(hero.hp)}/${hero.maxHp}）</div>
            <button class="pop-close" id="pop-close-x">×</button>
          </div>
          <div style="font-size:12px;color:#f3e8d2;line-height:1.45;margin-bottom:6px;">
            <strong style="color:#86efac;">自動攻擊技【${def.autoSkillName}】：</strong>${def.autoSkillDesc}<br/>
            <strong style="color:#fde047;">特別技能【${def.specialIcon} ${def.specialName}】：</strong>${def.specialDesc}
          </div>
          <div class="pop-actions-row">
            <button class="act-btn" id="btn-hero-pop-skill" ${hero.alive && hero.specialCd <= 0 && snap.status === 'playing' ? '' : 'disabled'}>
              ${hero.specialCd > 0 ? `⏳ 冷卻 ${Math.ceil(hero.specialCd)}s` : `${def.specialIcon} 立即施放【${def.specialName}】`}
            </button>
            ${
              nextCost !== null
                ? `<button class="act-btn gold" id="btn-hero-pop-upg" ${snap.gold >= nextCost ? '' : 'disabled'}>⬆ 晉升 Lv.${hero.level + 1} (💰${nextCost})</button>`
                : `<button class="act-btn gold" disabled>★ 名將滿級</button>`
            }
          </div>
        `;
        this.popoverEl.querySelector('#pop-close-x')?.addEventListener('click', () => this.engine.clearSelections());
        this.popoverEl.querySelector('#btn-hero-pop-skill')?.addEventListener('click', () => {
          this.engine.castHeroSpecial(hero.kind);
          this.engine.clearSelections();
        });
        this.popoverEl.querySelector('#btn-hero-pop-upg')?.addEventListener('click', () => this.engine.upgradeHero(pedId));
      }
    }
  }

  private renderHeroDock(snap: TdSnapshot): void {
    const key = snap.heroes
      .map((h) => `${h.kind}:${h.level}:${h.alive}:${Math.ceil(h.specialCd)}:${Math.floor(h.hp / 30)}`)
      .join('|') + `|${snap.status}`;
    if (key === this.lastHeroDockKey) return;
    this.lastHeroDockKey = key;

    if (snap.heroes.length === 0) {
      this.heroDockEl.innerHTML = `<span class="hero-empty-hint">👑 點擊地圖金色【點將台】免費部署關羽！</span>`;
      return;
    }

    this.heroDockEl.innerHTML = snap.heroes
      .map((h, i) => {
        const ready = h.alive && h.specialCd <= 0 && snap.status === 'playing';
        const btnLabel = !h.alive
          ? `復活 ${h.respawnTimer}s`
          : h.specialCd > 0
            ? `${Math.ceil(h.specialCd)}s`
            : `${h.specialIcon} 施放[${i + 1}]`;
        return `
          <div class="hero-skill-card">
            <img src="${SPRITE_DATA_URLS[h.portraitKey]}" alt="${h.name}" />
            <div style="display:flex;flex-direction:column;gap:2px;">
              <div style="font-size:11.5px;font-weight:900;color:#fef08a;">${h.name} Lv.${h.level}</div>
              <div style="font-size:10px;color:#86efac;">${h.alive ? `HP ${h.hp}/${h.maxHp}` : '負傷撤退'}</div>
            </div>
            <button class="hero-skill-btn" data-cast-hero="${h.kind}" ${ready ? '' : 'disabled'} title="${h.specialName}">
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
      <div style="font-size:12px;font-weight:900;color:${isWin ? '#86efac' : '#fca5a5'};">
        ${isWin ? '蜀漢路線・第一關捷報！' : '據點失守（10 隻敵兵突破防線）'}
      </div>
      <h2>${isWin ? '🎉 守住涿郡城！' : '💔 防線告破'}</h2>
      <div class="td-stars">${stars}</div>
      <p style="font-size:13px;color:#e7dec8;margin:0 0 10px;">
        ${isWin ? '成功擊潰黃巾渠帥程遠志 8 波大軍！你覺得呢個塔防玩法嘅節奏、點將台英雄同派兵感覺點？' : '黃巾大軍突破了 10 條防線！試下多建【義勇兵營】攔路，並配合【火計壇】破重盾同英雄特別技！'}
      </p>
      <div class="td-stats-grid">
        <div class="td-stat"><div class="v">${snap.lives}/${snap.maxLives}</div><div class="l">剩餘防線</div></div>
        <div class="td-stat"><div class="v">${snap.kills}</div><div class="l">殲滅敵軍</div></div>
        <div class="td-stat"><div class="v">${Math.max(0, snap.waveIndex + 1)}/${snap.totalWaves}</div><div class="l">抵禦波次</div></div>
      </div>
      <button class="act-btn gold" id="btn-td-retry" style="width:100%;padding:11px;font-size:15px;">⚔ 再守一次涿郡！</button>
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
