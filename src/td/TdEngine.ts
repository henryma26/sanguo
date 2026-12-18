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
  HeroInstance,
  TdCorpse,
  TdDebris,
  TdEffect,
  TdEnemyKind,
  TdFloatingText,
  TdGroundDecal,
  TdHeroKind,
  TdParticle,
  TdProjectile,
  TdSnapshot,
  TdStatus,
  UltimateCutIn,
  Vec2,
} from './types';

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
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

  public selectedPedestalId: string | null = null;

  public heroes = new Map<string, HeroInstance>(); // keyed by pedestalId
  public enemies: EnemyEntity[] = [];
  public corpses: TdCorpse[] = [];
  public debris: TdDebris[] = [];
  public groundDecals: TdGroundDecal[] = [];
  public projectiles: TdProjectile[] = [];
  public effects: TdEffect[] = [];
  public particles: TdParticle[] = [];
  public floatingTexts: TdFloatingText[] = [];
  public activeCutIn: UltimateCutIn | null = null;

  public bannerText: string | null = null;
  private bannerTimer = 0;

  public gateFlashTimer = 0;
  public screenShake = 0;
  public screenFlash = 0;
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
    this.selectedPedestalId = null;
    this.heroes.clear();
    this.enemies = [];
    this.corpses = [];
    this.debris = [];
    this.groundDecals = [];
    this.projectiles = [];
    this.effects = [];
    this.particles = [];
    this.floatingTexts = [];
    this.activeCutIn = null;
    this.gateFlashTimer = 0;
    this.screenShake = 0;
    this.screenFlash = 0;
    this.elapsedSec = 0;
    this.showBanner('⚔ 點擊石雕【點將台】免費部署關羽並招募名將！武將坐鎮點將台於射程內截殺敵軍，勿讓 10 敵突破！', 7.5);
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
    this.emitSnapshot();
  }

  public clearSelections(): void {
    this.selectedPedestalId = null;
    this.emitSnapshot();
  }

  public isHeroDeployed(kind: TdHeroKind): boolean {
    for (const h of this.heroes.values()) {
      if (h.kind === kind) return true;
    }
    return false;
  }

  /* =========================================================
     HERO PEDESTAL DEPLOYMENT, UPGRADE, RECALL & ULTIMATE SKILLS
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
      pos: { ...ped.pos },
      attackTimer: 0.12,
      attackAnim: 0,
      castAnim: 0,
      upgradeAnim: 0,
      attackCounter: 0,
      specialCd: 0,
      facingLeft: ped.pos.x > 500,
      facingBlend: ped.pos.x > 500 ? -1 : 1,
      lastTargetAngle: ped.pos.x > 500 ? Math.PI : 0,
      totalSpent: def.deployCost,
      kills: 0,
    };
    this.heroes.set(pedestalId, hero);
    this.selectedPedestalId = null;
    this.sound.playHorn();
    this.addEffect('spawn', ped.pos, 58, def.glowColor, 0.65);
    this.spawnBurstParticles(ped.pos, def.glowColor, 20, 95);
    this.addFloatText(ped.pos, `⚔ ${def.name} 坐鎮【${ped.name}】！`, def.glowColor, true);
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
    hero.upgradeAnim = 1;
    this.selectedPedestalId = null;
    this.sound.playHorn();
    this.addEffect('spawn', hero.pos, 68, '#fde047', 0.78);
    this.spawnBurstParticles(hero.pos, '#fde047', 28, 130);
    const tierName = hero.level === 2 ? '名將覺醒・翡翠金龍台' : '無雙神將・帝王四龍壇';
    this.addFloatText(hero.pos, `★ ${def.name} 進階【${tierName}】！`, '#fef08a', true);
    this.emitSnapshot();
    return true;
  }

  public recallHero(pedestalId: string): boolean {
    const hero = this.heroes.get(pedestalId);
    if (!hero) return false;
    const refund = Math.round(hero.totalSpent * 0.8);
    this.gold += refund;
    this.heroes.delete(pedestalId);
    this.selectedPedestalId = null;
    this.sound.playDeploy(false);
    this.addFloatText(hero.pos, `↩ ${TD_HEROES[hero.kind].name} 調離 (+${refund}金)`, '#fde047');
    this.emitSnapshot();
    return true;
  }

  public getHeroEffectiveRange(hero: HeroInstance): number {
    const def = TD_HEROES[hero.kind];
    return Math.round(def.attackRange * (1 + (hero.level - 1) * 0.08));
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
    if (!hero || hero.specialCd > 0) return false;

    const def = TD_HEROES[hero.kind];
    const range = this.getHeroEffectiveRange(hero);
    const lvScale = 1 + (hero.level - 1) * 0.44;
    hero.specialCd = def.specialCooldown;
    hero.attackAnim = 1;
    hero.castAnim = 1;
    this.screenShake = Math.max(this.screenShake, 10);
    this.screenFlash = 0.35;
    this.sound.playHorn();

    // Trigger sleek anime-style Ultimate Cut-in Banner!
    this.activeCutIn = {
      heroKind: hero.kind,
      heroName: `${def.name}・${def.title}`,
      skillName: `${def.specialIcon} ${def.specialName}`,
      color: def.glowColor,
      portraitKey: def.portraitKey,
      age: 0,
      duration: 1.05,
    };

    const inRange = this.enemies
      .filter((e) => e.hp > 0 && dist(hero!.pos, e.pos) <= range + e.radius + 25)
      .sort((a, b) => b.distanceTraveled - a.distanceTraveled);

    if (hero.kind === 'guanyu') {
      const dmg = Math.round(380 * lvScale);
      const center = inRange[0]?.pos ?? hero.pos;
      this.addEffect('dragon_slash', center, 175, '#4ade80', 0.85);
      this.spawnBurstParticles(center, '#4ade80', 34, 170);
      for (const e of this.enemies) {
        if (e.hp > 0 && dist(hero.pos, e.pos) <= range + 35) {
          if (!TD_ENEMIES[e.kind].isBoss && e.hp / e.maxHp <= 0.26) {
            this.damageEnemy(e, e.hp + 99, true, 0, hero);
            this.addFloatText(e.pos, '⚔ 一刀斬殺!', '#fde047', true);
          } else {
            this.damageEnemy(e, dmg, true, 0, hero);
          }
        }
      }
    } else if (hero.kind === 'zhangfei') {
      const dmg = Math.round(175 * lvScale);
      this.addEffect('roar', hero.pos, range + 25, '#f87171', 0.85);
      this.spawnBurstParticles(hero.pos, '#f87171', 34, 180);
      for (const e of this.enemies) {
        if (e.hp > 0 && dist(hero.pos, e.pos) <= range + 30) {
          e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? 2.1 : 3.4);
          e.armorBreakTimer = Math.max(e.armorBreakTimer, 6.5);
          this.damageEnemy(e, dmg, true, 0, hero);
        }
      }
    } else if (hero.kind === 'huangzhong') {
      const center = inRange[0]?.pos ?? hero.pos;
      this.addEffect('arrow_rain', center, 165, '#fde047', 0.85);
      const arrowDmg = Math.round(115 * lvScale);
      if (inRange.length > 0) {
        for (let i = 0; i < 12; i++) {
          const t = inRange[i % inRange.length];
          this.projectiles.push({
            id: this.nextId++,
            kind: 'fire_arrow',
            from: { x: hero.pos.x + (Math.random() - 0.5) * 16, y: hero.pos.y - 38 },
            pos: { x: hero.pos.x, y: hero.pos.y - 38 },
            prevPos: { x: hero.pos.x, y: hero.pos.y - 38 },
            targetPos: { x: t.pos.x + (Math.random() - 0.5) * 12, y: t.pos.y + (Math.random() - 0.5) * 12 },
            targetEnemyId: t.id,
            progress: -i * 0.055,
            duration: 0.22,
            arcHeight: 64,
            damage: arrowDmg,
            splashRadius: 34,
            armorPierce: true,
            burnDps: 18,
            color: '#fb923c',
            ownerKind: 'huangzhong',
          });
        }
      }
    } else if (hero.kind === 'zhuge') {
      const center = inRange[0]?.pos ?? hero.pos;
      const dmg = Math.round(310 * lvScale);
      this.sound.playThunder();
      this.addEffect('bagua_storm', center, 185, '#c084fc', 0.98);
      this.spawnBurstParticles(center, '#d8b4fe', 38, 170);
      for (const e of this.enemies) {
        if (e.hp > 0 && dist(center, e.pos) <= 190 + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 4.5);
          e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? 1.1 : 1.7);
          this.damageEnemy(e, dmg, true, Math.round(32 * lvScale), hero);
        }
      }
    } else if (hero.kind === 'zhaoyun') {
      const strikeDmg = Math.round(122 * lvScale);
      this.addEffect('lightning', hero.pos, range, '#7dd3fc', 0.78);
      if (inRange.length > 0) {
        for (let i = 0; i < 8; i++) {
          const t = inRange[i % inRange.length];
          if (t.hp <= 0) continue;
          this.damageEnemy(t, strikeDmg, true, 0, hero);
          t.armorBreakTimer = Math.max(t.armorBreakTimer, 5.0);
          this.addEffect('chain_beam', hero.pos, 0, '#7dd3fc', 0.35, t.pos);
          this.spawnBurstParticles(t.pos, '#7dd3fc', 8, 110);
        }
      }
    } else if (hero.kind === 'machao') {
      const dmg = Math.round(335 * lvScale);
      this.sound.playExplosion(true);
      this.addEffect('lance_charge', hero.pos, range + 20, '#fde047', 0.85);
      this.spawnBurstParticles(hero.pos, '#fde047', 38, 190);
      for (const e of this.enemies) {
        if (e.hp > 0 && dist(hero.pos, e.pos) <= range + 30) {
          e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? 1.5 : 2.4);
          this.damageEnemy(e, dmg, true, 0, hero);
        }
      }
    }

    this.emitSnapshot();
    return true;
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
        { x: ENEMY_SPAWN_POS.x + 70, y: ENEMY_SPAWN_POS.y - 26 },
        `⚡ 提前開波 +${bonus} 軍費!`,
        '#fde047',
        true
      );
    }

    if (this.status === 'ready') {
      this.status = 'playing';
      if (this.heroes.size === 0) {
        this.deployHero('ped_west', 'guanyu');
      }
    }

    this.waveIndex = nextIdx;
    this.waveInProgress = true;
    this.nextWaveCountdown = 0;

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

    this.sound.playHorn();
    this.showBanner(`${wdef.title} — ${wdef.warning}`, 5.5);
    this.emitSnapshot();
    return true;
  }

  /* =========================================================
     MAIN SIMULATION TICK
     ========================================================= */
  public update(rawDt: number): void {
    const clampedRaw = Math.min(rawDt, 0.05);
    const dt = clampedRaw * (this.status === 'playing' ? this.speedMultiplier : 1);
    this.elapsedSec += clampedRaw;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= clampedRaw;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.gateFlashTimer > 0) this.gateFlashTimer = Math.max(0, this.gateFlashTimer - clampedRaw);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - clampedRaw * 24);
    if (this.screenFlash > 0) this.screenFlash = Math.max(0, this.screenFlash - clampedRaw * 1.4);
    if (this.activeCutIn) {
      this.activeCutIn.age += clampedRaw;
      if (this.activeCutIn.age >= this.activeCutIn.duration) this.activeCutIn = null;
    }
    for (const h of this.heroes.values()) {
      if (h.upgradeAnim > 0) h.upgradeAnim = Math.max(0, h.upgradeAnim - clampedRaw * 1.35);
    }

    if (this.status !== 'playing') {
      this.tickEffectsAndParticles(clampedRaw);
      this.uiEmitAcc += clampedRaw;
      if (this.uiEmitAcc >= 0.15) {
        this.uiEmitAcc = 0;
        this.emitSnapshot();
      }
      return;
    }

    this.updateWaves(dt);
    this.updateHeroes(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.tickEffectsAndParticles(dt);

    if (this.lives <= 0) {
      this.lives = 0;
      this.status = 'defeat';
      this.sound.playDrum(68, 0.38, 0.3);
      this.showBanner('💔 10 名敵兵已長驅突破雄關！防線失守！', 10);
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
      this.showBanner('🏆 蜀漢名將全殲黃巾大軍，守住烽火涿郡關！', 10);
      this.emitSnapshot();
      return;
    }

    this.uiEmitAcc += clampedRaw;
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

      if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
        this.waveInProgress = false;
        const cleared = STAGE1_WAVES[this.waveIndex];
        if (cleared) {
          this.gold += cleared.clearBonus;
          this.addFloatText(
            { x: SHU_GATE_POS.x - 85, y: SHU_GATE_POS.y - 38 },
            `🏆 波次全殲 +${cleared.clearBonus} 軍費!`,
            '#fde047',
            true
          );
        }
        if (this.waveIndex < STAGE1_WAVES.length - 1) {
          this.nextWaveCountdown = 11;
          const upcoming = STAGE1_WAVES[this.waveIndex + 1];
          this.showBanner(`✅ 第 ${this.waveIndex + 1} 波全殲！11 秒後【${upcoming.title}】來襲（可提前開波拿獎金）`, 5);
        }
      }
    } else if (this.waveIndex >= 0 && this.waveIndex < STAGE1_WAVES.length - 1) {
      this.nextWaveCountdown -= dt;
      if (this.nextWaveCountdown <= 0) this.callNextWave();
    }
  }

  private spawnEnemy(kind: TdEnemyKind): void {
    const def = TD_ENEMIES[kind];
    const laneOffset = def.isBoss ? (Math.random() - 0.5) * 5 : (Math.random() - 0.5) * 19;
    this.enemies.push({
      id: this.nextId++,
      kind,
      pos: { x: ENEMY_SPAWN_POS.x, y: ENEMY_SPAWN_POS.y + laneOffset },
      pathIndex: 1,
      laneOffset,
      distanceTraveled: 0,
      hp: def.maxHp,
      maxHp: def.maxHp,
      speed: def.speed,
      armor: def.armor,
      reward: def.reward,
      radius: def.radius,
      facingLeft: false,
      facingBlend: 1,
      stridePhase: Math.random() * 4,
      recoilAnim: 0,
      burnTimer: 0,
      burnDps: 0,
      slowTimer: 0,
      stunTimer: 0,
      armorBreakTimer: 0,
      hitFlash: 0,
    });
    if (def.isBoss) {
      this.sound.playHorn();
      this.screenShake = Math.max(this.screenShake, 7);
      this.showBanner(`👹 強敵臨關：【${def.name}】親自領軍殺入古道！`, 5.5);
    }
  }

  /** Every Hero stays stationed on their carved Pedestal and attacks enemies passing through their Range! */
  private updateHeroes(dt: number): void {
    for (const hero of this.heroes.values()) {
      const def = TD_HEROES[hero.kind];
      if (hero.specialCd > 0) hero.specialCd = Math.max(0, hero.specialCd - dt);
      if (hero.attackAnim > 0) hero.attackAnim = Math.max(0, hero.attackAnim - dt * 2.15);
      if (hero.castAnim > 0) hero.castAnim = Math.max(0, hero.castAnim - dt * 1.15);

      // Smooth 3D horizontal turn interpolation (eliminates abrupt 1-frame mirror snap!)
      const targetFacing = hero.facingLeft ? -1 : 1;
      hero.facingBlend += (targetFacing - hero.facingBlend) * Math.min(1, dt * 15);
      if (Math.abs(targetFacing - hero.facingBlend) < 0.01) hero.facingBlend = targetFacing;

      // Subtle drifting spirit motes rising gently from each stationed Hero's carved pedestal!
      const moteRate = hero.level === 3 ? 3.8 : hero.level === 2 ? 2.4 : 1.3;
      if (Math.random() < dt * moteRate) {
        const moteColor =
          hero.kind === 'zhuge' && hero.level === 2
            ? '#38bdf8'
            : hero.kind === 'zhuge' && hero.level === 3
              ? '#f5d0fe'
              : hero.level === 3
                ? '#fde047'
                : def.glowColor;
        this.particles.push({
          x: hero.pos.x + (Math.random() - 0.5) * 34,
          y: hero.pos.y - 4 + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 10,
          vy: -17 - Math.random() * 15,
          size: (hero.level === 3 ? 1.8 : 1.35) + Math.random() * 1.1,
          color: moteColor,
          age: 0,
          duration: 0.72 + Math.random() * 0.45,
        });
      }

      hero.attackTimer -= dt;
      if (hero.attackTimer > 0) continue;

      const range = this.getHeroEffectiveRange(hero);
      // Target enemy furthest along the cobblestone road inside this Hero's attack range!
      let target: EnemyEntity | null = null;
      let bestProg = -1;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(hero.pos, e.pos) <= range + e.radius) {
          if (e.distanceTraveled > bestProg) {
            bestProg = e.distanceTraveled;
            target = e;
          }
        }
      }

      if (!target) continue;

      hero.facingLeft = target.pos.x < hero.pos.x;
      hero.lastTargetAngle = Math.atan2(target.pos.y - hero.pos.y, target.pos.x - hero.pos.x);
      const speedBoost = hero.level === 3 ? 0.84 : hero.level === 2 ? 0.92 : 1;
      hero.attackTimer = def.attackInterval * speedBoost;
      hero.attackAnim = 1;
      hero.attackCounter++;
      const lvDmg = Math.round(def.damage * (1 + (hero.level - 1) * 0.4));

      this.fireHeroAttack(hero, target, lvDmg);
    }
  }

  private fireHeroAttack(hero: HeroInstance, target: EnemyEntity, baseDmg: number): void {
    const origin = { x: hero.pos.x + (hero.facingLeft ? -18 : 18), y: hero.pos.y - 34 };
    const ang = hero.lastTargetAngle;

    if (hero.kind === 'guanyu') {
      // TRUE CLOSE-RANGE MELEE CLEAVE! Direct sweeping Green Dragon Crescent Blade slash — NO flying energy wave!
      const isWhirlwind = hero.attackCounter % 3 === 0;
      const dmg = isWhirlwind ? Math.round(baseDmg * 1.9) : baseDmg;
      const slashColor = hero.level === 3 ? '#bef264' : hero.level === 2 ? '#34d399' : '#4ade80';
      this.sound.playClash();
      if (isWhirlwind) this.addFloatText(hero.pos, '🐉 青龍旋風斬!', '#4ade80');

      const swingCenter = isWhirlwind
        ? hero.pos
        : { x: hero.pos.x + Math.cos(ang) * 44, y: hero.pos.y + Math.sin(ang) * 34 };
      const hitRadius = isWhirlwind ? this.getHeroEffectiveRange(hero) + 12 : 82;

      this.addEffect(
        'melee_cleave',
        isWhirlwind ? hero.pos : { x: hero.pos.x + Math.cos(ang) * 14, y: hero.pos.y - 16 + Math.sin(ang) * 10 },
        isWhirlwind ? 132 : 104,
        slashColor,
        isWhirlwind ? 0.36 : 0.28,
        target.pos,
        ang,
        hero.level
      );
      if (isWhirlwind || Math.random() < 0.45) {
        this.addGroundDecal(target.pos.x, target.pos.y, 'slash', ang, isWhirlwind ? 30 : 20, 4.5);
      }

      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(swingCenter, e.pos) <= hitRadius + e.radius) {
          this.damageEnemy(e, dmg, isWhirlwind, 0, hero);
          this.spawnBurstParticles(e.pos, slashColor, isWhirlwind ? 9 : 5, 105);
        }
      }
    } else if (hero.kind === 'zhangfei') {
      // TRUE CLOSE-RANGE MELEE SPEAR SLAM! Direct downward smash onto nearby enemies — NO floating orb!
      const isRoarAuto = hero.attackCounter % 3 === 0;
      const dmg = isRoarAuto ? Math.round(baseDmg * 1.55) : baseDmg;
      const slamColor = hero.level === 3 ? '#fca5a5' : '#f87171';
      this.sound.playExplosion(false);
      if (isRoarAuto) this.addFloatText(hero.pos, '💢 當陽裂地擊!', '#fca5a5');

      const slamRadius = isRoarAuto ? 94 : 68;
      this.addEffect(
        'melee_slam',
        origin,
        slamRadius,
        slamColor,
        0.34,
        target.pos,
        ang,
        hero.level
      );
      this.addGroundDecal(target.pos.x, target.pos.y, 'crack', ang, isRoarAuto ? 28 : 20, 5.2);
      this.spawnBurstParticles(target.pos, slamColor, isRoarAuto ? 14 : 8, 120);

      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(target.pos, e.pos) <= slamRadius + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, isRoarAuto ? 3.2 : 1.8);
          if (isRoarAuto) e.armorBreakTimer = Math.max(e.armorBreakTimer, 4.0);
          this.damageEnemy(e, dmg, isRoarAuto, 0, hero);
        }
      }
    } else if (hero.kind === 'huangzhong') {
      // TRUE LONG-RANGE ARCHER! Fires blazing golden arrows from afar!
      const isFireCrit = hero.attackCounter % 3 === 0;
      const arrowColor = isFireCrit || hero.level === 3 ? '#fb923c' : '#fde047';
      this.sound.playArrow();
      this.spawnBurstParticles(origin, arrowColor, 4, 52);
      if (isFireCrit) this.addFloatText(hero.pos, '🔥 烈焰貫穿箭!', '#fde047');
      this.projectiles.push({
        id: this.nextId++,
        kind: isFireCrit ? 'fire_arrow' : 'gold_arrow',
        from: origin,
        pos: { ...origin },
        prevPos: { ...origin },
        targetPos: { ...target.pos },
        targetEnemyId: target.id,
        progress: 0,
        duration: 0.19,
        arcHeight: isFireCrit ? 22 : 28,
        damage: isFireCrit ? Math.round(baseDmg * 2.2) : baseDmg,
        splashRadius: isFireCrit ? 42 : 0,
        armorPierce: isFireCrit,
        burnDps: isFireCrit ? 20 : hero.level === 3 ? 10 : 0,
        color: arrowColor,
        ownerKind: 'huangzhong',
      });
    } else if (hero.kind === 'zhuge') {
      // TRUE LONG-RANGE ARCANE STRATEGIST! Fan magic evolves color across Lv.1 -> Lv.2 -> Lv.3!
      const isChain = hero.attackCounter % 3 === 0;
      const magicColor = hero.level === 3 ? '#f5d0fe' : hero.level === 2 ? '#38bdf8' : '#c084fc';
      this.spawnBurstParticles(origin, magicColor, 5, 58);
      if (isChain) {
        this.sound.playThunder();
        this.addFloatText(hero.pos, '⚡ 八卦連環雷!', magicColor);
        const chainTargets = this.enemies
          .filter((e) => e.hp > 0 && dist(target.pos, e.pos) <= 145)
          .sort((a, b) => dist(target.pos, a.pos) - dist(target.pos, b.pos))
          .slice(0, 5);
        let prev = origin;
        for (const e of chainTargets) {
          this.addEffect('chain_beam', prev, 0, magicColor, 0.36, e.pos, ang, hero.level);
          this.spawnBurstParticles(e.pos, magicColor, 8, 90);
          e.slowTimer = Math.max(e.slowTimer, 2.8);
          this.damageEnemy(e, Math.round(baseDmg * 1.4), true, 18, hero);
          prev = e.pos;
        }
      } else {
        this.sound.playTactic('fire');
        this.projectiles.push({
          id: this.nextId++,
          kind: 'bagua_orb',
          from: origin,
          pos: { ...origin },
          prevPos: { ...origin },
          targetPos: { ...target.pos },
          targetEnemyId: target.id,
          progress: 0,
          duration: 0.28,
          arcHeight: 32,
          damage: baseDmg,
          splashRadius: 48,
          armorPierce: true,
          burnDps: 16,
          slowSec: 1.6,
          color: magicColor,
          ownerKind: 'zhuge',
        });
      }
    } else if (hero.kind === 'zhaoyun') {
      // TRUE CLOSE-RANGE RAPID SPEAR THRUST! Direct silver-dragon thrust streaks — NO projectile!
      const isPierce = hero.attackCounter % 4 === 0;
      const spearColor = hero.level === 3 ? '#e0f2fe' : '#7dd3fc';
      if (isPierce) {
        this.sound.playThunder();
        this.addFloatText(hero.pos, '🌀 銀龍七連刺!', '#7dd3fc');
        const range = this.getHeroEffectiveRange(hero);
        const hits = this.enemies
          .filter((e) => e.hp > 0 && dist(hero.pos, e.pos) <= range + e.radius + 16)
          .sort((a, b) => dist(target.pos, a.pos) - dist(target.pos, b.pos))
          .slice(0, 4);
        for (const e of hits) {
          const eAng = Math.atan2(e.pos.y - hero.pos.y, e.pos.x - hero.pos.x);
          this.addEffect('melee_thrust', origin, 0, spearColor, 0.26, e.pos, eAng, hero.level);
          this.spawnBurstParticles(e.pos, spearColor, 8, 110);
          this.damageEnemy(e, Math.round(baseDmg * 1.85), true, 0, hero);
        }
      } else {
        this.sound.playClash();
        this.addEffect('melee_thrust', origin, 0, spearColor, 0.2, target.pos, ang, hero.level);
        this.spawnBurstParticles(target.pos, spearColor, 6, 90);
        this.damageEnemy(target, baseDmg, false, 0, hero);
      }
    } else if (hero.kind === 'machao') {
      // TRUE CLOSE-RANGE THUNDER LANCE STRIKE! Direct sweeping golden thunder lance — NO projectile!
      const isThunder = hero.attackCounter % 3 === 0;
      const dmg = isThunder ? Math.round(baseDmg * 1.55) : baseDmg;
      const lanceColor = hero.level === 3 ? '#fef9c3' : '#fde047';
      this.sound.playExplosion(false);
      if (isThunder) this.addFloatText(hero.pos, '⚡ 西涼奔雷挑!', '#fef08a');

      const splash = isThunder ? 92 : 60;
      this.addEffect('melee_thunder', origin, splash, lanceColor, 0.32, target.pos, ang, hero.level);
      this.spawnBurstParticles(target.pos, lanceColor, isThunder ? 15 : 8, 125);

      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (dist(target.pos, e.pos) <= splash + e.radius) {
          if (isThunder) {
            e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? 0.55 : 1.1);
          }
          this.damageEnemy(e, dmg, isThunder, 0, hero);
        }
      }
    }
  }

  /** Enemies march unhindered along the painted Han cobblestone road toward our Fortress! */
  private updateEnemies(dt: number): void {
    const alive: EnemyEntity[] = [];

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const edef = TD_ENEMIES[e.kind];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      if (e.recoilAnim > 0) e.recoilAnim = Math.max(0, e.recoilAnim - dt * 5.2);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.armorBreakTimer > 0) e.armorBreakTimer = Math.max(0, e.armorBreakTimer - dt);

      // Smooth enemy facing turn around bends
      const targetFace = e.facingLeft ? -1 : 1;
      e.facingBlend += (targetFace - e.facingBlend) * Math.min(1, dt * 14);
      if (Math.abs(targetFace - e.facingBlend) < 0.01) e.facingBlend = targetFace;

      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.hp -= e.burnDps * dt;
        if (Math.random() < dt * 8) {
          this.particles.push({
            x: e.pos.x + (Math.random() - 0.5) * 14,
            y: e.pos.y - 12,
            vx: (Math.random() - 0.5) * 14,
            vy: -24 - Math.random() * 18,
            size: 2.2,
            color: '#fb923c',
            age: 0,
            duration: 0.4,
          });
        }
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

      const wp = STAGE1_PATH[e.pathIndex];
      const prevWp = STAGE1_PATH[Math.max(0, e.pathIndex - 1)];
      const nextWp = STAGE1_PATH[Math.min(STAGE1_PATH.length - 1, e.pathIndex + 1)];
      // Compute smooth road perpendicular normal at current waypoint so troops march side-by-side naturally!
      const tdx = nextWp.x - prevWp.x;
      const tdy = nextWp.y - prevWp.y;
      const tlen = Math.hypot(tdx, tdy) || 1;
      const nx = -tdy / tlen;
      const ny = tdx / tlen;
      const isFinalWp = e.pathIndex === STAGE1_PATH.length - 1;
      const targetPt = {
        x: wp.x + (isFinalWp ? 0 : nx * e.laneOffset),
        y: wp.y + (isFinalWp ? 0 : ny * e.laneOffset),
      };

      const spd = e.speed * (e.slowTimer > 0 ? 0.54 : 1);
      const d = dist(e.pos, targetPt);
      const step = spd * dt;
      const prevSin = Math.sin(e.stridePhase);
      // Foot-to-ground synchronized radian phase: planted foot speed matches ground travel speed (ZERO skating!)
      e.stridePhase += step * (edef.isCavalry ? 0.145 : edef.isBoss ? 0.125 : 0.142);
      const nextSin = Math.sin(e.stridePhase);

      // Kick up subtle stone-road dust puff exactly on boot / hoof foot-plant contact!
      if (this.particles.length < 240 && ((prevSin > 0 && nextSin <= 0) || (edef.isCavalry && prevSin < 0 && nextSin >= 0))) {
        this.particles.push({
          x: e.pos.x + (Math.random() - 0.5) * 10,
          y: e.pos.y + 3,
          vx: (e.facingLeft ? 10 : -10) + (Math.random() - 0.5) * 8,
          vy: -4 - Math.random() * 6,
          size: edef.isBoss ? 2.8 : edef.isCavalry ? 2.4 : 1.6,
          color: '#b5a38a',
          age: 0,
          duration: 0.36,
        });
      }

      // Smooth rounded corner turn: advance intermediate waypoint slightly early (within 14px) so bends curve gracefully!
      const reachThreshold = isFinalWp ? step : Math.max(step, 14);
      if (d <= reachThreshold) {
        if (isFinalWp) {
          this.leaks++;
          this.lives = Math.max(0, this.lives - 1);
          this.gateFlashTimer = 0.9;
          this.screenShake = Math.max(this.screenShake, 9);
          this.sound.playDrum(68, 0.36, 0.28);
          this.addEffect('leak', SHU_GATE_POS, 64, '#ef4444', 0.65);
          this.spawnBurstParticles(SHU_GATE_POS, '#ef4444', 18, 120);
          this.addFloatText(
            { x: SHU_GATE_POS.x - 86, y: SHU_GATE_POS.y - 36 },
            `🚨 敵兵突破！防線 -1 (${this.lives}/${TD_MAX_LIVES})`,
            '#f87171',
            true
          );
          continue;
        }
        e.pathIndex++;
        const nextTarget = STAGE1_PATH[e.pathIndex];
        const ang = Math.atan2(nextTarget.y - e.pos.y, nextTarget.x - e.pos.x);
        e.pos.x += Math.cos(ang) * step;
        e.pos.y += Math.sin(ang) * step;
        e.distanceTraveled += step;
        e.facingLeft = nextTarget.x < e.pos.x;
      } else {
        const ang = Math.atan2(targetPt.y - e.pos.y, targetPt.x - e.pos.x);
        e.pos.x += Math.cos(ang) * step;
        e.pos.y += Math.sin(ang) * step;
        e.distanceTraveled += step;
        e.facingLeft = targetPt.x < e.pos.x;
      }

      alive.push(e);
    }

    this.enemies = alive;
  }

  private damageEnemy(
    e: EnemyEntity,
    rawDmg: number,
    armorPierce: boolean,
    burnDps: number,
    owner?: HeroInstance
  ): void {
    if (e.hp <= 0) return;
    let effArmor = armorPierce ? 0 : e.armor;
    if (e.armorBreakTimer > 0) effArmor *= 0.42;
    const dmg = Math.max(4, Math.round(rawDmg * (1 - effArmor)));
    e.hp -= dmg;
    e.hitFlash = 1;
    e.recoilAnim = 1;
    if (burnDps > 0) {
      e.burnTimer = Math.max(e.burnTimer, 3.2);
      e.burnDps = Math.max(e.burnDps, burnDps);
    }
    if (e.hp <= 0) {
      if (owner) owner.kills++;
      this.onEnemyKilled(e, owner);
    }
  }

  private onEnemyKilled(e: EnemyEntity, killer?: HeroInstance): void {
    const def = TD_ENEMIES[e.kind];
    this.kills++;
    this.gold += e.reward;

    // Calculate knockback impulse away from killing blow (so enemies visibly tumble backward onto the cobblestones!)
    let kbX = e.facingLeft ? 1 : -1;
    let kbY = (Math.random() - 0.5) * 0.6;
    if (killer) {
      const dx = e.pos.x - killer.pos.x;
      const dy = e.pos.y - killer.pos.y;
      const len = Math.hypot(dx, dy) || 1;
      kbX = dx / len;
      kbY = dy / len;
    }
    const kbSpeed = def.isBoss ? 34 : def.isCavalry ? 76 : 64;
    const fallDir = kbX >= 0 ? 1 : -1;

    this.corpses.push({
      id: this.nextId++,
      kind: e.kind,
      pos: { ...e.pos },
      vx: kbX * kbSpeed,
      vy: kbY * kbSpeed * 0.65,
      z: 2,
      vz: def.isBoss ? 68 : def.isCavalry ? 108 : 92,
      rot: 0,
      targetRot: fallDir * (Math.PI * 0.47 + (Math.random() - 0.5) * 0.14),
      facingLeft: e.facingLeft,
      scale: def.scale ?? 1,
      isBoss: Boolean(def.isBoss),
      isCavalry: Boolean(def.isCavalry),
      hitGround: false,
      age: 0,
      duration: def.isBoss ? 2.5 : 1.55,
    });

    // Spawn 2-4 tiny spinning armor / yellow-turban cloth / iron blade debris shards bouncing onto the stone road!
    const debrisCount = def.isBoss ? 6 : 2;
    const debrisColors = ['#d4a72c', '#6b7280', '#92400e', '#cbd5e1'];
    for (let i = 0; i < debrisCount; i++) {
      if (this.debris.length > 48) break;
      const da = Math.random() * Math.PI * 2;
      const dsp = 35 + Math.random() * 65;
      this.debris.push({
        x: e.pos.x,
        y: e.pos.y - 14,
        z: 10 + Math.random() * 14,
        vx: kbX * 30 + Math.cos(da) * dsp,
        vy: kbY * 20 + Math.sin(da) * dsp * 0.5,
        vz: 85 + Math.random() * 85,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 18,
        size: def.isBoss ? 3.8 : 2.6,
        color: debrisColors[i % debrisColors.length],
        age: 0,
        duration: 0.75 + Math.random() * 0.45,
      });
    }

    this.spawnBurstParticles(e.pos, def.isBoss ? '#fde047' : '#fca5a5', def.isBoss ? 28 : 7, def.isBoss ? 120 : 85);
    this.addFloatText(e.pos, `+${e.reward}`, '#fde047');
    if (def.isBoss) {
      this.sound.playVictory();
      this.screenShake = Math.max(this.screenShake, 11);
      this.addGroundDecal(e.pos.x, e.pos.y, 'crack', 0, 34, 7.0);
      this.addEffect('explosion', e.pos, 92, '#facc15', 0.8);
      this.addFloatText({ x: e.pos.x, y: e.pos.y - 28 }, `🏆 斬殺 ${def.name}！`, '#fef08a', true);
    }
  }

  private addGroundDecal(
    x: number,
    y: number,
    kind: TdGroundDecal['kind'],
    angle: number,
    radius: number,
    duration = 5.0
  ): void {
    if (this.groundDecals.length >= 26) this.groundDecals.shift();
    this.groundDecals.push({ x, y, kind, angle, radius, age: 0, duration });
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
      }

      p.prevPos = { ...p.pos };
      const t = Math.min(1, p.progress);
      p.pos.x = p.from.x + (p.targetPos.x - p.from.x) * t;
      p.pos.y = p.from.y + (p.targetPos.y - p.from.y) * t;

      // Glowing particle trail along projectile flight
      if (this.particles.length < 240 && Math.random() < 0.65) {
        const lift = Math.sin(t * Math.PI) * p.arcHeight;
        this.particles.push({
          x: p.pos.x,
          y: p.pos.y - lift,
          vx: (Math.random() - 0.5) * 18,
          vy: (Math.random() - 0.5) * 18,
          size: p.kind === 'jade_wave' || p.kind === 'bagua_orb' ? 3.2 : 2.1,
          color: p.color,
          age: 0,
          duration: 0.24,
        });
      }

      if (p.progress >= 1) {
        const ownerHero = Array.from(this.heroes.values()).find((h) => h.kind === p.ownerKind);
        if (p.splashRadius > 0) {
          const fxKind =
            p.kind === 'jade_wave'
              ? 'dragon_slash'
              : p.kind === 'crimson_shock'
                ? 'roar'
                : p.kind === 'thunder_lance'
                  ? 'lance_charge'
                  : 'fire_burst';
          this.addEffect(fxKind, p.targetPos, p.splashRadius, p.color, 0.42);
          this.addGroundDecal(p.targetPos.x, p.targetPos.y, 'scorch', 0, Math.min(26, p.splashRadius * 0.42), 4.5);
          this.spawnBurstParticles(p.targetPos, p.color, 12, 105);
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (dist(p.targetPos, e.pos) <= p.splashRadius + e.radius) {
              if (p.slowSec) e.slowTimer = Math.max(e.slowTimer, p.slowSec);
              if (p.stunSec) {
                e.stunTimer = Math.max(e.stunTimer, TD_ENEMIES[e.kind].isBoss ? p.stunSec * 0.45 : p.stunSec);
              }
              if (p.armorBreakSec) e.armorBreakTimer = Math.max(e.armorBreakTimer, p.armorBreakSec);
              this.damageEnemy(e, p.damage, p.armorPierce, p.burnDps, ownerHero);
            }
          }
        } else {
          const te = this.enemies.find((x) => x.id === p.targetEnemyId && x.hp > 0);
          if (te) {
            this.spawnBurstParticles(te.pos, p.color, 6, 75);
            if (p.slowSec) te.slowTimer = Math.max(te.slowTimer, p.slowSec);
            this.damageEnemy(te, p.damage, p.armorPierce, p.burnDps, ownerHero);
          }
        }
        continue;
      }

      remaining.push(p);
    }
    this.projectiles = remaining;
  }

  private addEffect(
    kind: TdEffect['kind'],
    pos: Vec2,
    radius: number,
    color: string,
    duration: number,
    endPos?: Vec2,
    angle?: number,
    tier?: 1 | 2 | 3
  ): void {
    this.effects.push({
      id: this.nextId++,
      kind,
      pos: { ...pos },
      endPos: endPos ? { ...endPos } : undefined,
      angle,
      tier,
      radius,
      color,
      age: 0,
      duration,
    });
  }

  private spawnBurstParticles(pos: Vec2, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 260) break;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * speed;
      this.particles.push({
        x: pos.x,
        y: pos.y - 12,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 18,
        size: 1.8 + Math.random() * 2.8,
        color,
        age: 0,
        duration: 0.35 + Math.random() * 0.3,
        gravity: 95,
      });
    }
  }

  private addFloatText(pos: Vec2, text: string, color: string, big = false): void {
    this.floatingTexts.push({
      id: this.nextId++,
      pos: { x: pos.x, y: pos.y - 24 },
      text,
      color,
      age: 0,
      duration: big ? 1.5 : 0.9,
      big,
    });
  }

  private tickEffectsAndParticles(dt: number): void {
    for (const fx of this.effects) fx.age += dt;
    this.effects = this.effects.filter((fx) => fx.age < fx.duration);

    for (const gd of this.groundDecals) gd.age += dt;
    this.groundDecals = this.groundDecals.filter((gd) => gd.age < gd.duration);

    // Simulate falling corpses: articulated collapse -> cobblestone impact dust -> smoke dissolve!
    for (const c of this.corpses) {
      c.age += dt;
      if (!c.hitGround) {
        c.pos.x += c.vx * dt;
        c.pos.y += c.vy * dt;
        c.vx *= Math.max(0, 1 - dt * 3.5);
        c.vy *= Math.max(0, 1 - dt * 3.5);
        c.vz -= (c.isBoss ? 290 : 420) * dt;
        c.z += c.vz * dt;
        c.rot += (c.targetRot - c.rot) * Math.min(1, dt * (c.isBoss ? 5.2 : 8.5));
        if (c.z <= 0) {
          c.z = 0;
          c.hitGround = true;
          c.rot = c.targetRot;
          const dustN = c.isBoss ? 12 : 5;
          for (let i = 0; i < dustN; i++) {
            if (this.particles.length >= 260) break;
            const a = Math.random() * Math.PI * 2;
            const sp = 14 + Math.random() * (c.isBoss ? 48 : 28);
            this.particles.push({
              x: c.pos.x + (Math.random() - 0.5) * 14,
              y: c.pos.y + 2,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp * 0.45 - 6,
              size: c.isBoss ? 4.0 : 2.5,
              color: '#a89a84',
              age: 0,
              duration: 0.45 + Math.random() * 0.25,
            });
          }
          if (c.isBoss) this.screenShake = Math.max(this.screenShake, 7);
        }
      } else {
        c.pos.x += c.vx * dt * 0.25;
        c.pos.y += c.vy * dt * 0.25;
        c.vx *= Math.max(0, 1 - dt * 10);
        c.vy *= Math.max(0, 1 - dt * 10);
        if (c.age > c.duration - 0.65 && this.particles.length < 250 && Math.random() < dt * 7) {
          this.particles.push({
            x: c.pos.x + (Math.random() - 0.5) * 18,
            y: c.pos.y - 2,
            vx: (Math.random() - 0.5) * 8,
            vy: -14 - Math.random() * 10,
            size: 2.2 + Math.random() * 1.8,
            color: c.isBoss ? '#f59e0b' : '#64748b',
            age: 0,
            duration: 0.48,
          });
        }
      }
    }
    this.corpses = this.corpses.filter((c) => c.age < c.duration);

    // Simulate bouncing helmet/blade debris shards
    for (const d of this.debris) {
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vz -= 440 * dt;
      d.z += d.vz * dt;
      d.rot += d.vrot * dt;
      if (d.z <= 0) {
        d.z = 0;
        d.vz = Math.abs(d.vz) * 0.36;
        d.vx *= 0.62;
        d.vy *= 0.62;
        d.vrot *= 0.55;
      }
    }
    this.debris = this.debris.filter((d) => d.age < d.duration);

    for (const pt of this.particles) {
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.gravity) pt.vy += pt.gravity * dt;
    }
    this.particles = this.particles.filter((pt) => pt.age < pt.duration);

    for (const ft of this.floatingTexts) {
      ft.age += dt;
      ft.pos.y -= 26 * dt;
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

    const bossEnt = this.enemies.find((e) => e.hp > 0 && TD_ENEMIES[e.kind].isBoss);
    const activeBoss = bossEnt
      ? { name: TD_ENEMIES[bossEnt.kind].name, hp: Math.max(0, Math.round(bossEnt.hp)), maxHp: bossEnt.maxHp }
      : null;

    const heroesSnap = Array.from(this.heroes.values()).map((h) => {
      const def = TD_HEROES[h.kind];
      return {
        kind: h.kind,
        pedestalId: h.pedestalId,
        name: def.name,
        roleTag: def.roleTag,
        level: h.level,
        kills: h.kills,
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
      canCallWaveEarly,
      earlyCallBonus,
      speedMultiplier: this.speedMultiplier,
      selectedPedestalId: this.selectedPedestalId,
      activeBoss,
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
