import type { SoundEngine } from '../engine/audio';
import {
  ENEMY_SPAWN_POS,
  SHU_GATE_POS,
  STAGE1_HERO_PEDESTALS,
  STAGE1_PATH,
  STAGE1_TOWER_SLOTS,
  STAGE1_WAVES,
  TD_ENEMIES,
  TD_HEROES,
  TD_MAX_LIVES,
  TD_START_GOLD,
  TD_TOWERS,
  TD_WORLD_H,
  TD_WORLD_W,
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
  TdTowerKind,
  TowerInstance,
  Vec2,
} from './types';

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Find closest point on the winding road polyline (used to snap Rally Points & Reinforcements nicely onto the road!) */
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

  public waveIndex = -1; // -1 = before wave 1 starts
  public waveInProgress = false;
  public nextWaveCountdown = 0;
  private spawnQueue: PendingSpawn[] = [];
  private garrisonTimer = 0;

  public reinforceCd = 0;
  public readonly reinforceMaxCd = 15;
  public armedMode: null | 'reinforce' | { type: 'rally'; slotId: string } = null;
  public selectedTowerSlotId: string | null = null;
  public selectedPedestalId: string | null = null;

  public towers = new Map<string, TowerInstance>();
  public heroes = new Map<string, HeroInstance>(); // keyed by pedestalId
  public soldiers: FriendlySoldier[] = [];
  public enemies: EnemyEntity[] = [];
  public projectiles: TdProjectile[] = [];
  public effects: TdEffect[] = [];
  public floatingTexts: TdFloatingText[] = [];

  public bannerText: string | null = '🏯 蜀漢第一關《涿郡守城戰》：建塔防禦＋點將台放英雄，勿讓 10 敵兵突破！';
  private bannerTimer = 6.5;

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
    this.selectedTowerSlotId = null;
    this.selectedPedestalId = null;
    this.towers.clear();
    this.heroes.clear();
    this.soldiers = [];
    this.enemies = [];
    this.projectiles = [];
    this.effects = [];
    this.floatingTexts = [];
    this.gateFlashTimer = 0;
    this.screenShake = 0;
    this.elapsedSec = 0;
    this.showBanner('🏯 戰前佈陣：點擊空位建塔、點擊金色【點將台】免費派出關羽，準備好即開戰！', 7);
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

  public selectTowerSlot(slotId: string | null): void {
    this.selectedTowerSlotId = slotId;
    if (slotId) {
      this.selectedPedestalId = null;
      this.armedMode = null;
    }
    this.emitSnapshot();
  }

  public selectPedestal(pedestalId: string | null): void {
    this.selectedPedestalId = pedestalId;
    if (pedestalId) {
      this.selectedTowerSlotId = null;
      this.armedMode = null;
    }
    this.emitSnapshot();
  }

  public clearSelections(): void {
    this.selectedTowerSlotId = null;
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
     TOWER BUILDING, UPGRADING, SELLING & RALLY POINT
     ========================================================= */
  public buildTower(slotId: string, kind: TdTowerKind): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    if (this.towers.has(slotId)) return false;
    const slot = STAGE1_TOWER_SLOTS.find((s) => s.id === slotId);
    if (!slot) return false;

    const spec = TD_TOWERS[kind].levels[0];
    if (this.gold < spec.cost) return false;

    this.gold -= spec.cost;
    const tower: TowerInstance = {
      slotId,
      kind,
      level: 1,
      pos: { ...slot.pos },
      rallyPos: { ...slot.defaultRally },
      cooldown: 0.2,
      fireAnim: 0,
      totalSpent: spec.cost,
      spawnTimer: 0.3,
    };
    this.towers.set(slotId, tower);
    this.selectedTowerSlotId = null;
    this.sound.playDeploy(false);
    this.addEffect('spawn', slot.pos, 34, TD_TOWERS[kind].color, 0.45);
    this.addFloatText(slot.pos, `建造 ${spec.name}!`, '#fde047');

    if (kind === 'barracks') {
      this.spawnBarracksSquad(tower, 3);
    }
    this.emitSnapshot();
    return true;
  }

  public upgradeTower(slotId: string): boolean {
    const tower = this.towers.get(slotId);
    if (!tower || tower.level >= 3) return false;
    const nextLv = (tower.level + 1) as 2 | 3;
    const spec = TD_TOWERS[tower.kind].levels[nextLv - 1];
    if (this.gold < spec.cost) return false;

    this.gold -= spec.cost;
    tower.level = nextLv;
    tower.totalSpent += spec.cost;
    this.selectedTowerSlotId = null;
    this.sound.playHorn();
    this.addEffect('spawn', tower.pos, 42, '#fde047', 0.55);
    this.addFloatText(tower.pos, `⬆ ${spec.name}!`, '#fef08a', true);

    if (tower.kind === 'barracks') {
      // Upgrade existing barracks soldiers immediately!
      for (const s of this.soldiers) {
        if (s.slotId === slotId) {
          s.kind = nextLv >= 2 ? 'spear' : 'shield';
          s.maxHp = spec.soldierHp ?? 260;
          s.hp = s.maxHp;
          s.damage = spec.soldierDmg ?? 24;
          s.armor = spec.soldierArmor ?? 0.25;
        }
      }
      const existing = this.soldiers.filter((s) => s.slotId === slotId).length;
      if (existing < 3) this.spawnBarracksSquad(tower, 3 - existing);
    }

    this.emitSnapshot();
    return true;
  }

  public sellTower(slotId: string): boolean {
    const tower = this.towers.get(slotId);
    if (!tower) return false;
    const refund = Math.round(tower.totalSpent * 0.72);
    this.gold += refund;
    this.towers.delete(slotId);
    // Remove soldiers owned by this barracks
    for (const s of this.soldiers) {
      if (s.slotId === slotId) this.releaseEnemyEngagement('soldier', s.id);
    }
    this.soldiers = this.soldiers.filter((s) => s.slotId !== slotId);
    this.selectedTowerSlotId = null;
    this.sound.playDeploy(false);
    this.addFloatText(tower.pos, `+${refund} 軍費`, '#fde047');
    this.emitSnapshot();
    return true;
  }

  public armRallyMode(slotId: string): void {
    const tower = this.towers.get(slotId);
    if (!tower || tower.kind !== 'barracks') return;
    this.armedMode = { type: 'rally', slotId };
    this.selectedTowerSlotId = null;
    this.showBanner('📍 點擊道路附近，設定兵營小隊集結攔截位置！', 3.5);
    this.emitSnapshot();
  }

  public setBarracksRally(slotId: string, worldPos: Vec2): boolean {
    const tower = this.towers.get(slotId);
    if (!tower || tower.kind !== 'barracks') return false;
    const spec = TD_TOWERS.barracks.levels[tower.level - 1];
    const road = nearestPointOnRoad(worldPos);
    const target = road.distance <= 85 ? road.point : worldPos;
    const d = dist(tower.pos, target);
    if (d > spec.range + 35) {
      const ang = Math.atan2(target.y - tower.pos.y, target.x - tower.pos.x);
      tower.rallyPos = {
        x: clamp(tower.pos.x + Math.cos(ang) * spec.range, 60, TD_WORLD_W - 60),
        y: clamp(tower.pos.y + Math.sin(ang) * spec.range, 60, TD_WORLD_H - 60),
      };
    } else {
      tower.rallyPos = { ...target };
    }
    const offsets = this.getSquadOffsets(3);
    let idx = 0;
    for (const s of this.soldiers) {
      if (s.slotId === slotId) {
        const off = offsets[idx % offsets.length];
        s.rallyPos = { x: tower.rallyPos.x + off.x, y: tower.rallyPos.y + off.y };
        this.releaseEnemyEngagement('soldier', s.id);
        s.blockedEnemyId = null;
        idx++;
      }
    }
    this.armedMode = null;
    this.sound.playDeploy(false);
    this.addEffect('spawn', tower.rallyPos, 28, '#38bdf8', 0.4);
    this.addFloatText(tower.rallyPos, '🚩 移防集結!', '#bae6fd');
    this.emitSnapshot();
    return true;
  }

  /* =========================================================
     HERO PEDESTAL DEPLOYMENT, UPGRADE & ACTIVE SPECIAL SKILLS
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

    const hero: HeroInstance = {
      pedestalId,
      kind,
      level: 1,
      pos: { ...ped.guardAnchor },
      anchorPos: { ...ped.guardAnchor },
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
      hitFlash: 0,
    };
    this.heroes.set(pedestalId, hero);
    this.selectedPedestalId = null;
    this.sound.playHorn();
    this.addEffect('spawn', hero.pos, 48, def.color, 0.6);
    this.addFloatText(hero.pos, `👑 ${def.name} 鎮守【${ped.name}】！`, '#fde047', true);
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
    hero.level = (hero.level + 1) as 2 | 3;
    const mult = 1 + (hero.level - 1) * 0.34;
    hero.maxHp = Math.round(def.maxHp * mult);
    hero.hp = hero.maxHp;
    this.selectedPedestalId = null;
    this.sound.playHorn();
    this.addEffect('heal', hero.pos, 48, '#fde047', 0.6);
    this.addFloatText(hero.pos, `★ ${def.name} 晉升 Lv.${hero.level}！`, '#fef08a', true);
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
    const lvScale = 1 + (hero.level - 1) * 0.38;
    hero.specialCd = def.specialCooldown;
    hero.attackAnim = 1;
    this.screenShake = Math.max(this.screenShake, 7);
    this.sound.playHorn();

    if (hero.kind === 'guanyu') {
      // 單刀赴會・青龍斬: Massive emerald AoE armor-piercing slash + execute low HP non-bosses!
      const radius = 158;
      const dmg = Math.round(335 * lvScale);
      this.addEffect('dragon_slash', hero.pos, radius, '#22c55e', 0.72);
      this.addFloatText(hero.pos, '🐉 青龍偃月・斬將奪旗！', '#4ade80', true);
      let hits = 0;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(hero.pos, e.pos) <= radius + e.radius) {
          hits++;
          const edef = TD_ENEMIES[e.kind];
          if (!edef.isBoss && e.hp / e.maxHp <= 0.24) {
            this.damageEnemy(e, e.hp + 99, true, 0);
            this.addFloatText(e.pos, '⚔ 斬殺!', '#fde047', true);
          } else {
            this.damageEnemy(e, dmg, true, 0);
          }
        }
      }
      if (hits === 0) this.addFloatText(hero.pos, '刀氣橫空！', '#86efac');
    } else if (hero.kind === 'zhangfei') {
      // 當陽斷橋・燕人咆哮: Huge stun + armor break + self-heal!
      const radius = 165;
      const dmg = Math.round(135 * lvScale);
      this.addEffect('roar', hero.pos, radius, '#f59e0b', 0.75);
      this.addFloatText(hero.pos, '💢 燕人張翼德在此！', '#fbbf24', true);
      const healAmt = Math.round(hero.maxHp * 0.45);
      hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
      this.addEffect('heal', hero.pos, 46, '#4ade80', 0.55);
      this.addFloatText({ x: hero.pos.x, y: hero.pos.y - 24 }, `+${healAmt} 血`, '#86efac');

      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(hero.pos, e.pos) <= radius + e.radius) {
          e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? 1.8 : 3.2);
          e.armorBreakTimer = Math.max(e.armorBreakTimer, 5.5);
          this.damageEnemy(e, dmg, true, 0);
        }
      }
    } else if (hero.kind === 'zhaoyun') {
      // 長坂七進・銀龍破陣: 7 rapid lightning-fast piercing thrusts + invulnerability shield!
      const radius = 175;
      const strikeDmg = Math.round(98 * lvScale);
      hero.invulnTimer = 3.2;
      this.addEffect('lightning', hero.pos, radius, '#38bdf8', 0.7);
      this.addFloatText(hero.pos, '⚡ 七進七出・銀龍破陣！', '#7dd3fc', true);
      const targets = this.enemies
        .filter((e) => e.hp > 0 && dist(hero.pos, e.pos) <= radius + e.radius)
        .sort((a, b) => b.distanceTraveled - a.distanceTraveled);
      if (targets.length > 0) {
        for (let i = 0; i < 7; i++) {
          const t = targets[i % targets.length];
          if (t.hp <= 0) continue;
          this.damageEnemy(t, strikeDmg, true, 0);
          t.armorBreakTimer = Math.max(t.armorBreakTimer, 4.0);
          this.addEffect('slash', t.pos, 32, '#7dd3fc', 0.38);
        }
      }
    }

    this.emitSnapshot();
    return true;
  }

  /* =========================================================
     ACTIVE FRIENDLY REINFORCEMENTS ("我方亦會派兵")
     ========================================================= */
  public armReinforcements(): void {
    if (this.status !== 'playing' && this.status !== 'ready') return;
    if (this.reinforceCd > 0) return;
    if (this.armedMode === 'reinforce') {
      this.armedMode = null;
    } else {
      this.armedMode = 'reinforce';
      this.selectedTowerSlotId = null;
      this.selectedPedestalId = null;
      this.showBanner('📯 點擊道路任何位置，立即空降 2 名蜀軍義勇援軍攔截敵人！', 3.5);
    }
    this.emitSnapshot();
  }

  public deployReinforcementsAt(worldPos: Vec2): boolean {
    if (this.reinforceCd > 0) return false;
    const road = nearestPointOnRoad(worldPos);
    const pos = road.distance <= 115 ? road.point : worldPos;
    this.reinforceCd = this.reinforceMaxCd;
    this.armedMode = null;

    const offsets: Vec2[] = [
      { x: -14, y: -9 },
      { x: 14, y: 9 },
    ];
    for (let i = 0; i < 2; i++) {
      const p = { x: pos.x + offsets[i].x, y: pos.y + offsets[i].y };
      this.soldiers.push({
        id: this.nextId++,
        source: 'reinforce',
        kind: i === 0 ? 'cavalry' : 'spear',
        pos: p,
        rallyPos: p,
        hp: 245,
        maxHp: 245,
        damage: 25,
        armor: 0.25,
        speed: 96,
        attackTimer: 0.1,
        attackAnim: 0,
        facingLeft: true,
        blockedEnemyId: null,
        lifetime: 22,
        hitFlash: 0,
      });
    }
    this.sound.playHorn();
    this.addEffect('spawn', pos, 44, '#4ade80', 0.55);
    this.addFloatText(pos, '📯 蜀軍援兵殺到！', '#86efac', true);
    this.emitSnapshot();
    return true;
  }

  /** Automatic friendly garrison patrol sent from our Shu Gate marching UP the road! */
  private spawnGarrisonPatrol(count = 2): void {
    for (let i = 0; i < count; i++) {
      const startPos = {
        x: SHU_GATE_POS.x - 24 - i * 16,
        y: SHU_GATE_POS.y + (i === 0 ? -10 : 10),
      };
      this.soldiers.push({
        id: this.nextId++,
        source: 'garrison',
        kind: i === 0 ? 'shield' : 'spear',
        pos: startPos,
        rallyPos: { ...ENEMY_SPAWN_POS },
        pathIdx: STAGE1_PATH.length - 2,
        hp: 210 + Math.max(0, this.waveIndex) * 20,
        maxHp: 210 + Math.max(0, this.waveIndex) * 20,
        damage: 19 + Math.max(0, this.waveIndex) * 2,
        armor: 0.24,
        speed: 58,
        attackTimer: 0.2,
        attackAnim: 0,
        facingLeft: true,
        blockedEnemyId: null,
        lifetime: 55,
        hitFlash: 0,
      });
    }
    this.addEffect('spawn', { x: SHU_GATE_POS.x - 28, y: SHU_GATE_POS.y }, 32, '#4ade80', 0.45);
    this.addFloatText({ x: SHU_GATE_POS.x - 36, y: SHU_GATE_POS.y - 26 }, '🛡 守城蜀軍出擊!', '#bbf7d0');
  }

  /* =========================================================
     WAVE LAUNCH & EARLY CALL BONUS
     ========================================================= */
  public callNextWave(): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    const nextIdx = this.waveIndex + 1;
    if (nextIdx >= STAGE1_WAVES.length) return false;
    if (this.waveInProgress && this.spawnQueue.length > 0) return false;

    let earlyBonus = 0;
    if (this.waveIndex >= 0 && this.nextWaveCountdown > 1) {
      earlyBonus = Math.max(8, Math.round(this.nextWaveCountdown * 2.2));
      this.gold += earlyBonus;
      this.addFloatText({ x: ENEMY_SPAWN_POS.x + 48, y: ENEMY_SPAWN_POS.y - 22 }, `⚡ 提前開波 +${earlyBonus} 軍費!`, '#fde047', true);
    }

    if (this.status === 'ready') {
      this.status = 'playing';
      // Auto-deploy Guan Yu to West Pedestal if player hasn't placed any hero yet? No — let's only gently remind or keep player in full control!
    }

    this.waveIndex = nextIdx;
    this.waveInProgress = true;
    this.nextWaveCountdown = 0;
    this.garrisonTimer = 20;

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

    // Our Shu Gate immediately dispatches a friendly garrison vanguard squad each wave!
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
      // Still tick idle visuals lightly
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
    this.updateTowers(dt);
    this.updateHeroes(dt);
    this.updateSoldiers(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.tickEffectsAndFloats(dt);

    // Check defeat / victory
    if (this.lives <= 0) {
      this.lives = 0;
      this.status = 'defeat';
      this.sound.playDrum(68, 0.36, 0.28);
      this.showBanner('💔 10 名敵兵已突破涿郡防線！防線失守！', 10);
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
      this.showBanner('🎉 大捷！成功擊潰程遠志黃巾大軍，守住涿郡！', 10);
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
      // Spawn scheduled enemies
      for (const item of this.spawnQueue) {
        item.timeRemaining -= dt;
      }
      while (this.spawnQueue.length > 0 && this.spawnQueue[0].timeRemaining <= 0) {
        const next = this.spawnQueue.shift()!;
        this.spawnEnemy(next.kind);
      }

      // Periodic friendly Shu Gate garrison reinforcement during long waves
      this.garrisonTimer -= dt;
      if (this.garrisonTimer <= 0 && (this.spawnQueue.length > 0 || this.enemies.length >= 4)) {
        this.garrisonTimer = 22;
        this.spawnGarrisonPatrol(2);
      }

      // Wave finished?
      if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
        this.waveInProgress = false;
        const cleared = STAGE1_WAVES[this.waveIndex];
        if (cleared) {
          this.gold += cleared.clearBonus;
          this.addFloatText({ x: SHU_GATE_POS.x - 45, y: SHU_GATE_POS.y - 36 }, `🎉 波次清剿 +${cleared.clearBonus} 軍費!`, '#fde047', true);
        }
        if (this.waveIndex < STAGE1_WAVES.length - 1) {
          this.nextWaveCountdown = 12;
          const upcoming = STAGE1_WAVES[this.waveIndex + 1];
          this.showBanner(`✅ 第 ${this.waveIndex + 1} 波擊退！12 秒後【${upcoming.title}】來襲（可提前開波拿獎金）`, 5);
        }
      }
    } else if (this.waveIndex >= 0 && this.waveIndex < STAGE1_WAVES.length - 1) {
      this.nextWaveCountdown -= dt;
      if (this.nextWaveCountdown <= 0) {
        this.callNextWave();
      }
    }
  }

  private spawnEnemy(kind: TdEnemyKind): void {
    const def = TD_ENEMIES[kind];
    const jitterY = (Math.random() - 0.5) * 18;
    const e: EnemyEntity = {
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
    };
    this.enemies.push(e);
    if (def.isBoss) {
      this.sound.playHorn();
      this.showBanner(`👹 強敵登場：【${def.name}】親自領軍殺入涿郡！`, 5);
    }
  }

  private getSquadOffsets(n: number): Vec2[] {
    if (n === 3) {
      return [
        { x: -16, y: -11 },
        { x: 14, y: -6 },
        { x: 0, y: 14 },
      ];
    }
    return [
      { x: -12, y: 0 },
      { x: 12, y: 0 },
    ];
  }

  private spawnBarracksSquad(tower: TowerInstance, count: number): void {
    const spec = TD_TOWERS.barracks.levels[tower.level - 1];
    const offsets = this.getSquadOffsets(3);
    const existing = this.soldiers.filter((s) => s.slotId === tower.slotId);
    for (let i = 0; i < count; i++) {
      const idx = (existing.length + i) % 3;
      const off = offsets[idx];
      this.soldiers.push({
        id: this.nextId++,
        source: 'barracks',
        slotId: tower.slotId,
        kind: tower.level >= 2 ? 'spear' : 'shield',
        pos: { x: tower.pos.x + (Math.random() - 0.5) * 14, y: tower.pos.y + 10 },
        rallyPos: { x: tower.rallyPos.x + off.x, y: tower.rallyPos.y + off.y },
        hp: spec.soldierHp ?? 175,
        maxHp: spec.soldierHp ?? 175,
        damage: spec.soldierDmg ?? 15,
        armor: spec.soldierArmor ?? 0.15,
        speed: 88,
        attackTimer: 0.2,
        attackAnim: 0,
        facingLeft: true,
        blockedEnemyId: null,
        lifetime: null,
        hitFlash: 0,
      });
    }
  }

  private updateTowers(dt: number): void {
    for (const t of this.towers.values()) {
      if (t.fireAnim > 0) t.fireAnim = Math.max(0, t.fireAnim - dt * 4);
      const spec = TD_TOWERS[t.kind].levels[t.level - 1];

      if (t.kind === 'barracks') {
        const aliveCount = this.soldiers.filter((s) => s.slotId === t.slotId).length;
        if (aliveCount < 3) {
          t.spawnTimer -= dt;
          if (t.spawnTimer <= 0) {
            t.spawnTimer = spec.fireRate;
            this.spawnBarracksSquad(t, 1);
            this.addEffect('spawn', t.pos, 22, '#38bdf8', 0.35);
          }
        } else {
          t.spawnTimer = spec.fireRate;
        }
        continue;
      }

      t.cooldown -= dt;
      if (t.cooldown > 0) continue;

      // Pick the enemy furthest along the path inside tower range!
      let target: EnemyEntity | null = null;
      let bestProgress = -1;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(t.pos, e.pos) <= spec.range + e.radius) {
          if (e.distanceTraveled > bestProgress) {
            bestProgress = e.distanceTraveled;
            target = e;
          }
        }
      }

      if (!target) continue;
      t.cooldown = spec.fireRate;
      t.fireAnim = 1;

      const projKind = t.kind === 'archer' ? 'arrow' : t.kind === 'mage' ? 'fireball' : 'boulder';
      const duration = t.kind === 'archer' ? 0.22 : t.kind === 'mage' ? 0.32 : 0.48;
      const arcHeight = t.kind === 'archer' ? 28 : t.kind === 'mage' ? 38 : 72;

      this.projectiles.push({
        id: this.nextId++,
        kind: projKind,
        from: { x: t.pos.x, y: t.pos.y - 26 },
        pos: { x: t.pos.x, y: t.pos.y - 26 },
        targetPos: { ...target.pos },
        targetEnemyId: target.id,
        progress: 0,
        duration,
        arcHeight,
        damage: spec.damage,
        splashRadius: spec.splashRadius ?? 0,
        armorPierce: Boolean(spec.armorPierce),
        burnDps: spec.burnDps ?? 0,
      });

      if (t.kind === 'catapult') this.sound.playExplosion();
      else if (t.kind === 'mage') this.sound.playTactic('fire');
      else this.sound.playArrow();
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
          this.addEffect('heal', hero.pos, 42, def.color, 0.55);
          this.addFloatText(hero.pos, `👑 ${def.name} 重返戰場！`, '#fde047', true);
        }
        continue;
      }

      // Clean dead or out-of-range blocked enemies
      hero.blockedEnemyIds = hero.blockedEnemyIds.filter((eid) => {
        const e = this.enemies.find((x) => x.id === eid && x.hp > 0);
        if (!e) return false;
        if (dist(e.pos, hero.anchorPos) > def.guardRadius + 40) {
          if (e.engagedByType === 'hero' && e.engagedById === hero.kind) {
            e.engagedByType = null;
            e.engagedById = null;
          }
          return false;
        }
        return true;
      });

      // Intercept unengaged enemies inside guard radius (up to blockCount)
      if (hero.blockedEnemyIds.length < def.blockCount) {
        const candidates = this.enemies
          .filter(
            (e) =>
              e.hp > 0 &&
              e.engagedById === null &&
              dist(e.pos, hero.anchorPos) <= def.guardRadius
          )
          .sort((a, b) => b.distanceTraveled - a.distanceTraveled);
        for (const e of candidates) {
          if (hero.blockedEnemyIds.length >= def.blockCount) break;
          e.engagedByType = 'hero';
          e.engagedById = hero.kind;
          hero.blockedEnemyIds.push(e.id);
        }
      }

      // Choose primary combat target (prefer blocked enemies, else nearest enemy inside guardRadius)
      let target: EnemyEntity | null = null;
      if (hero.blockedEnemyIds.length > 0) {
        target = this.enemies.find((x) => x.id === hero.blockedEnemyIds[0] && x.hp > 0) ?? null;
      }
      if (!target) {
        let bestD = def.guardRadius;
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
        if (d > 26 + target.radius * 0.4) {
          const step = Math.min(d - 22, def.moveSpeed * dt);
          const ang = Math.atan2(target.pos.y - hero.pos.y, target.pos.x - hero.pos.x);
          hero.pos.x += Math.cos(ang) * step;
          hero.pos.y += Math.sin(ang) * step;
        } else {
          hero.attackTimer -= dt;
          if (hero.attackTimer <= 0) {
            hero.attackTimer = def.attackInterval;
            hero.attackAnim = 1;
            hero.attackCounter++;
            const lvDmg = Math.round(def.damage * (1 + (hero.level - 1) * 0.35));
            this.executeHeroAutoAttack(hero, target, lvDmg);
          }
        }
      } else {
        // Return to guard anchor & regenerate HP when out of combat!
        const dHome = dist(hero.pos, hero.anchorPos);
        if (dHome > 4) {
          const step = Math.min(dHome, def.moveSpeed * 0.85 * dt);
          const ang = Math.atan2(hero.anchorPos.y - hero.pos.y, hero.anchorPos.x - hero.pos.x);
          hero.pos.x += Math.cos(ang) * step;
          hero.pos.y += Math.sin(ang) * step;
          hero.facingLeft = hero.anchorPos.x < hero.pos.x;
        }
        if (hero.hp < hero.maxHp) {
          hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.06 * dt);
        }
      }
    }
  }

  private executeHeroAutoAttack(hero: HeroInstance, target: EnemyEntity, baseDmg: number): void {
    this.sound.playClash();
    if (hero.kind === 'guanyu') {
      // Auto-skill: wide crescent cleave + every 3rd attack shoots piercing 青龍刀氣波!
      this.addEffect('slash', target.pos, 46, '#22c55e', 0.32);
      for (const e of this.enemies) {
        if (e.hp > 0 && dist(target.pos, e.pos) <= 58) {
          this.damageEnemy(e, e.id === target.id ? baseDmg : Math.round(baseDmg * 0.68), false, 0);
        }
      }
      if (hero.attackCounter % 3 === 0) {
        const waveDmg = Math.round(baseDmg * 1.8);
        this.addEffect('dragon_slash', target.pos, 86, '#4ade80', 0.48);
        this.addFloatText(hero.pos, '青龍刀氣!', '#86efac');
        for (const e of this.enemies) {
          if (e.hp > 0 && dist(hero.pos, e.pos) <= 115) {
            this.damageEnemy(e, waveDmg, true, 0);
          }
        }
      }
    } else if (hero.kind === 'zhangfei') {
      // Auto-skill: heavy spear slam + every 4th hit triggers 喝退震波 AoE slow!
      this.damageEnemy(target, baseDmg, false, 0);
      this.addEffect('slash', target.pos, 34, '#f59e0b', 0.28);
      if (hero.attackCounter % 4 === 0) {
        this.addEffect('roar', hero.pos, 96, '#fbbf24', 0.45);
        this.addFloatText(hero.pos, '喝退震波!', '#fde047');
        for (const e of this.enemies) {
          if (e.hp > 0 && dist(hero.pos, e.pos) <= 98) {
            e.slowTimer = Math.max(e.slowTimer, 2.8);
            this.damageEnemy(e, Math.round(baseDmg * 0.9), true, 0);
          }
        }
      }
    } else if (hero.kind === 'zhaoyun') {
      // Auto-skill: ultra-fast thrust + every 4th hit triggers 銀龍貫穿刺 piercing burst!
      this.damageEnemy(target, baseDmg, false, 0);
      if (hero.attackCounter % 4 === 0) {
        const pierceDmg = Math.round(baseDmg * 1.65);
        this.addEffect('lightning', target.pos, 78, '#38bdf8', 0.4);
        this.addFloatText(hero.pos, '銀龍穿刺!', '#7dd3fc');
        const nearby = this.enemies
          .filter((e) => e.hp > 0 && dist(hero.pos, e.pos) <= 115)
          .slice(0, 4);
        for (const e of nearby) {
          this.damageEnemy(e, pierceDmg, true, 0);
        }
      }
    }
  }

  private updateSoldiers(dt: number): void {
    const aliveSoldiers: FriendlySoldier[] = [];

    for (const s of this.soldiers) {
      if (s.attackAnim > 0) s.attackAnim = Math.max(0, s.attackAnim - dt * 4);
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 4);
      if (s.lifetime !== null) {
        s.lifetime -= dt;
        if (s.lifetime <= 0) {
          this.releaseEnemyEngagement('soldier', s.id);
          continue;
        }
      }
      if (s.hp <= 0) {
        this.releaseEnemyEngagement('soldier', s.id);
        continue;
      }

      // Check existing blocked target
      let target: EnemyEntity | null =
        s.blockedEnemyId !== null ? this.enemies.find((e) => e.id === s.blockedEnemyId && e.hp > 0) ?? null : null;
      if (!target) s.blockedEnemyId = null;

      // Acquire an enemy to block!
      if (!target) {
        const searchOrigin = s.source === 'garrison' ? s.pos : s.rallyPos;
        const searchRange = s.source === 'garrison' ? 68 : 78;
        let bestDist = searchRange;
        let chosen: EnemyEntity | null = null;
        for (const e of this.enemies) {
          if (e.hp <= 0) continue;
          const d = dist(searchOrigin, e.pos);
          // Prefer unengaged enemies first!
          const weight = e.engagedById === null ? d : d + 34;
          if (d <= searchRange && weight < bestDist + 34) {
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
        if (d > 22) {
          const ang = Math.atan2(target.pos.y - s.pos.y, target.pos.x - s.pos.x);
          s.pos.x += Math.cos(ang) * s.speed * dt;
          s.pos.y += Math.sin(ang) * s.speed * dt;
        } else {
          s.attackTimer -= dt;
          if (s.attackTimer <= 0) {
            s.attackTimer = 0.95;
            s.attackAnim = 1;
            this.damageEnemy(target, s.damage, false, 0);
          }
        }
      } else if (s.source === 'garrison') {
        // Garrison patrol soldiers march UP the road from our Shu Gate to meet the enemy!
        const idx = s.pathIdx ?? 0;
        const wp = STAGE1_PATH[Math.max(0, idx)];
        const d = dist(s.pos, wp);
        if (d <= 12) {
          if (idx <= 0) {
            // Reached enemy entrance — despawn gracefully
            continue;
          }
          s.pathIdx = idx - 1;
        } else {
          const ang = Math.atan2(wp.y - s.pos.y, wp.x - s.pos.x);
          s.pos.x += Math.cos(ang) * s.speed * dt;
          s.pos.y += Math.sin(ang) * s.speed * dt;
          s.facingLeft = wp.x < s.pos.x;
        }
      } else {
        // Return to rally point & heal gently
        const dRally = dist(s.pos, s.rallyPos);
        if (dRally > 4) {
          const step = Math.min(dRally, s.speed * dt);
          const ang = Math.atan2(s.rallyPos.y - s.pos.y, s.rallyPos.x - s.pos.x);
          s.pos.x += Math.cos(ang) * step;
          s.pos.y += Math.sin(ang) * step;
          s.facingLeft = s.rallyPos.x < s.pos.x;
        } else if (s.hp < s.maxHp) {
          s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.05 * dt);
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

      // Burn DoT
      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.hp -= e.burnDps * dt;
        if (e.hp <= 0) {
          this.onEnemyKilled(e);
          continue;
        }
      }

      // Stunned!
      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        alive.push(e);
        continue;
      }

      const def = TD_ENEMIES[e.kind];

      // Validate blocker (soldier or hero)
      let blockerSoldier: FriendlySoldier | null = null;
      let blockerHero: HeroInstance | null = null;
      if (e.engagedByType === 'soldier') {
        blockerSoldier = this.soldiers.find((s) => s.id === e.engagedById && s.hp > 0) ?? null;
        if (!blockerSoldier || dist(e.pos, blockerSoldier.pos) > 58) {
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
        if (!blockerHero || dist(e.pos, blockerHero.pos) > 68) {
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
            const actual = Math.max(3, Math.round(e.damage * (1 - blockerSoldier.armor)));
            blockerSoldier.hp -= actual;
            blockerSoldier.hitFlash = 1;
          } else if (blockerHero) {
            if (blockerHero.invulnTimer <= 0) {
              const actual = Math.max(4, Math.round(e.damage * 0.8));
              blockerHero.hp -= actual;
              blockerHero.hitFlash = 1;
              if (blockerHero.hp <= 0) {
                blockerHero.alive = false;
                blockerHero.respawnTimer = 14;
                blockerHero.blockedEnemyIds = [];
                this.releaseEnemyEngagement('hero', blockerHero.kind);
                this.addFloatText(blockerHero.pos, `⚠ ${TD_HEROES[blockerHero.kind].name} 負傷撤退 (14s復活)`, '#fca5a5', true);
              }
            }
          }
        }
        alive.push(e);
        continue;
      }

      // Ranged enemies pause briefly to shoot nearby friendly soldiers/heroes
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
              from: { x: e.pos.x, y: e.pos.y - 12 },
              pos: { x: e.pos.x, y: e.pos.y - 12 },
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

      // March forward along STAGE1_PATH toward our Shu Gate!
      const wp = STAGE1_PATH[e.pathIndex];
      const spd = e.speed * (e.slowTimer > 0 ? 0.58 : 1);
      const d = dist(e.pos, wp);
      const step = spd * dt;
      if (d <= step) {
        e.pos.x = wp.x;
        e.pos.y = wp.y;
        e.distanceTraveled += d;
        e.pathIndex++;
        if (e.pathIndex >= STAGE1_PATH.length) {
          // ENEMY CROSSED OUR GATE! -1 LIFE (10 leaks = defeat!)
          this.leaks++;
          this.lives = Math.max(0, this.lives - 1);
          this.gateFlashTimer = 0.85;
          this.screenShake = Math.max(this.screenShake, 8);
          this.sound.playDrum(68, 0.36, 0.28);
          this.addEffect('leak', SHU_GATE_POS, 52, '#ef4444', 0.65);
          this.addFloatText(
            { x: SHU_GATE_POS.x - 42, y: SHU_GATE_POS.y - 34 },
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
    const dmg = Math.max(3, Math.round(rawDmg * (1 - effArmor)));
    e.hp -= dmg;
    e.hitFlash = 1;
    if (burnDps > 0) {
      e.burnTimer = Math.max(e.burnTimer, 3.2);
      e.burnDps = Math.max(e.burnDps, burnDps);
    }
    if (e.hp <= 0) {
      this.onEnemyKilled(e);
    }
  }

  private onEnemyKilled(e: EnemyEntity): void {
    this.kills++;
    this.gold += e.reward;
    this.addFloatText(e.pos, `+${e.reward}`, '#fde047');
    if (TD_ENEMIES[e.kind].isBoss) {
      this.sound.playVictory();
      this.addEffect('explosion', e.pos, 72, '#facc15', 0.7);
      this.addFloatText({ x: e.pos.x, y: e.pos.y - 24 }, `🏆 斬殺 ${TD_ENEMIES[e.kind].name}！`, '#fef08a', true);
    }
  }

  private updateProjectiles(dt: number): void {
    const remaining: TdProjectile[] = [];
    for (const p of this.projectiles) {
      if (p.targetEnemyId !== undefined) {
        const te = this.enemies.find((x) => x.id === p.targetEnemyId && x.hp > 0);
        if (te) p.targetPos = { ...te.pos };
      } else if (p.targetSoldierId !== undefined) {
        const ts = this.soldiers.find((x) => x.id === p.targetSoldierId && x.hp > 0);
        if (ts) p.targetPos = { ...ts.pos };
      }

      p.progress += dt / p.duration;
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
            p.kind === 'fireball' ? 'fire_burst' : 'explosion',
            p.targetPos,
            p.splashRadius,
            p.kind === 'fireball' ? '#f97316' : '#facc15',
            0.48
          );
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            const d = dist(p.targetPos, e.pos);
            if (d <= p.splashRadius + e.radius) {
              const falloff = d < p.splashRadius * 0.45 ? 1 : 0.72;
              this.damageEnemy(e, p.damage * falloff, p.armorPierce, p.burnDps);
            }
          }
        } else {
          const te = this.enemies.find((x) => x.id === p.targetEnemyId && x.hp > 0);
          if (te) {
            this.damageEnemy(te, p.damage, p.armorPierce, p.burnDps);
            if (p.kind === 'fireball') {
              this.addEffect('fire_burst', te.pos, 26, '#f97316', 0.35);
            }
          }
        }
        continue;
      }

      remaining.push(p);
    }
    this.projectiles = remaining;
  }

  private addEffect(kind: TdEffect['kind'], pos: Vec2, radius: number, color: string, duration: number): void {
    this.effects.push({
      id: this.nextId++,
      kind,
      pos: { ...pos },
      radius,
      color,
      age: 0,
      duration,
    });
  }

  private addFloatText(pos: Vec2, text: string, color: string, big = false): void {
    this.floatingTexts.push({
      id: this.nextId++,
      pos: { x: pos.x, y: pos.y - 12 },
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
      this.waveIndex >= 0 && this.nextWaveCountdown > 1 ? Math.max(8, Math.round(this.nextWaveCountdown * 2.2)) : 0;

    const heroesSnap = Array.from(this.heroes.values()).map((h) => {
      const def = TD_HEROES[h.kind];
      return {
        kind: h.kind,
        pedestalId: h.pedestalId,
        name: def.name,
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
      selectedTowerSlotId: this.selectedTowerSlotId,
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
