import type { SoundEngine } from '../engine/audio';
import {
  ENEMY_SPAWN_POS,
  SHU_GATE_POS,
  STAGE1_HERO_PEDESTALS,
  STAGE1_PATH,
  STAGE1_WAVES,
  TD_ENEMIES,
  TD_HEROES,
  TD_MAX_LIVES,
  TD_START_GOLD,
} from './data';
import type {
  EnemyEntity,
  FriendlySoldier,
  HeroInstance,
  TdEffect,
  TdEnemyKind,
  TdFloatingText,
  TdHeroKind,
  TdProjectile,
  TdSnapshot,
  TdStatus,
  Vec2,
} from './types';

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function nearestPointOnRoad(p: Vec2): { point: Vec2; segIndex: number; distance: number } {
  let bestDist = Infinity;
  let bestPt: Vec2 = { ...STAGE1_PATH[0] };
  let bestSeg = 0;

  for (let i = 0; i < STAGE1_PATH.length - 1; i++) {
    const a = STAGE1_PATH[i];
    const b = STAGE1_PATH[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 0 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq, 0, 1) : 0;
    const proj = { x: a.x + dx * t, y: a.y + dy * t };
    const d = dist(p, proj);
    if (d < bestDist) {
      bestDist = d;
      bestPt = proj;
      bestSeg = i;
    }
  }
  return { point: bestPt, segIndex: bestSeg, distance: bestDist };
}

interface PendingSpawn {
  timeRemaining: number;
  kind: TdEnemyKind;
}

export class TdEngine {
  public status: TdStatus = 'ready';
  public gold = TD_START_GOLD;
  public lives = TD_MAX_LIVES;
  public leaks = 0;
  public kills = 0;
  public speedMultiplier: 1 | 2 = 1;

  public waveIndex = -1;
  public waveInProgress = false;
  public nextWaveCountdown = 0;
  private spawnQueue: PendingSpawn[] = [];
  private garrisonTimer = 0;

  public reinforceCd = 0;
  public readonly reinforceMaxCd = 14;
  public armedMode: null | 'reinforce' = null;
  public selectedPedestalId: string | null = null;

  public heroes = new Map<string, HeroInstance>(); // keyed by pedestalId
  public soldiers: FriendlySoldier[] = [];
  public enemies: EnemyEntity[] = [];
  public projectiles: TdProjectile[] = [];
  public effects: TdEffect[] = [];
  public floatingTexts: TdFloatingText[] = [];

  public bannerText: string | null = null;
  private bannerTimer = 0;

  public gateFlashTimer = 0;
  public screenShake = 0;
  public elapsedSec = 0;

  private nextId = 1;
  private uiEmitAcc = 0;
  private sound: SoundEngine;
  private onSnapshot: (snap: TdSnapshot) => void;

  constructor(sound: SoundEngine, onSnapshot: (snap: TdSnapshot) => void) {
    this.sound = sound;
    this.onSnapshot = onSnapshot;
  }

  public reset(): void {
    this.status = 'ready';
    this.gold = TD_START_GOLD;
    this.lives = TD_MAX_LIVES;
    this.leaks = 0;
    this.kills = 0;
    this.speedMultiplier = 1;
    this.waveIndex = -1;
    this.waveInProgress = false;
    this.nextWaveCountdown = 0;
    this.spawnQueue = [];
    this.garrisonTimer = 0;
    this.reinforceCd = 0;
    this.armedMode = null;
    this.selectedPedestalId = null;
    this.heroes.clear();
    this.soldiers = [];
    this.enemies = [];
    this.projectiles = [];
    this.effects = [];
    this.floatingTexts = [];
    this.gateFlashTimer = 0;
    this.screenShake = 0;
    this.elapsedSec = 0;
    this.showBanner('⚔ 戰前佈陣：點擊任意【八卦點將台】免費部署關羽並招募名將，靠英雄擊退 8 波黃巾大軍！', 7.5);
    this.emitSnapshot();
  }

  public showBanner(text: string, duration = 4.2): void {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  public toggleSpeed(): void {
    this.speedMultiplier = this.speedMultiplier === 1 ? 2 : 1;
    this.emitSnapshot();
  }

  public togglePause(): void {
    if (this.status === 'playing') {
      this.status = 'paused';
      this.emitSnapshot();
    } else if (this.status === 'paused') {
      this.status = 'playing';
      this.emitSnapshot();
    }
  }

  public selectPedestal(pedestalId: string | null): void {
    this.selectedPedestalId = pedestalId;
    if (pedestalId) this.armedMode = null;
    this.emitSnapshot();
  }

  public clearSelections(): void {
    this.selectedPedestalId = null;
    this.armedMode = null;
    this.emitSnapshot();
  }

  public isHeroDeployed(kind: TdHeroKind): boolean {
    for (const h of this.heroes.values()) {
      if (h.kind === kind) return true;
    }
    return false;
  }

  /* =========================================================
     HERO PEDESTAL DEPLOYMENT, UPGRADE, RECALL & SPECIAL SKILLS
     ========================================================= */
  public deployHero(pedestalId: string, kind: TdHeroKind): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    if (this.heroes.has(pedestalId)) return false;
    if (this.isHeroDeployed(kind)) return false;
    const ped = STAGE1_HERO_PEDESTALS.find((p) => p.id === pedestalId);
    if (!ped) return false;

    const def = TD_HEROES[kind];
    if (this.gold < def.deployCost) return false;
    this.gold -= def.deployCost;

    // Ranged / Strategist heroes stand proudly on the Pedestal dais; Melee heroes step onto the road guardAnchor!
    const homePos = def.style === 'melee' ? { ...ped.guardAnchor } : { ...ped.pos };

    const hero: HeroInstance = {
      pedestalId,
      kind,
      level: 1,
      pos: { ...homePos },
      pedestalPos: { ...ped.pos },
      anchorPos: { ...homePos },
      hp: def.maxHp,
      maxHp: def.maxHp,
      alive: true,
      respawnTimer: 0,
      attackTimer: 0.15,
      attackAnim: 0,
      attackCounter: 0,
      specialCd: 0,
      invulnTimer: 0,
      facingLeft: true,
      blockedEnemyIds: [],
      totalSpent: def.deployCost,
      hitFlash: 0,
    };
    this.heroes.set(pedestalId, hero);
    this.selectedPedestalId = null;
    this.sound.playHorn();
    this.addEffect('spawn', homePos, 54, def.color, 0.65);
    this.addFloatText(homePos, `⚔ ${def.name}・${def.title} 鎮守【${ped.name}】！`, def.color, true);
    this.emitSnapshot();
    return true;
  }

  public upgradeHero(pedestalId: string): boolean {
    const hero = this.heroes.get(pedestalId);
    if (!hero || hero.level >= 3) return false;
    const def = TD_HEROES[hero.kind];
    const cost = def.upgradeCosts[hero.level - 1];
    if (this.gold < cost) return false;

    this.gold -= cost;
    hero.totalSpent += cost;
    hero.level = (hero.level + 1) as 2 | 3;
    const mult = 1 + (hero.level - 1) * 0.36;
    hero.maxHp = Math.round(def.maxHp * mult);
    hero.hp = hero.maxHp;
    this.selectedPedestalId = null;
    this.sound.playHorn();
    this.addEffect('heal', hero.pos, 52, '#fde047', 0.6);
    this.addFloatText(hero.pos, `★ ${def.name} 突破 Lv.${hero.level}！`, '#fef08a', true);
    this.emitSnapshot();
    return true;
  }

  /** Recall hero from pedestal to redeploy elsewhere (refunds 80% spent gold) */
  public recallHero(pedestalId: string): boolean {
    const hero = this.heroes.get(pedestalId);
    if (!hero) return false;
    const refund = Math.round(hero.totalSpent * 0.8);
    this.gold += refund;
    this.releaseEnemyEngagement('hero', hero.kind);
    this.heroes.delete(pedestalId);
    this.selectedPedestalId = null;
    this.sound.playDeploy(false);
    this.addFloatText(hero.pos, `↩ ${TD_HEROES[hero.kind].name} 調離 (+${refund}金)`, '#fde047');
    this.emitSnapshot();
    return true;
  }

  public castHeroSpecial(heroKind: TdHeroKind): boolean {
    if (this.status !== 'playing') return false;
    let hero: HeroInstance | null = null;
    for (const h of this.heroes.values()) {
      if (h.kind === heroKind) {
        hero = h;
        break;
      }
    }
    if (!hero || !hero.alive || hero.specialCd > 0) return false;

    const def = TD_HEROES[hero.kind];
    const lvScale = 1 + (hero.level - 1) * 0.42;
    hero.specialCd = def.specialCooldown;
    hero.attackAnim = 1;
    this.screenShake = Math.max(this.screenShake, 8);
    this.sound.playHorn();

    if (hero.kind === 'guanyu') {
      const radius = 170;
      const dmg = Math.round(360 * lvScale);
      this.addEffect('dragon_slash', hero.pos, radius, '#22c55e', 0.78);
      this.addFloatText(hero.pos, '🐉 青龍偃月・斬將奪旗！', '#4ade80', true);
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(hero.pos, e.pos) <= radius + e.radius) {
          if (!TD_ENEMIES[e.kind].isBoss && e.hp / e.maxHp <= 0.25) {
            this.damageEnemy(e, e.hp + 99, true, 0);
            this.addFloatText(e.pos, '⚔ 一刀斬殺!', '#fde047', true);
          } else {
            this.damageEnemy(e, dmg, true, 0);
          }
        }
      }
    } else if (hero.kind === 'zhangfei') {
      const radius = 175;
      const dmg = Math.round(150 * lvScale);
      this.addEffect('roar', hero.pos, radius, '#ef4444', 0.8);
      this.addFloatText(hero.pos, '💢 燕人張翼德在此！', '#fca5a5', true);
      const healAmt = Math.round(hero.maxHp * 0.45);
      hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
      this.addEffect('heal', hero.pos, 50, '#4ade80', 0.55);
      this.addFloatText({ x: hero.pos.x, y: hero.pos.y - 24 }, `+${healAmt} 血`, '#86efac');
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(hero.pos, e.pos) <= radius + e.radius) {
          e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? 2.0 : 3.4);
          e.armorBreakTimer = Math.max(e.armorBreakTimer, 6.0);
          this.damageEnemy(e, dmg, true, 0);
        }
      }
    } else if (hero.kind === 'huangzhong') {
      // 百步穿楊・萬箭破軍: Rain 10 armor-piercing golden arrows across his massive range!
      const targets = this.enemies
        .filter((e) => e.hp > 0 && dist(hero.pos, e.pos) <= def.attackRange + 50)
        .sort((a, b) => b.distanceTraveled - a.distanceTraveled);
      this.addEffect('arrow_rain', targets[0]?.pos ?? hero.pos, 150, '#f59e0b', 0.78);
      this.addFloatText(hero.pos, '🏹 百步穿楊・萬箭破軍！', '#fde047', true);
      const arrowDmg = Math.round(108 * lvScale);
      if (targets.length > 0) {
        for (let i = 0; i < 10; i++) {
          const t = targets[i % targets.length];
          this.projectiles.push({
            id: this.nextId++,
            kind: 'fire_arrow',
            from: { x: hero.pos.x + (Math.random() - 0.5) * 18, y: hero.pos.y - 28 },
            pos: { x: hero.pos.x, y: hero.pos.y - 28 },
            targetPos: { x: t.pos.x + (Math.random() - 0.5) * 14, y: t.pos.y + (Math.random() - 0.5) * 14 },
            targetEnemyId: t.id,
            progress: -i * 0.06,
            duration: 0.24,
            arcHeight: 62,
            damage: arrowDmg,
            splashRadius: 28,
            armorPierce: true,
            burnDps: 14,
          });
        }
      }
    } else if (hero.kind === 'zhuge') {
      // 借東風・八陣天雷: Massive magic fire + lightning storm centered on the densest enemy cluster in range!
      const inRange = this.enemies.filter((e) => e.hp > 0 && dist(hero.pos, e.pos) <= def.attackRange + 50);
      const center = inRange.length > 0 ? inRange[0].pos : hero.pos;
      const radius = 185;
      const dmg = Math.round(285 * lvScale);
      this.sound.playThunder();
      this.addEffect('bagua_storm', center, radius, '#a855f7', 0.92);
      this.addFloatText(hero.pos, '⚡ 借東風・八陣天雷！', '#d8b4fe', true);
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(center, e.pos) <= radius + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 4.0);
          e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? 1.0 : 1.6);
          this.damageEnemy(e, dmg, true, Math.round(28 * lvScale));
        }
      }
    } else if (hero.kind === 'zhaoyun') {
      const radius = 185;
      const strikeDmg = Math.round(112 * lvScale);
      hero.invulnTimer = 3.2;
      this.addEffect('lightning', hero.pos, radius, '#38bdf8', 0.72);
      this.addFloatText(hero.pos, '🌀 七進七出・銀龍破陣！', '#7dd3fc', true);
      const targets = this.enemies
        .filter((e) => e.hp > 0 && dist(hero.pos, e.pos) <= radius + e.radius)
        .sort((a, b) => b.distanceTraveled - a.distanceTraveled);
      if (targets.length > 0) {
        for (let i = 0; i < 7; i++) {
          const t = targets[i % targets.length];
          if (t.hp <= 0) continue;
          this.damageEnemy(t, strikeDmg, true, 0);
          t.armorBreakTimer = Math.max(t.armorBreakTimer, 4.5);
          this.addEffect('slash', t.pos, 36, '#7dd3fc', 0.38);
        }
      }
    } else if (hero.kind === 'machao') {
      // 錦馬奔雷・踏破連營: Golden lightning lance storm crushing & stunning wide area!
      const radius = 185;
      const dmg = Math.round(310 * lvScale);
      this.sound.playExplosion(true);
      this.addEffect('lance_charge', hero.pos, radius, '#facc15', 0.82);
      this.addFloatText(hero.pos, '🐎 錦馬奔雷・踏破連營！', '#fde047', true);
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(hero.pos, e.pos) <= radius + e.radius) {
          e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? 1.3 : 2.3);
          this.damageEnemy(e, dmg, true, 0);
        }
      }
    }

    this.emitSnapshot();
    return true;
  }

  /* =========================================================
     FRIENDLY GARRISON PATROLS & FREE REINFORCEMENTS ("我方亦會派兵")
     ========================================================= */
  public armReinforcements(): void {
    if (this.status !== 'playing' && this.status !== 'ready') return;
    if (this.reinforceCd > 0) return;
    if (this.armedMode === 'reinforce') {
      this.armedMode = null;
    } else {
      this.armedMode = 'reinforce';
      this.selectedPedestalId = null;
      this.showBanner('📯 點擊道路任何位置，免費空降 2 名蜀漢玄甲精兵攔截敵人！', 3.5);
    }
    this.emitSnapshot();
  }

  public deployReinforcementsAt(worldPos: Vec2): boolean {
    if (this.reinforceCd > 0) return false;
    const road = nearestPointOnRoad(worldPos);
    const pos = road.distance <= 120 ? road.point : worldPos;
    this.reinforceCd = this.reinforceMaxCd;
    this.armedMode = null;

    const offsets: Vec2[] = [
      { x: -16, y: -10 },
      { x: 16, y: 10 },
    ];
    for (let i = 0; i < 2; i++) {
      const p = { x: pos.x + offsets[i].x, y: pos.y + offsets[i].y };
      this.soldiers.push({
        id: this.nextId++,
        source: 'reinforce',
        kind: i === 0 ? 'shu_shield' : 'shu_spear',
        pos: p,
        rallyPos: p,
        hp: 290 + Math.max(0, this.waveIndex) * 24,
        maxHp: 290 + Math.max(0, this.waveIndex) * 24,
        damage: 28 + Math.max(0, this.waveIndex) * 3,
        armor: 0.3,
        speed: 96,
        attackTimer: 0.1,
        attackAnim: 0,
        facingLeft: true,
        blockedEnemyId: null,
        lifetime: 25,
        hitFlash: 0,
      });
    }
    this.sound.playHorn();
    this.addEffect('spawn', pos, 46, '#4ade80', 0.55);
    this.addFloatText(pos, '📯 玄甲援軍殺到！', '#86efac', true);
    this.emitSnapshot();
    return true;
  }

  private spawnGarrisonPatrol(count = 2): void {
    for (let i = 0; i < count; i++) {
      const startPos = {
        x: SHU_GATE_POS.x - 24 - i * 18,
        y: SHU_GATE_POS.y + (i === 0 ? -10 : 10),
      };
      this.soldiers.push({
        id: this.nextId++,
        source: 'garrison',
        kind: i === 0 ? 'shu_shield' : 'shu_spear',
        pos: startPos,
        rallyPos: { ...ENEMY_SPAWN_POS },
        pathIdx: STAGE1_PATH.length - 2,
        hp: 245 + Math.max(0, this.waveIndex) * 24,
        maxHp: 245 + Math.max(0, this.waveIndex) * 24,
        damage: 22 + Math.max(0, this.waveIndex) * 3,
        armor: 0.28,
        speed: 60,
        attackTimer: 0.2,
        attackAnim: 0,
        facingLeft: true,
        blockedEnemyId: null,
        lifetime: 60,
        hitFlash: 0,
      });
    }
    this.addEffect('spawn', { x: SHU_GATE_POS.x - 28, y: SHU_GATE_POS.y }, 36, '#4ade80', 0.45);
    this.addFloatText({ x: SHU_GATE_POS.x - 40, y: SHU_GATE_POS.y - 28 }, '🛡 玄甲守軍出城迎戰!', '#bbf7d0');
  }

  /* =========================================================
     WAVE LAUNCH & EARLY CALL BONUS
     ========================================================= */
  public callNextWave(): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    const nextIdx = this.waveIndex + 1;
    if (nextIdx >= STAGE1_WAVES.length) return false;
    if (this.waveInProgress && this.spawnQueue.length > 0) return false;

    if (this.waveIndex >= 0 && this.nextWaveCountdown > 1) {
      const bonus = Math.max(10, Math.round(this.nextWaveCountdown * 2.5));
      this.gold += bonus;
      this.addFloatText(
        { x: ENEMY_SPAWN_POS.x + 56, y: ENEMY_SPAWN_POS.y - 22 },
        `⚡ 提前開波 +${bonus} 軍費!`,
        '#fde047',
        true
      );
    }

    if (this.status === 'ready') {
      this.status = 'playing';
      // Helpful UX: if player hits Start Wave 1 without placing any Hero yet, auto-deploy free Guan Yu at West Pedestal!
      if (this.heroes.size === 0) {
        this.deployHero('ped_west', 'guanyu');
      }
    }

    this.waveIndex = nextIdx;
    this.waveInProgress = true;
    this.nextWaveCountdown = 0;
    this.garrisonTimer = 17;

    const wdef = STAGE1_WAVES[this.waveIndex];
    this.spawnQueue = [];
    for (const grp of wdef.groups) {
      for (let i = 0; i < grp.count; i++) {
        this.spawnQueue.push({
          timeRemaining: grp.startDelay + i * grp.interval,
          kind: grp.kind,
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.timeRemaining - b.timeRemaining);

    // Our Shu Fortress dispatches friendly garrison vanguard troops each wave!
    this.spawnGarrisonPatrol(2);

    this.sound.playHorn();
    this.showBanner(`${wdef.title} — ${wdef.warning}`, 5.5);
    this.emitSnapshot();
    return true;
  }

  /* =========================================================
     MAIN SIMULATION TICK
     ========================================================= */
  public update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05) * (this.status === 'playing' ? this.speedMultiplier : 1);
    this.elapsedSec += Math.min(rawDt, 0.05);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= Math.min(rawDt, 0.05);
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.gateFlashTimer > 0) this.gateFlashTimer = Math.max(0, this.gateFlashTimer - rawDt);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - rawDt * 22);

    if (this.status !== 'playing') {
      this.tickEffectsAndFloats(Math.min(rawDt, 0.05));
      this.uiEmitAcc += rawDt;
      if (this.uiEmitAcc >= 0.15) {
        this.uiEmitAcc = 0;
        this.emitSnapshot();
      }
      return;
    }

    if (this.reinforceCd > 0) {
      this.reinforceCd = Math.max(0, this.reinforceCd - dt);
    }

    this.updateWaves(dt);
    this.updateHeroes(dt);
    this.updateSoldiers(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.tickEffectsAndFloats(dt);

    if (this.lives <= 0) {
      this.lives = 0;
      this.status = 'defeat';
      this.sound.playDrum(68, 0.38, 0.3);
      this.showBanner('💔 10 名敵兵已突破涿郡雄關！防線失守！', 10);
      this.emitSnapshot();
      return;
    }

    if (
      this.waveIndex === STAGE1_WAVES.length - 1 &&
      this.waveInProgress &&
      this.spawnQueue.length === 0 &&
      this.enemies.length === 0
    ) {
      this.waveInProgress = false;
      this.status = 'victory';
      this.sound.playVictory();
      this.showBanner('🏆 英雄大捷！蜀漢名將守住涿郡烽火雄關！', 10);
      this.emitSnapshot();
      return;
    }

    this.uiEmitAcc += rawDt;
    if (this.uiEmitAcc >= 0.1) {
      this.uiEmitAcc = 0;
      this.emitSnapshot();
    }
  }

  private updateWaves(dt: number): void {
    if (this.waveInProgress) {
      for (const item of this.spawnQueue) item.timeRemaining -= dt;
      while (this.spawnQueue.length > 0 && this.spawnQueue[0].timeRemaining <= 0) {
        this.spawnEnemy(this.spawnQueue.shift()!.kind);
      }

      this.garrisonTimer -= dt;
      if (this.garrisonTimer <= 0 && (this.spawnQueue.length > 0 || this.enemies.length >= 3)) {
        this.garrisonTimer = 18;
        this.spawnGarrisonPatrol(2);
      }

      if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
        this.waveInProgress = false;
        const cleared = STAGE1_WAVES[this.waveIndex];
        if (cleared) {
          this.gold += cleared.clearBonus;
          this.addFloatText(
            { x: SHU_GATE_POS.x - 50, y: SHU_GATE_POS.y - 38 },
            `🏆 波次全殲 +${cleared.clearBonus} 軍費!`,
            '#fde047',
            true
          );
        }
        if (this.waveIndex < STAGE1_WAVES.length - 1) {
          this.nextWaveCountdown = 12;
          const upcoming = STAGE1_WAVES[this.waveIndex + 1];
          this.showBanner(`✅ 第 ${this.waveIndex + 1} 波擊退！12 秒後【${upcoming.title}】來襲（可提前開波拿獎金）`, 5);
        }
      }
    } else if (this.waveIndex >= 0 && this.waveIndex < STAGE1_WAVES.length - 1) {
      this.nextWaveCountdown -= dt;
      if (this.nextWaveCountdown <= 0) this.callNextWave();
    }
  }

  private spawnEnemy(kind: TdEnemyKind): void {
    const def = TD_ENEMIES[kind];
    const jitterY = (Math.random() - 0.5) * 18;
    this.enemies.push({
      id: this.nextId++,
      kind,
      pos: { x: ENEMY_SPAWN_POS.x, y: ENEMY_SPAWN_POS.y + jitterY },
      pathIndex: 1,
      distanceTraveled: 0,
      hp: def.maxHp,
      maxHp: def.maxHp,
      speed: def.speed,
      damage: def.damage,
      armor: def.armor,
      reward: def.reward,
      radius: def.radius,
      attackTimer: 0.4,
      attackAnim: 0,
      facingLeft: false,
      engagedByType: null,
      engagedById: null,
      burnTimer: 0,
      burnDps: 0,
      slowTimer: 0,
      stunTimer: 0,
      armorBreakTimer: 0,
      hitFlash: 0,
    });
    if (def.isBoss) {
      this.sound.playHorn();
      this.showBanner(`👹 強敵臨關：【${def.name}】親自領軍殺來！`, 5);
    }
  }

  private updateHeroes(dt: number): void {
    for (const hero of this.heroes.values()) {
      const def = TD_HEROES[hero.kind];
      if (hero.specialCd > 0) hero.specialCd = Math.max(0, hero.specialCd - dt);
      if (hero.invulnTimer > 0) hero.invulnTimer = Math.max(0, hero.invulnTimer - dt);
      if (hero.attackAnim > 0) hero.attackAnim = Math.max(0, hero.attackAnim - dt * 3.8);
      if (hero.hitFlash > 0) hero.hitFlash = Math.max(0, hero.hitFlash - dt * 4);

      if (!hero.alive) {
        hero.respawnTimer -= dt;
        if (hero.respawnTimer <= 0) {
          hero.alive = true;
          hero.hp = hero.maxHp;
          hero.pos = { ...hero.anchorPos };
          hero.blockedEnemyIds = [];
          this.addEffect('heal', hero.pos, 46, def.color, 0.55);
          this.addFloatText(hero.pos, `⚔ ${def.name} 重返點將台！`, '#fde047', true);
        }
        continue;
      }

      const lvDmg = Math.round(def.damage * (1 + (hero.level - 1) * 0.36));

      // === RANGED / STRATEGIST HEROES (黃忠 / 諸葛亮) ===
      if (def.style !== 'melee') {
        hero.attackTimer -= dt;
        if (hero.attackTimer <= 0) {
          let target: EnemyEntity | null = null;
          let bestProg = -1;
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (dist(hero.pos, e.pos) <= def.attackRange + e.radius) {
              if (e.distanceTraveled > bestProg) {
                bestProg = e.distanceTraveled;
                target = e;
              }
            }
          }
          if (target) {
            hero.facingLeft = target.pos.x < hero.pos.x;
            hero.attackTimer = def.attackInterval * (hero.level === 3 ? 0.88 : 1);
            hero.attackAnim = 1;
            hero.attackCounter++;
            this.executeRangedHeroAttack(hero, target, lvDmg);
          }
        }
        continue;
      }

      // === MELEE VANGUARD HEROES (關羽 / 張飛 / 趙雲 / 馬超) ===
      hero.blockedEnemyIds = hero.blockedEnemyIds.filter((eid) => {
        const e = this.enemies.find((x) => x.id === eid && x.hp > 0);
        if (!e) return false;
        if (dist(e.pos, hero.anchorPos) > def.attackRange + 42) {
          if (e.engagedByType === 'hero' && e.engagedById === hero.kind) {
            e.engagedByType = null;
            e.engagedById = null;
          }
          return false;
        }
        return true;
      });

      if (hero.blockedEnemyIds.length < def.blockCount) {
        const candidates = this.enemies
          .filter((e) => e.hp > 0 && e.engagedById === null && dist(e.pos, hero.anchorPos) <= def.attackRange)
          .sort((a, b) => b.distanceTraveled - a.distanceTraveled);
        for (const e of candidates) {
          if (hero.blockedEnemyIds.length >= def.blockCount) break;
          e.engagedByType = 'hero';
          e.engagedById = hero.kind;
          hero.blockedEnemyIds.push(e.id);
        }
      }

      let target: EnemyEntity | null = null;
      if (hero.blockedEnemyIds.length > 0) {
        target = this.enemies.find((x) => x.id === hero.blockedEnemyIds[0] && x.hp > 0) ?? null;
      }
      if (!target) {
        let bestD = def.attackRange;
        for (const e of this.enemies) {
          if (e.hp <= 0) continue;
          const d = dist(e.pos, hero.anchorPos);
          if (d <= bestD) {
            bestD = d;
            target = e;
          }
        }
      }

      if (target) {
        const d = dist(hero.pos, target.pos);
        hero.facingLeft = target.pos.x < hero.pos.x;
        if (d > 28 + target.radius * 0.4) {
          const step = Math.min(d - 24, def.moveSpeed * dt);
          const ang = Math.atan2(target.pos.y - hero.pos.y, target.pos.x - hero.pos.x);
          hero.pos.x += Math.cos(ang) * step;
          hero.pos.y += Math.sin(ang) * step;
        } else {
          hero.attackTimer -= dt;
          if (hero.attackTimer <= 0) {
            hero.attackTimer = def.attackInterval * (hero.level === 3 ? 0.9 : 1);
            hero.attackAnim = 1;
            hero.attackCounter++;
            this.executeMeleeHeroAttack(hero, target, lvDmg);
          }
        }
      } else {
        const dHome = dist(hero.pos, hero.anchorPos);
        if (dHome > 4) {
          const step = Math.min(dHome, def.moveSpeed * 0.85 * dt);
          const ang = Math.atan2(hero.anchorPos.y - hero.pos.y, hero.anchorPos.x - hero.pos.x);
          hero.pos.x += Math.cos(ang) * step;
          hero.pos.y += Math.sin(ang) * step;
          hero.facingLeft = hero.anchorPos.x < hero.pos.x;
        }
        if (hero.hp < hero.maxHp) {
          hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.065 * dt);
        }
      }
    }
  }

  private executeRangedHeroAttack(hero: HeroInstance, target: EnemyEntity, baseDmg: number): void {
    if (hero.kind === 'huangzhong') {
      const isCritAuto = hero.attackCounter % 3 === 0;
      this.sound.playArrow();
      if (isCritAuto) {
        this.addFloatText(hero.pos, '🔥 烈焰貫穿箭!', '#fde047');
      }
      this.projectiles.push({
        id: this.nextId++,
        kind: isCritAuto ? 'fire_arrow' : 'gold_arrow',
        from: { x: hero.pos.x, y: hero.pos.y - 24 },
        pos: { x: hero.pos.x, y: hero.pos.y - 24 },
        targetPos: { ...target.pos },
        targetEnemyId: target.id,
        progress: 0,
        duration: 0.21,
        arcHeight: isCritAuto ? 24 : 30,
        damage: isCritAuto ? Math.round(baseDmg * 2.1) : baseDmg,
        splashRadius: isCritAuto ? 38 : 0,
        armorPierce: isCritAuto,
        burnDps: isCritAuto ? 18 : 0,
      });
    } else if (hero.kind === 'zhuge') {
      const isChainLightning = hero.attackCounter % 3 === 0;
      if (isChainLightning) {
        this.sound.playThunder();
        this.addEffect('lightning', target.pos, 96, '#c084fc', 0.48);
        this.addFloatText(hero.pos, '⚡ 八卦連環雷!', '#e9d5ff');
        const chainTargets = this.enemies
          .filter((e) => e.hp > 0 && dist(target.pos, e.pos) <= 125)
          .slice(0, 4);
        for (const e of chainTargets) {
          e.slowTimer = Math.max(e.slowTimer, 2.4);
          this.damageEnemy(e, Math.round(baseDmg * 1.35), true, 16);
        }
      } else {
        this.sound.playTactic('fire');
        this.projectiles.push({
          id: this.nextId++,
          kind: 'bagua_orb',
          from: { x: hero.pos.x, y: hero.pos.y - 26 },
          pos: { x: hero.pos.x, y: hero.pos.y - 26 },
          targetPos: { ...target.pos },
          targetEnemyId: target.id,
          progress: 0,
          duration: 0.3,
          arcHeight: 34,
          damage: baseDmg,
          splashRadius: 42,
          armorPierce: true,
          burnDps: 14,
          slowSec: 1.4,
        });
      }
    }
  }

  private executeMeleeHeroAttack(hero: HeroInstance, target: EnemyEntity, baseDmg: number): void {
    this.sound.playClash();
    if (hero.kind === 'guanyu') {
      this.addEffect('slash', target.pos, 48, '#22c55e', 0.32);
      for (const e of this.enemies) {
        if (e.hp > 0 && dist(target.pos, e.pos) <= 62) {
          this.damageEnemy(e, e.id === target.id ? baseDmg : Math.round(baseDmg * 0.7), false, 0);
        }
      }
      if (hero.attackCounter % 3 === 0) {
        this.addEffect('dragon_slash', target.pos, 96, '#4ade80', 0.48);
        this.addFloatText(hero.pos, '🐉 青龍刀氣!', '#86efac');
        for (const e of this.enemies) {
          if (e.hp > 0 && dist(hero.pos, e.pos) <= 122) {
            this.damageEnemy(e, Math.round(baseDmg * 1.85), true, 0);
          }
        }
      }
    } else if (hero.kind === 'zhangfei') {
      this.damageEnemy(target, baseDmg, false, 0);
      this.addEffect('slash', target.pos, 36, '#ef4444', 0.28);
      if (hero.attackCounter % 4 === 0) {
        this.addEffect('roar', hero.pos, 102, '#f87171', 0.45);
        this.addFloatText(hero.pos, '💢 喝退震波!', '#fca5a5');
        for (const e of this.enemies) {
          if (e.hp > 0 && dist(hero.pos, e.pos) <= 104) {
            e.slowTimer = Math.max(e.slowTimer, 3.0);
            this.damageEnemy(e, Math.round(baseDmg * 0.95), true, 0);
          }
        }
      }
    } else if (hero.kind === 'zhaoyun') {
      this.damageEnemy(target, baseDmg, false, 0);
      if (hero.attackCounter % 4 === 0) {
        this.addEffect('lightning', target.pos, 84, '#38bdf8', 0.4);
        this.addFloatText(hero.pos, '⚡ 銀龍穿刺!', '#7dd3fc');
        const nearby = this.enemies.filter((e) => e.hp > 0 && dist(hero.pos, e.pos) <= 122).slice(0, 4);
        for (const e of nearby) this.damageEnemy(e, Math.round(baseDmg * 1.7), true, 0);
      }
    } else if (hero.kind === 'machao') {
      // Heavy splash lance strike + every 3rd hit triggers golden thunder shock stun!
      this.addEffect('slash', target.pos, 48, '#facc15', 0.3);
      for (const e of this.enemies) {
        if (e.hp > 0 && dist(target.pos, e.pos) <= 58) {
          this.damageEnemy(e, e.id === target.id ? baseDmg : Math.round(baseDmg * 0.65), false, 0);
        }
      }
      if (hero.attackCounter % 3 === 0) {
        this.addEffect('lance_charge', target.pos, 96, '#fde047', 0.48);
        this.addFloatText(hero.pos, '⚡ 西涼雷槍衝!', '#fef08a');
        for (const e of this.enemies) {
          if (e.hp > 0 && dist(target.pos, e.pos) <= 98) {
            e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? 0.5 : 1.0);
            this.damageEnemy(e, Math.round(baseDmg * 1.45), true, 0);
          }
        }
      }
    }
  }

  private updateSoldiers(dt: number): void {
    const aliveSoldiers: FriendlySoldier[] = [];

    for (const s of this.soldiers) {
      if (s.attackAnim > 0) s.attackAnim = Math.max(0, s.attackAnim - dt * 4);
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 4);
      s.lifetime -= dt;
      if (s.lifetime <= 0 || s.hp <= 0) {
        this.releaseEnemyEngagement('soldier', s.id);
        continue;
      }

      let target: EnemyEntity | null =
        s.blockedEnemyId !== null ? this.enemies.find((e) => e.id === s.blockedEnemyId && e.hp > 0) ?? null : null;
      if (!target) s.blockedEnemyId = null;

      if (!target) {
        const searchOrigin = s.source === 'garrison' ? s.pos : s.rallyPos;
        const searchRange = 76;
        let bestDist = searchRange;
        let chosen: EnemyEntity | null = null;
        for (const e of this.enemies) {
          if (e.hp <= 0) continue;
          const d = dist(searchOrigin, e.pos);
          if (d <= searchRange) {
            if (!chosen || (e.engagedById === null && chosen.engagedById !== null) || d < bestDist) {
              bestDist = d;
              chosen = e;
            }
          }
        }
        if (chosen) {
          target = chosen;
          s.blockedEnemyId = chosen.id;
          if (chosen.engagedById === null) {
            chosen.engagedByType = 'soldier';
            chosen.engagedById = s.id;
          }
        }
      }

      if (target) {
        const d = dist(s.pos, target.pos);
        s.facingLeft = target.pos.x < s.pos.x;
        if (d > 24) {
          const ang = Math.atan2(target.pos.y - s.pos.y, target.pos.x - s.pos.x);
          s.pos.x += Math.cos(ang) * s.speed * dt;
          s.pos.y += Math.sin(ang) * s.speed * dt;
        } else {
          s.attackTimer -= dt;
          if (s.attackTimer <= 0) {
            s.attackTimer = 0.92;
            s.attackAnim = 1;
            this.damageEnemy(target, s.damage, false, 0);
          }
        }
      } else if (s.source === 'garrison') {
        const idx = s.pathIdx ?? 0;
        const wp = STAGE1_PATH[Math.max(0, idx)];
        const d = dist(s.pos, wp);
        if (d <= 12) {
          if (idx <= 0) continue;
          s.pathIdx = idx - 1;
        } else {
          const ang = Math.atan2(wp.y - s.pos.y, wp.x - s.pos.x);
          s.pos.x += Math.cos(ang) * s.speed * dt;
          s.pos.y += Math.sin(ang) * s.speed * dt;
          s.facingLeft = wp.x < s.pos.x;
        }
      } else {
        const dRally = dist(s.pos, s.rallyPos);
        if (dRally > 4) {
          const step = Math.min(dRally, s.speed * dt);
          const ang = Math.atan2(s.rallyPos.y - s.pos.y, s.rallyPos.x - s.pos.x);
          s.pos.x += Math.cos(ang) * step;
          s.pos.y += Math.sin(ang) * step;
          s.facingLeft = s.rallyPos.x < s.pos.x;
        }
      }

      aliveSoldiers.push(s);
    }

    this.soldiers = aliveSoldiers;
  }

  private releaseEnemyEngagement(type: 'soldier' | 'hero', id: number | string): void {
    for (const e of this.enemies) {
      if (e.engagedByType === type && e.engagedById === id) {
        e.engagedByType = null;
        e.engagedById = null;
      }
    }
  }

  private updateEnemies(dt: number): void {
    const alive: EnemyEntity[] = [];

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      if (e.attackAnim > 0) e.attackAnim = Math.max(0, e.attackAnim - dt * 4);
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.armorBreakTimer > 0) e.armorBreakTimer = Math.max(0, e.armorBreakTimer - dt);

      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.hp -= e.burnDps * dt;
        if (e.hp <= 0) {
          this.onEnemyKilled(e);
          continue;
        }
      }

      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        alive.push(e);
        continue;
      }

      const def = TD_ENEMIES[e.kind];

      let blockerSoldier: FriendlySoldier | null = null;
      let blockerHero: HeroInstance | null = null;
      if (e.engagedByType === 'soldier') {
        blockerSoldier = this.soldiers.find((s) => s.id === e.engagedById && s.hp > 0) ?? null;
        if (!blockerSoldier || dist(e.pos, blockerSoldier.pos) > 60) {
          e.engagedByType = null;
          e.engagedById = null;
          blockerSoldier = null;
        }
      } else if (e.engagedByType === 'hero') {
        for (const h of this.heroes.values()) {
          if (h.kind === e.engagedById && h.alive) {
            blockerHero = h;
            break;
          }
        }
        if (!blockerHero || dist(e.pos, blockerHero.pos) > 70) {
          e.engagedByType = null;
          e.engagedById = null;
          blockerHero = null;
        }
      }

      if (blockerSoldier || blockerHero) {
        const bPos = blockerSoldier ? blockerSoldier.pos : blockerHero!.pos;
        e.facingLeft = bPos.x < e.pos.x;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = def.attackInterval;
          e.attackAnim = 1;
          if (blockerSoldier) {
            blockerSoldier.hp -= Math.max(3, Math.round(e.damage * (1 - blockerSoldier.armor)));
            blockerSoldier.hitFlash = 1;
          } else if (blockerHero && blockerHero.invulnTimer <= 0) {
            blockerHero.hp -= Math.max(4, Math.round(e.damage * 0.78));
            blockerHero.hitFlash = 1;
            if (blockerHero.hp <= 0) {
              blockerHero.alive = false;
              blockerHero.respawnTimer = 12;
              blockerHero.blockedEnemyIds = [];
              this.releaseEnemyEngagement('hero', blockerHero.kind);
              this.addFloatText(
                blockerHero.pos,
                `⚠ ${TD_HEROES[blockerHero.kind].name} 負傷撤退 (12s復出)`,
                '#fca5a5',
                true
              );
            }
          }
        }
        alive.push(e);
        continue;
      }

      if (def.isRanged && def.rangedRange) {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          const sTarget = this.soldiers.find((s) => s.hp > 0 && dist(e.pos, s.pos) <= def.rangedRange!);
          if (sTarget) {
            e.attackTimer = def.attackInterval;
            e.attackAnim = 1;
            this.projectiles.push({
              id: this.nextId++,
              kind: 'enemy_arrow',
              from: { x: e.pos.x, y: e.pos.y - 16 },
              pos: { x: e.pos.x, y: e.pos.y - 16 },
              targetPos: { ...sTarget.pos },
              targetSoldierId: sTarget.id,
              progress: 0,
              duration: 0.25,
              arcHeight: 18,
              damage: e.damage,
              splashRadius: 0,
              armorPierce: false,
              burnDps: 0,
            });
          }
        }
      }

      const wp = STAGE1_PATH[e.pathIndex];
      const spd = e.speed * (e.slowTimer > 0 ? 0.55 : 1);
      const d = dist(e.pos, wp);
      const step = spd * dt;
      if (d <= step) {
        e.pos.x = wp.x;
        e.pos.y = wp.y;
        e.distanceTraveled += d;
        e.pathIndex++;
        if (e.pathIndex >= STAGE1_PATH.length) {
          this.leaks++;
          this.lives = Math.max(0, this.lives - 1);
          this.gateFlashTimer = 0.85;
          this.screenShake = Math.max(this.screenShake, 9);
          this.sound.playDrum(68, 0.36, 0.28);
          this.addEffect('leak', SHU_GATE_POS, 58, '#ef4444', 0.65);
          this.addFloatText(
            { x: SHU_GATE_POS.x - 48, y: SHU_GATE_POS.y - 36 },
            `🚨 敵兵突破！防線 -1 (剩 ${this.lives}/${TD_MAX_LIVES})`,
            '#f87171',
            true
          );
          continue;
        }
      } else {
        const ang = Math.atan2(wp.y - e.pos.y, wp.x - e.pos.x);
        e.pos.x += Math.cos(ang) * step;
        e.pos.y += Math.sin(ang) * step;
        e.distanceTraveled += step;
        e.facingLeft = wp.x < e.pos.x;
      }

      alive.push(e);
    }

    this.enemies = alive;
  }

  private damageEnemy(e: EnemyEntity, rawDmg: number, armorPierce: boolean, burnDps: number): void {
    if (e.hp <= 0) return;
    let effArmor = armorPierce ? 0 : e.armor;
    if (e.armorBreakTimer > 0) effArmor *= 0.45;
    const dmg = Math.max(4, Math.round(rawDmg * (1 - effArmor)));
    e.hp -= dmg;
    e.hitFlash = 1;
    if (burnDps > 0) {
      e.burnTimer = Math.max(e.burnTimer, 3.2);
      e.burnDps = Math.max(e.burnDps, burnDps);
    }
    if (e.hp <= 0) this.onEnemyKilled(e);
  }

  private onEnemyKilled(e: EnemyEntity): void {
    this.kills++;
    this.gold += e.reward;
    this.addFloatText(e.pos, `+${e.reward}`, '#fde047');
    if (TD_ENEMIES[e.kind].isBoss) {
      this.sound.playVictory();
      this.addEffect('explosion', e.pos, 82, '#facc15', 0.72);
      this.addFloatText({ x: e.pos.x, y: e.pos.y - 26 }, `🏆 斬殺 ${TD_ENEMIES[e.kind].name}！`, '#fef08a', true);
    }
  }

  private updateProjectiles(dt: number): void {
    const remaining: TdProjectile[] = [];
    for (const p of this.projectiles) {
      p.progress += dt / p.duration;
      if (p.progress < 0) {
        remaining.push(p);
        continue;
      }
      if (p.targetEnemyId !== undefined) {
        const te = this.enemies.find((x) => x.id === p.targetEnemyId && x.hp > 0);
        if (te) p.targetPos = { ...te.pos };
      } else if (p.targetSoldierId !== undefined) {
        const ts = this.soldiers.find((x) => x.id === p.targetSoldierId && x.hp > 0);
        if (ts) p.targetPos = { ...ts.pos };
      }

      const t = Math.min(1, p.progress);
      p.pos.x = p.from.x + (p.targetPos.x - p.from.x) * t;
      p.pos.y = p.from.y + (p.targetPos.y - p.from.y) * t;

      if (p.progress >= 1) {
        if (p.kind === 'enemy_arrow') {
          const ts = this.soldiers.find((x) => x.id === p.targetSoldierId && x.hp > 0);
          if (ts) {
            ts.hp -= Math.max(3, Math.round(p.damage * (1 - ts.armor)));
            ts.hitFlash = 1;
          }
        } else if (p.splashRadius > 0) {
          this.addEffect(
            p.kind === 'bagua_orb' ? 'fire_burst' : 'explosion',
            p.targetPos,
            p.splashRadius,
            p.kind === 'bagua_orb' ? '#a855f7' : '#f59e0b',
            0.42
          );
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (dist(p.targetPos, e.pos) <= p.splashRadius + e.radius) {
              if (p.slowSec) e.slowTimer = Math.max(e.slowTimer, p.slowSec);
              this.damageEnemy(e, p.damage, p.armorPierce, p.burnDps);
            }
          }
        } else {
          const te = this.enemies.find((x) => x.id === p.targetEnemyId && x.hp > 0);
          if (te) {
            if (p.slowSec) te.slowTimer = Math.max(te.slowTimer, p.slowSec);
            this.damageEnemy(te, p.damage, p.armorPierce, p.burnDps);
          }
        }
        continue;
      }

      remaining.push(p);
    }
    this.projectiles = remaining;
  }

  private addEffect(kind: TdEffect['kind'], pos: Vec2, radius: number, color: string, duration: number): void {
    this.effects.push({ id: this.nextId++, kind, pos: { ...pos }, radius, color, age: 0, duration });
  }

  private addFloatText(pos: Vec2, text: string, color: string, big = false): void {
    this.floatingTexts.push({
      id: this.nextId++,
      pos: { x: pos.x, y: pos.y - 16 },
      text,
      color,
      age: 0,
      duration: big ? 1.55 : 0.95,
      big,
    });
  }

  private tickEffectsAndFloats(dt: number): void {
    for (const fx of this.effects) fx.age += dt;
    this.effects = this.effects.filter((fx) => fx.age < fx.duration);

    for (const ft of this.floatingTexts) {
      ft.age += dt;
      ft.pos.y -= 24 * dt;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.age < ft.duration);
  }

  public getSnapshot(): TdSnapshot {
    const nextIdx = Math.min(STAGE1_WAVES.length - 1, this.waveIndex + 1);
    const nextWave = STAGE1_WAVES[nextIdx];
    const canCallWaveEarly =
      this.status !== 'victory' &&
      this.status !== 'defeat' &&
      this.waveIndex < STAGE1_WAVES.length - 1 &&
      (!this.waveInProgress || this.spawnQueue.length === 0);
    const earlyCallBonus =
      this.waveIndex >= 0 && this.nextWaveCountdown > 1 ? Math.max(10, Math.round(this.nextWaveCountdown * 2.5)) : 0;

    const heroesSnap = Array.from(this.heroes.values()).map((h) => {
      const def = TD_HEROES[h.kind];
      return {
        kind: h.kind,
        pedestalId: h.pedestalId,
        name: def.name,
        roleTag: def.roleTag,
        level: h.level,
        hp: Math.max(0, Math.round(h.hp)),
        maxHp: h.maxHp,
        alive: h.alive,
        respawnTimer: Math.ceil(h.respawnTimer),
        specialCd: Number(h.specialCd.toFixed(1)),
        specialMaxCd: def.specialCooldown,
        specialName: def.specialName,
        specialIcon: def.specialIcon,
        portraitKey: def.portraitKey,
        color: def.color,
      };
    });

    const stars = this.lives >= 10 ? 3 : this.lives >= 6 ? 2 : 1;

    return {
      status: this.status,
      gold: this.gold,
      lives: this.lives,
      maxLives: TD_MAX_LIVES,
      leaks: this.leaks,
      waveIndex: this.waveIndex,
      totalWaves: STAGE1_WAVES.length,
      waveInProgress: this.waveInProgress,
      nextWaveCountdown: Math.ceil(this.nextWaveCountdown),
      nextWaveTitle: nextWave ? nextWave.title : '全數完成',
      nextWaveWarning: nextWave ? nextWave.warning : '',
      canCallWaveEarly,
      earlyCallBonus,
      speedMultiplier: this.speedMultiplier,
      reinforceCd: Number(this.reinforceCd.toFixed(1)),
      reinforceMaxCd: this.reinforceMaxCd,
      armedMode: this.armedMode,
      selectedPedestalId: this.selectedPedestalId,
      heroes: heroesSnap,
      bannerText: this.bannerText,
      kills: this.kills,
      stars,
    };
  }

  private emitSnapshot(): void {
    this.onSnapshot(this.getSnapshot());
  }
}
