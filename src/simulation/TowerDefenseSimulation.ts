import { EventBus } from '../core/EventBus';
import { ObjectPool } from '../core/ObjectPool';
import type {
  ArchetypeDef,
  CharacterDef,
  EnemyArchetypeDef,
  SkillDef,
  StageDef,
  Vec2,
} from '../schemas';
import { CharacterFsm } from './CharacterFsm';
import type {
  EnemyEntity,
  HeroEntity,
  ProjectileEntity,
  SimulationEventMap,
  SimulationSnapshot,
  SimulationStatus,
  TargetPriority,
  TrapState,
} from './types';

interface PendingSpawn {
  enemyId: string;
  spawnAt: number;
  lane?: number;
}

export interface SimulationDataRegistry {
  archetypes: Map<string, ArchetypeDef>;
  characters: Map<string, CharacterDef>;
  skills: Map<string, SkillDef>;
  enemies: Map<string, EnemyArchetypeDef>;
}

/**
 * Pure Headless Tower Defense Simulation Engine:
 * Zero DOM / PixiJS dependencies — runs cleanly in Node tests or browsers.
 * All visuals, VFX, audio, and UI subscribe via EventBus.
 */
export class TowerDefenseSimulation {
  public readonly events = new EventBus<SimulationEventMap>();
  public readonly stage: StageDef;
  public readonly registry: SimulationDataRegistry;

  public status: SimulationStatus = 'prep';
  public gold = 0;
  public lives = 10;
  public waveIndex = -1;
  public kills = 0;
  public speedMultiplier: 1 | 2 = 1;
  public selectedPedestalId: string | null = null;
  public simTime = 0;

  public readonly heroes = new Map<string, HeroEntity>(); // key = pedestalId
  public readonly enemies: EnemyEntity[] = [];
  public readonly activeProjectiles: ProjectileEntity[] = [];
  public traps: TrapState[] = [];
  public activeFireZones: Array<{ id: number; x: number; y: number; radius: number; remaining: number; duration: number }> = [];

  public fever = 0;
  public feverTimer = 0;
  public fireCooldown = 0;
  public inspireCooldown = 0;
  public inspireTimer = 0;
  private feverIdleTimer = 0;
  private fireSfxCooldown = 0;

  private readonly projectilePool: ObjectPool<ProjectileEntity>;
  private spawnQueue: PendingSpawn[] = [];
  private waveElapsed = 0;
  private nextWaveTimer = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private nextEnemyId = 1;
  private nextProjectileId = 1;
  private nextFireZoneId = 1;
  private uiNotifyAccum = 0;

  constructor(stage: StageDef, registry: SimulationDataRegistry) {
    this.stage = stage;
    this.registry = registry;
    this.projectilePool = new ObjectPool<ProjectileEntity>(
      () => ({
        id: 0,
        active: false,
        sourceHeroId: '',
        skillId: '',
        pos: { x: 0, y: 0 },
        prevPos: { x: 0, y: 0 },
        targetEnemyId: 0,
        targetPos: { x: 0, y: 0 },
        speed: 600,
        damage: 0,
        isCrit: false,
        empowered: false,
        aoeRadius: 0,
        pierceLeft: 0,
        hitEnemyIds: new Set<number>(),
        slowFactor: 0,
        slowDuration: 0,
        armorBreak: 0,
        vfxColor: '#fbbf24',
        vfxSecondaryColor: '#fef08a',
        vfxType: 'arrow_trail',
      }),
      (p) => {
        p.active = false;
        p.empowered = false;
        p.hitEnemyIds.clear();
      },
      24,
      256
    );
    this.reset();
  }

  public reset(): void {
    this.status = 'prep';
    this.gold = this.stage.startingGold;
    this.lives = this.stage.maxLives;
    this.waveIndex = -1;
    this.kills = 0;
    this.speedMultiplier = 1;
    this.selectedPedestalId = null;
    this.simTime = 0;
    this.fever = 0;
    this.feverTimer = 0;
    this.feverIdleTimer = 0;
    this.fireCooldown = 0;
    this.inspireCooldown = 0;
    this.inspireTimer = 0;
    this.traps = (this.stage.traps ?? []).map((t) => ({
      id: t.id,
      pos: { ...t.pos },
      cost: t.cost,
      damage: t.damage,
      radius: t.radius,
      cooldown: t.cooldown,
      timer: 0,
    }));
    this.activeFireZones = [];
    this.fireSfxCooldown = 0;
    this.heroes.clear();
    this.enemies.length = 0;
    for (const p of this.activeProjectiles) {
      this.projectilePool.release(p);
    }
    this.activeProjectiles.length = 0;
    this.spawnQueue = [];
    this.waveElapsed = 0;
    this.nextWaveTimer = 0;
    this.nextEnemyId = 1;
    this.nextProjectileId = 1;
    this.nextFireZoneId = 1;
    this.showBanner('點擊發光台部署名將', 3.2);
    this.emitSnapshot();
  }

  public showBanner(text: string, duration = 3.2): void {
    this.bannerText = text;
    this.bannerTimer = duration;
    this.events.emit('banner', { text, duration });
    this.emitSnapshot();
  }

  public selectPedestal(pedestalId: string | null): void {
    this.selectedPedestalId = pedestalId;
    this.emitSnapshot();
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

  public isHeroDeployed(characterId: string): boolean {
    for (const h of this.heroes.values()) {
      if (h.characterId === characterId) return true;
    }
    return false;
  }

  public getHeroEffectiveRange(hero: HeroEntity): number {
    const ped = this.stage.pedestals.find((p) => p.id === hero.pedestalId);
    const highRangeMult = ped && (ped.elevation ?? 0) >= 1 ? 1.2 : 1;
    return Math.round(hero.def.stats.range * highRangeMult);
  }

  public getHeroEffectiveAttack(hero: HeroEntity): number {
    const inspireMult = this.inspireTimer > 0 ? 1.2 : 1;
    const ped = this.stage.pedestals.find((p) => p.id === hero.pedestalId);
    const highAtkMult = ped && (ped.elevation ?? 0) >= 1 ? 1.1 : 1;
    return Math.round(hero.def.stats.attack * (1 + (hero.level - 1) * 0.38) * inspireMult * highAtkMult);
  }

  public deployHero(pedestalId: string, characterId: string): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    if (this.heroes.has(pedestalId)) return false;
    if (this.isHeroDeployed(characterId)) return false;

    const ped = this.stage.pedestals.find((p) => p.id === pedestalId);
    const charDef = this.registry.characters.get(characterId);
    if (!ped || !charDef) return false;
    const arch = this.registry.archetypes.get(charDef.archetypeId);
    if (!arch) return false;

    if (this.gold < charDef.stats.deployCost) return false;
    this.gold -= charDef.stats.deployCost;

    const hero: HeroEntity = {
      instanceId: `${pedestalId}:${characterId}`,
      pedestalId,
      characterId,
      def: charDef,
      pos: { x: ped.pos.x, y: ped.pos.y },
      facing: ped.pos.x > this.stage.worldWidth * 0.5 ? -1 : 1,
      level: 1,
      totalSpent: charDef.stats.deployCost,
      kills: 0,
      comboCount: 0,
      attackCooldown: 0.15,
      ultimateCooldown: 0,
      upgradeFlash: 0.75,
      hitFlash: 0,
      fsm: CharacterFsm.createInitial(arch),
    };

    this.heroes.set(pedestalId, hero);
    this.selectedPedestalId = null;
    this.events.emit('heroDeployed', { hero });
    this.events.emit('sfx', { id: charDef.audio.deploySfx });
    this.showBanner(`⚔ 【${charDef.name}・${charDef.title}】登壇鎮守「${ped.name}」！`, 2.6);
    this.emitSnapshot();
    return true;
  }

  public upgradeHero(pedestalId: string): boolean {
    const hero = this.heroes.get(pedestalId);
    if (!hero || hero.level >= 3) return false;
    const cost = hero.def.stats.upgradeCosts[hero.level - 1];
    if (this.gold < cost) return false;

    this.gold -= cost;
    hero.totalSpent += cost;
    hero.level = (hero.level + 1) as 1 | 2 | 3;
    hero.upgradeFlash = 0.85;
    this.events.emit('heroUpgraded', { hero });
    this.events.emit('sfx', { id: 'upgrade' });
    this.showBanner(`✨ 【${hero.def.name}】進階至 Lv.${hero.level}（攻擊 ${this.getHeroEffectiveAttack(hero)}）！`, 2.4);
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
    this.events.emit('heroRecalled', { pedestalId, characterId: hero.characterId });
    this.events.emit('sfx', { id: 'drum', volume: 0.65 });
    this.emitSnapshot();
    return true;
  }

  public castUltimate(characterId: string): boolean {
    if (this.status !== 'playing') return false;
    let hero: HeroEntity | null = null;
    for (const h of this.heroes.values()) {
      if (h.characterId === characterId) {
        hero = h;
        break;
      }
    }
    if (!hero || hero.ultimateCooldown > 0) return false;
    const arch = this.registry.archetypes.get(hero.def.archetypeId);
    const ultSkill = this.registry.skills.get(hero.def.ultimateSkillId);
    if (!arch || !ultSkill) return false;

    const bossTarget =
      ultSkill.bossDamageMultiplier > 1
        ? this.enemies.find((e) => e.alive && e.def.isBoss) ?? null
        : null;
    const target =
      bossTarget ??
      this.pickBestTarget(hero, this.getHeroEffectiveRange(hero) * 1.45) ??
      this.pickAnyAliveEnemy();
    if (!target) {
      this.showBanner('目前戰場上沒有可鎖定的敵軍！', 1.8);
      return false;
    }

    hero.facing = target.pos.x >= hero.pos.x ? 1 : -1;
    hero.ultimateCooldown = ultSkill.cooldown;
    CharacterFsm.transition(hero.fsm, arch, 'ultimate', {
      skillId: ultSkill.id,
      targetId: target.id,
    });
    this.events.emit('ultimateCast', { hero, skill: ultSkill });
    this.events.emit('cameraShake', { intensity: 9.5, duration: 0.34 });
    this.events.emit('sfx', { id: 'ultimate_roar', volume: 1.05 });
    this.showBanner(`${ultSkill.icon} ${hero.def.name} 施放無雙技【${ultSkill.name}】！`, 2.6);
    this.emitSnapshot();
    return true;
  }

  public callNextWave(): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    if (this.waveIndex >= this.stage.waves.length - 1) return false;
    if (this.waveIndex >= 0 && this.spawnQueue.length > 0) return false;

    // Auto-deploy first free hero on center pedestal if player started immediately without deploying
    if (this.heroes.size === 0) {
      const freeHeroId = this.stage.allowedHeroIds.find((id) => {
        const c = this.registry.characters.get(id);
        return c && c.stats.deployCost === 0;
      });
      if (freeHeroId && this.stage.pedestals.length > 0) {
        const preferred = this.stage.pedestals[0];
        this.deployHero(preferred.id, freeHeroId);
      }
    }

    let earlyBonus = 0;
    if (this.waveIndex >= 0 && this.nextWaveTimer > 0) {
      earlyBonus = Math.min(45, Math.round(this.nextWaveTimer * 3));
      this.gold += earlyBonus;
    }

    this.waveIndex++;
    this.status = 'playing';
    this.waveElapsed = 0;
    this.nextWaveTimer = 0;

    const wave = this.stage.waves[this.waveIndex];
    const q: PendingSpawn[] = [];
    for (const grp of wave.groups) {
      for (let i = 0; i < grp.count; i++) {
        q.push({
          enemyId: grp.enemyId,
          spawnAt: grp.startDelay + i * grp.interval,
          lane: grp.lane,
        });
      }
    }
    q.sort((a, b) => a.spawnAt - b.spawnAt);
    this.spawnQueue = q;

    this.events.emit('waveStarted', { waveIndex: this.waveIndex, title: wave.title });
    this.events.emit('sfx', { id: 'horn' });
    const bonusTxt = earlyBonus > 0 ? ` (+${earlyBonus}金)` : '';
    this.showBanner(`第 ${wave.id} 波${bonusTxt}`, 1.8);
    this.emitSnapshot();
    return true;
  }

  public getLanePath(laneIndex = 0): Vec2[] {
    if (this.stage.paths && this.stage.paths[laneIndex]) {
      return this.stage.paths[laneIndex];
    }
    return this.stage.path;
  }

  public setHeroTargetPriority(pedestalId: string, priority: TargetPriority): void {
    const hero = this.heroes.get(pedestalId);
    if (!hero) return;
    hero.targetPriority = priority;
    this.emitSnapshot();
  }

  public castInspireTactic(): boolean {
    if (this.status !== 'playing' || this.inspireCooldown > 0) return false;
    this.inspireCooldown = 22;
    this.inspireTimer = 5.5;
    this.events.emit('sfx', { id: 'horn', volume: 1.15 });
    this.events.emit('cameraShake', { intensity: 5, duration: 0.2 });
    this.showBanner('全軍鼓舞：攻速 +55%', 2.0);
    this.emitSnapshot();
    return true;
  }

  public castFireTactic(pos: Vec2): boolean {
    if (this.status !== 'playing' || this.fireCooldown > 0) return false;
    const radius = 165;
    const duration = 9.2;
    const id = this.nextFireZoneId++;
    this.fireCooldown = 18;
    this.events.emit('tacticFire', { id, pos: { ...pos }, radius, duration });
    this.events.emit('sfx', { id: 'fire_ignite', volume: 1.15 });
    this.events.emit('sfx', { id: 'explosion', volume: 0.72 });
    this.events.emit('cameraShake', { intensity: 10, duration: 0.35 });
    this.activeFireZones.push({ id, x: pos.x, y: pos.y, radius: radius * 0.92, remaining: duration, duration });
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.pos.x - pos.x, e.pos.y - pos.y) <= radius) {
        e.slowFactor = Math.max(e.slowFactor, 0.28);
        e.slowTimer = Math.max(e.slowTimer, 2.5);
        e.burnTimer = Math.max(e.burnTimer ?? 0, 4.2);
        e.burnTickAccum = 0.25;
        this.applyDamage(null, e, 220, true);
      }
    }
    this.fireSfxCooldown = 0.55;
    this.showBanner('火計焚營！', 1.8);
    this.emitSnapshot();
    return true;
  }

  public triggerTrap(trapId: string): boolean {
    if (this.status !== 'playing') return false;
    const trap = this.traps.find((t) => t.id === trapId);
    if (!trap || trap.timer > 0 || this.gold < trap.cost) return false;
    this.gold -= trap.cost;
    trap.timer = trap.cooldown;
    this.events.emit('trapTriggered', { pos: { ...trap.pos }, radius: trap.radius });
    this.events.emit('sfx', { id: 'explosion', volume: 1.15 });
    this.events.emit('sfx', { id: 'fire_ignite', volume: 0.85 });
    this.events.emit('cameraShake', { intensity: 12, duration: 0.38 });
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.pos.x - trap.pos.x, e.pos.y - trap.pos.y) <= trap.radius) {
        const kx = e.pos.x - trap.pos.x;
        const ky = e.pos.y - trap.pos.y;
        const kd = Math.hypot(kx, ky) || 1;
        const proximity = Math.max(0, 1 - kd / Math.max(1, trap.radius));
        // Push survivors back sharply; if the keg kills them, launch them flying far with varied arc & tumble!
        const surviveForce = 210 + proximity * 90;
        e.knockVx = (kx / kd) * surviveForce;
        e.knockVy = (ky / kd) * surviveForce;
        e.burnTimer = Math.max(e.burnTimer ?? 0, 2.8);
        e.burnTickAccum = 0.35;
        this.applyDamage(null, e, trap.damage, true);
        if (!e.alive) {
          const baseAng = Math.atan2(ky, kx) + (Math.random() - 0.5) * 0.42;
          const launchForce = 470 + proximity * 160 + Math.random() * 60;
          e.knockVx = Math.cos(baseAng) * launchForce;
          e.knockVy = Math.sin(baseAng) * launchForce;
          e.blastLaunch = true;
          e.blastDuration = 1.32;
          e.blastPeak = 68 + proximity * 28 + Math.random() * 14;
          e.blastSpin = (2.1 + Math.random() * 1.3) * (e.knockVx >= 0 ? 1 : -1);
          e.deathTimer = 1.32;
        }
      }
    }
    this.emitSnapshot();
    return true;
  }

  public update(rawDt: number): void {
    const clamped = Math.min(0.05, Math.max(0, rawDt));
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - clamped);
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
      }
    }

    const dt = clamped * (this.status === 'playing' ? this.speedMultiplier : 1);
    this.simTime += dt;

    // Heroes keep breathing even in prep mode
    for (const hero of this.heroes.values()) {
      if (hero.upgradeFlash > 0) hero.upgradeFlash = Math.max(0, hero.upgradeFlash - clamped);
      if (hero.hitFlash > 0) hero.hitFlash = Math.max(0, hero.hitFlash - clamped);
      if (this.status === 'prep' || this.status === 'victory') {
        const arch = this.registry.archetypes.get(hero.def.archetypeId);
        if (arch) CharacterFsm.step(hero.fsm, arch, clamped);
      }
    }

    if (this.status !== 'playing') {
      this.uiNotifyAccum += clamped;
      if (this.uiNotifyAccum >= 0.12) {
        this.uiNotifyAccum = 0;
        this.emitSnapshot();
      }
      return;
    }

    // Tactics, Traps & Fever ticking
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.inspireCooldown > 0) this.inspireCooldown = Math.max(0, this.inspireCooldown - dt);
    if (this.inspireTimer > 0) this.inspireTimer = Math.max(0, this.inspireTimer - dt);
    for (const trap of this.traps) {
      if (trap.timer > 0) trap.timer = Math.max(0, trap.timer - dt);
    }
    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      if (this.feverTimer <= 0) this.fever = 0;
    } else if (this.fever > 0) {
      this.feverIdleTimer += dt;
      if (this.feverIdleTimer >= 2.8) {
        this.fever = Math.max(0, this.fever - dt * 14);
      }
    }

    // 1. Wave Spawner
    this.waveElapsed += dt;
    while (this.spawnQueue.length > 0 && this.spawnQueue[0].spawnAt <= this.waveElapsed) {
      const next = this.spawnQueue.shift()!;
      this.spawnEnemy(next.enemyId, next.lane ?? 0);
    }

    // 2. Enemies Movement & Death Cleanup
    this.updateEnemies(dt);

    // 3. Heroes Targeting, FSM Step, & Deterministic Hit-Frame Firing
    this.updateHeroes(dt);

    // 4. Pooled Projectiles
    this.updateProjectiles(dt);

    // 5. Wave Clear / Victory Check
    this.checkWaveProgress(dt);

    this.uiNotifyAccum += clamped;
    if (this.uiNotifyAccum >= 0.1) {
      this.uiNotifyAccum = 0;
      this.emitSnapshot();
    }
  }

  private spawnEnemy(enemyId: string, laneIndex = 0): void {
    const def = this.registry.enemies.get(enemyId);
    if (!def) return;
    const lanePath = this.getLanePath(laneIndex);
    const start = lanePath[0];
    const waveScale = 1 + Math.max(0, this.waveIndex) * 0.08;
    const maxHp = Math.round(def.hp * waveScale);
    const enemy: EnemyEntity = {
      id: this.nextEnemyId++,
      archetypeId: enemyId,
      def,
      pos: { x: start.x, y: start.y },
      facing: 1,
      laneIndex,
      waypointIndex: 1,
      distanceTraveled: 0,
      hp: maxHp,
      maxHp,
      armor: def.armor,
      slowTimer: 0,
      slowFactor: 0,
      stunTimer: 0,
      knockVx: 0,
      knockVy: 0,
      armorBreakTimer: 0,
      armorBreakAmount: 0,
      hitFlash: 0,
      walkPhase: Math.random() * Math.PI * 2,
      state: 'idle',
      deathTimer: 0,
      alive: true,
    };
    this.enemies.push(enemy);
    this.events.emit('enemySpawned', { enemy });
    if (def.isBoss) {
      this.events.emit('sfx', { id: 'drum', volume: 1.2 });
    }
  }

  private updateEnemies(dt: number): void {
    // Reset per-tick warlord aura buffs
    for (const e of this.enemies) {
      e.auraSpeedBoost = 0;
      e.auraArmorBoost = 0;
    }
    // Apply warlord aura & taoist healer pulses
    for (const e of this.enemies) {
      if (!e.alive || e.stunTimer > 0) continue;
      if (e.def.ability === 'warlord') {
        for (const ally of this.enemies) {
          if (!ally.alive || ally.id === e.id) continue;
          if (Math.hypot(ally.pos.x - e.pos.x, ally.pos.y - e.pos.y) <= 115) {
            ally.auraSpeedBoost = Math.max(ally.auraSpeedBoost ?? 0, 0.22);
            ally.auraArmorBoost = Math.max(ally.auraArmorBoost ?? 0, 0.15);
          }
        }
      } else if (e.def.ability === 'healer') {
        e.abilityTimer = (e.abilityTimer ?? 1.8) - dt;
        if (e.abilityTimer <= 0) {
          e.abilityTimer = 2.6;
          for (const ally of this.enemies) {
            if (!ally.alive || ally.hp >= ally.maxHp) continue;
            if (Math.hypot(ally.pos.x - e.pos.x, ally.pos.y - e.pos.y) <= 95) {
              const heal = Math.round(ally.maxHp * 0.18);
              ally.hp = Math.min(ally.maxHp, ally.hp + heal);
            }
          }
        }
      }
    }

    // Tick persistent Fire Tactic road zones (strictly aligned with visible roaring flames; stop igniting during final 0.55s smoke fade)
    for (let z = this.activeFireZones.length - 1; z >= 0; z--) {
      const zone = this.activeFireZones[z];
      zone.remaining -= dt;
      if (zone.remaining <= 0) {
        this.activeFireZones.splice(z, 1);
        continue;
      }
      if (zone.remaining <= 0.55) continue;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.pos.x - zone.x, e.pos.y - zone.y) <= zone.radius) {
          const wasBurning = (e.burnTimer ?? 0) > 0.05;
          e.burnTimer = Math.max(e.burnTimer ?? 0, 2.2);
          e.slowFactor = Math.max(e.slowFactor, 0.22);
          e.slowTimer = Math.max(e.slowTimer, 0.5);
          if (!wasBurning && this.fireSfxCooldown <= 0) {
            this.events.emit('sfx', { id: 'fire_burn', volume: 0.78 });
            this.fireSfxCooldown = 0.52;
          }
        }
      }
    }

    if (this.fireSfxCooldown > 0) {
      this.fireSfxCooldown = Math.max(0, this.fireSfxCooldown - dt);
    }
    let anyEnemyBurning = false;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        if (Math.abs(e.knockVx) > 0.5 || Math.abs(e.knockVy) > 0.5) {
          e.pos.x += e.knockVx * dt;
          e.pos.y += e.knockVy * dt;
          const damp = Math.pow(e.blastLaunch ? 0.20 : 0.05, dt);
          e.knockVx *= damp;
          e.knockVy *= damp;
        }
        e.deathTimer -= dt;
        if (e.deathTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) {
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer <= 0) e.slowFactor = 0;
      }
      if (e.armorBreakTimer > 0) {
        e.armorBreakTimer = Math.max(0, e.armorBreakTimer - dt);
        if (e.armorBreakTimer <= 0) e.armorBreakAmount = 0;
      }
      if (e.burnTimer && e.burnTimer > 0) {
        anyEnemyBurning = true;
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickAccum = (e.burnTickAccum ?? 0.5) - dt;
        if (e.burnTickAccum <= 0) {
          e.burnTickAccum = 0.5;
          this.applyDamage(null, e, 28, false);
          if (!e.alive) continue;
        }
      }
      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        continue;
      }

      const effSpeed = e.def.speed * (1 + (e.auraSpeedBoost ?? 0)) * (1 - e.slowFactor);
      let moveDist = effSpeed * dt;
      e.walkPhase += dt * (effSpeed / 16);
      const path = this.getLanePath(e.laneIndex ?? 0);

      while (moveDist > 0 && e.waypointIndex < path.length) {
        const target = path[e.waypointIndex];
        const dx = target.x - e.pos.x;
        const dy = target.y - e.pos.y;
        const dist = Math.hypot(dx, dy);
        if (Math.abs(dx) > 0.5) {
          e.facing = dx >= 0 ? 1 : -1;
        }
        if (dist <= moveDist) {
          e.pos.x = target.x;
          e.pos.y = target.y;
          e.distanceTraveled += dist;
          moveDist -= dist;
          e.waypointIndex++;
        } else {
          e.pos.x += (dx / dist) * moveDist;
          e.pos.y += (dy / dist) * moveDist;
          e.distanceTraveled += moveDist;
          moveDist = 0;
        }
      }

      if (e.waypointIndex >= path.length) {
        e.alive = false;
        e.deathTimer = 0;
        this.lives = Math.max(0, this.lives - e.def.leakDamage);
        this.events.emit('enemyLeaked', { enemy: e, livesLeft: this.lives });
        this.events.emit('sfx', { id: 'drum', volume: 1.1 });
        this.enemies.splice(i, 1);
        if (this.lives <= 0) {
          this.status = 'defeat';
          this.emitSnapshot();
          return;
        }
      }
    }

    if (anyEnemyBurning && this.fireSfxCooldown <= 0) {
      this.events.emit('sfx', { id: 'fire_burn', volume: 0.72 });
      this.fireSfxCooldown = 0.62;
    }
  }

  private updateHeroes(dt: number): void {
    for (const hero of this.heroes.values()) {
      const arch = this.registry.archetypes.get(hero.def.archetypeId);
      if (!arch) continue;

      if (hero.attackCooldown > 0) hero.attackCooldown = Math.max(0, hero.attackCooldown - dt);
      if (hero.ultimateCooldown > 0) hero.ultimateCooldown = Math.max(0, hero.ultimateCooldown - dt);
      if (hero.atkSpeedDebuffTimer && hero.atkSpeedDebuffTimer > 0) {
        hero.atkSpeedDebuffTimer = Math.max(0, hero.atkSpeedDebuffTimer - dt);
      }

      const stepRes = CharacterFsm.step(hero.fsm, arch, dt);
      if (stepRes.hitFrameReached && stepRes.skillId) {
        this.executeSkillOnHitFrame(hero, stepRes.skillId, stepRes.targetId);
      }

      if (hero.fsm.state === 'idle' && hero.attackCooldown <= 0) {
        const range = this.getHeroEffectiveRange(hero);
        const target = this.pickBestTarget(hero, range);
        if (target) {
          hero.facing = target.pos.x >= hero.pos.x ? 1 : -1;
          const speedBoost = 1 + (hero.level - 1) * 0.08;
          const debuffMult = hero.atkSpeedDebuffTimer && hero.atkSpeedDebuffTimer > 0 ? 0.7 : 1;
          const tacticBoost = (this.inspireTimer > 0 ? 1.55 : 1) * (this.feverTimer > 0 ? 1.45 : 1);
          const attackInterval = 1 / (hero.def.stats.attackSpeed * speedBoost * debuffMult * tacticBoost);
          hero.attackCooldown = attackInterval;
          const clipDur = Math.min(arch.clips.attack.duration, attackInterval * 0.92);
          CharacterFsm.transition(hero.fsm, arch, 'attack', {
            durationOverride: clipDur,
            skillId: hero.def.basicSkillId,
            targetId: target.id,
          });
        }
      }
    }
  }

  private executeSkillOnHitFrame(hero: HeroEntity, skillId: string, preferredTargetId: number | null): void {
    const skill = this.registry.skills.get(skillId);
    if (!skill) return;

    const isUltimate = skillId === hero.def.ultimateSkillId;
    let empowered = isUltimate;
    if (!isUltimate) {
      hero.comboCount++;
      empowered = hero.comboCount % 3 === 0;
    }

    const heroRange = this.getHeroEffectiveRange(hero);
    const range = isUltimate ? heroRange * 1.55 : heroRange;
    let target =
      (preferredTargetId !== null ? this.enemies.find((e) => e.alive && e.id === preferredTargetId) : null) ??
      this.pickBestTarget(hero, range) ??
      (isUltimate ? this.pickAnyAliveEnemy() : null);

    if (!target) return;

    hero.facing = target.pos.x >= hero.pos.x ? 1 : -1;
    const baseAtk = this.getHeroEffectiveAttack(hero);
    const isCrit = empowered || Math.random() < hero.def.stats.critChance;
    const comboMult = !isUltimate && empowered ? 1.75 : 1.0;
    const rawDamage = Math.round(
      baseAtk * skill.damageMultiplier * comboMult * (isCrit ? hero.def.stats.critMultiplier : 1)
    );

    const muzzlePos: Vec2 = {
      x: hero.pos.x + hero.facing * 24,
      y: hero.pos.y - 38,
    };

    this.events.emit('heroHitFrame', { hero, skill, targetPos: { ...target.pos }, empowered });
    if (isUltimate) {
      this.events.emit('cameraShake', { intensity: 11, duration: 0.36 });
      this.events.emit('sfx', { id: skill.sfx, volume: 1.2 });
    } else if (empowered) {
      this.events.emit('cameraShake', { intensity: 4.8, duration: 0.16 });
      const heavySfx =
        skill.delivery === 'projectile'
          ? 'heavy_arrow'
          : skill.delivery === 'chain_lightning'
            ? 'heavy_thunder'
            : 'heavy_slash';
      this.events.emit('sfx', { id: heavySfx, volume: 1.05 });
    } else {
      this.events.emit('sfx', { id: skill.sfx });
    }

    if (skill.delivery === 'projectile') {
      const p = this.projectilePool.acquire();
      p.id = this.nextProjectileId++;
      p.active = true;
      p.sourceHeroId = hero.pedestalId;
      p.skillId = skill.id;
      p.pos.x = muzzlePos.x;
      p.pos.y = muzzlePos.y;
      p.prevPos.x = muzzlePos.x;
      p.prevPos.y = muzzlePos.y;
      p.targetEnemyId = target.id;
      p.targetPos.x = target.pos.x;
      p.targetPos.y = target.pos.y - 20;
      p.speed = (skill.projectileSpeed ?? 680) * (empowered ? 1.2 : 1);
      p.damage = rawDamage;
      p.isCrit = isCrit;
      p.empowered = empowered;
      p.aoeRadius = empowered ? Math.max(55, skill.aoeRadius) : skill.aoeRadius;
      p.pierceLeft = skill.pierceCount;
      p.slowFactor = skill.slowFactor;
      p.slowDuration = skill.slowDuration;
      p.armorBreak = empowered ? Math.max(0.3, skill.armorBreak) : skill.armorBreak;
      p.vfxColor = empowered ? '#fb923c' : skill.vfx.primaryColor;
      p.vfxSecondaryColor = '#fef08a';
      p.vfxType = skill.vfx.type;
      this.activeProjectiles.push(p);
      return;
    }

    if (skill.delivery === 'melee_arc') {
      const maxHit = empowered ? skill.maxTargets + 3 : skill.maxTargets;
      const effectiveRadius = isUltimate ? range + skill.aoeRadius : heroRange;
      const victims = this.enemies
        .filter((e) => e.alive && Math.hypot(e.pos.x - hero.pos.x, e.pos.y - hero.pos.y) <= effectiveRadius)
        .sort((a, b) => b.distanceTraveled - a.distanceTraveled)
        .slice(0, maxHit);
      for (const v of victims) {
        this.applyDamage(hero, v, rawDamage, isCrit, skill);
      }
      this.events.emit('skillVfx', {
        skill,
        from: muzzlePos,
        to: { x: target.pos.x, y: target.pos.y - 20 },
        facing: hero.facing,
        empowered,
      });
      return;
    }

    if (skill.delivery === 'chain_lightning') {
      const hitSet = new Set<number>();
      const points: Vec2[] = [muzzlePos];
      let current: EnemyEntity | null = target;
      let dmg = rawDamage;
      const hops = empowered ? skill.maxTargets + 2 : skill.maxTargets;

      for (let hop = 0; hop < hops && current; hop++) {
        hitSet.add(current.id);
        points.push({ x: current.pos.x, y: current.pos.y - 22 });
        this.applyDamage(hero, current, Math.round(dmg), isCrit && hop === 0, skill);
        dmg *= 0.88;
        let nextBest: EnemyEntity | null = null;
        let bestDist = Math.max(150, skill.aoeRadius || 180);
        for (const cand of this.enemies) {
          if (!cand.alive || hitSet.has(cand.id)) continue;
          if (!isUltimate && Math.hypot(cand.pos.x - hero.pos.x, cand.pos.y - hero.pos.y) > heroRange) continue;
          const d = Math.hypot(cand.pos.x - current.pos.x, cand.pos.y - current.pos.y);
          if (d < bestDist) {
            bestDist = d;
            nextBest = cand;
          }
        }
        current = nextBest;
      }

      this.events.emit('skillVfx', {
        skill,
        from: muzzlePos,
        to: { x: target.pos.x, y: target.pos.y - 22 },
        chainPoints: points,
        facing: hero.facing,
        empowered,
      });
      return;
    }

    // Single-target snipe ultimate (e.g. Huang Zhong 《百步穿揚》)
    if (skill.maxTargets === 1 && skill.aoeRadius === 0) {
      this.applyDamage(hero, target, rawDamage, true, skill);
      this.events.emit('skillVfx', {
        skill,
        from: muzzlePos,
        to: { x: target.pos.x, y: target.pos.y - 22 },
        facing: hero.facing,
        empowered: true,
      });
      return;
    }

    // aoe_strike / arrow_rain
    const center = { x: target.pos.x, y: target.pos.y };
    const radius = Math.max(95, skill.aoeRadius);
    const victims = this.enemies
      .filter(
        (e) =>
          e.alive &&
          Math.hypot(e.pos.x - center.x, e.pos.y - center.y) <= radius &&
          (isUltimate || Math.hypot(e.pos.x - hero.pos.x, e.pos.y - hero.pos.y) <= heroRange)
      )
      .slice(0, skill.maxTargets);
    for (const v of victims) {
      this.applyDamage(hero, v, rawDamage, isCrit, skill);
    }
    this.events.emit('skillVfx', {
      skill,
      from: muzzlePos,
      to: center,
      facing: hero.facing,
      empowered: true,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
      const p = this.activeProjectiles[i];
      const target = this.enemies.find((e) => e.alive && e.id === p.targetEnemyId);
      if (target) {
        p.targetPos.x = target.pos.x;
        p.targetPos.y = target.pos.y - 22;
      }

      p.prevPos.x = p.pos.x;
      p.prevPos.y = p.pos.y;
      const dx = p.targetPos.x - p.pos.x;
      const dy = p.targetPos.y - p.pos.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;

      if (dist <= step + 8) {
        const hero = this.heroes.get(p.sourceHeroId) ?? null;
        const skill = this.registry.skills.get(p.skillId);
        if (p.aoeRadius > 0) {
          const isUltProj = Boolean(hero && skill && skill.id === hero.def.ultimateSkillId);
          const heroRange = hero ? this.getHeroEffectiveRange(hero) : Infinity;
          for (const e of this.enemies) {
            if (!e.alive) continue;
            if (Math.hypot(e.pos.x - p.targetPos.x, e.pos.y - 22 - p.targetPos.y) <= p.aoeRadius) {
              if (!isUltProj && hero && Math.hypot(e.pos.x - hero.pos.x, e.pos.y - hero.pos.y) > heroRange) {
                continue;
              }
              this.applyDamage(hero, e, p.damage, p.isCrit, skill);
            }
          }
        } else if (target && target.alive) {
          this.applyDamage(hero, target, p.damage, p.isCrit, skill);
        }
        if (skill) {
          this.events.emit('skillVfx', {
            skill,
            from: { ...p.prevPos },
            to: { ...p.targetPos },
            facing: dx >= 0 ? 1 : -1,
            empowered: p.empowered,
          });
        }
        this.activeProjectiles.splice(i, 1);
        this.projectilePool.release(p);
      } else {
        p.pos.x += (dx / dist) * step;
        p.pos.y += (dy / dist) * step;
      }
    }
  }

  private applyDamage(
    hero: HeroEntity | null,
    enemy: EnemyEntity,
    rawDamage: number,
    isCrit: boolean,
    skill?: SkillDef
  ): void {
    if (!enemy.alive) return;

    if (skill && skill.armorBreak > 0) {
      enemy.armorBreakAmount = Math.max(enemy.armorBreakAmount, skill.armorBreak);
      enemy.armorBreakTimer = Math.max(enemy.armorBreakTimer, 4.0);
    }
    if (skill && skill.slowFactor > 0) {
      enemy.slowFactor = Math.max(enemy.slowFactor, skill.slowFactor);
      enemy.slowTimer = Math.max(enemy.slowTimer, skill.slowDuration || 2.0);
    }

    const armorPen = hero?.def.stats.armorPen ?? 0;
    const effArmor = Math.max(0, Math.min(0.85, enemy.armor + (enemy.auraArmorBoost ?? 0) - enemy.armorBreakAmount - armorPen));
    const bossMult = enemy.def.isBoss && skill?.bossDamageMultiplier ? skill.bossDamageMultiplier : 1;
    const finalDmg = Math.max(1, Math.round(rawDamage * bossMult * (1 - effArmor)));

    enemy.hp -= finalDmg;
    enemy.hitFlash = 0.16;
    this.events.emit('damageDealt', {
      enemyId: enemy.id,
      pos: { x: enemy.pos.x, y: enemy.pos.y - 40 },
      amount: finalDmg,
      isCrit,
      color: isCrit ? '#fef08a' : '#ffffff',
    });

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.alive = false;
      enemy.stunTimer = 0;
      enemy.state = 'death';
      enemy.deathTimer = 0.95;
      if (skill && skill.knockbackForce > 0 && hero) {
        const kx = enemy.pos.x - hero.pos.x;
        const ky = enemy.pos.y - hero.pos.y;
        const kd = Math.hypot(kx, ky) || 1;
        enemy.knockVx = (kx / kd) * skill.knockbackForce;
        enemy.knockVy = (ky / kd) * skill.knockbackForce;
      }
      if (enemy.def.ability === 'bomber') {
        this.events.emit('sfx', { id: 'explosion', volume: 0.7 });
        for (const h of this.heroes.values()) {
          if (Math.hypot(h.pos.x - enemy.pos.x, h.pos.y - enemy.pos.y) <= 125) {
            h.atkSpeedDebuffTimer = Math.max(h.atkSpeedDebuffTimer ?? 0, 3.0);
          }
        }
      } else if (enemy.def.ability === 'splitter') {
        const miniDef = this.registry.enemies.get('yt_infantry');
        if (miniDef) {
          const waveScale = 1 + Math.max(0, this.waveIndex) * 0.08;
          const maxHp = Math.round(miniDef.hp * waveScale * 0.85);
          for (const off of [-10, 10]) {
            const minion: EnemyEntity = {
              id: this.nextEnemyId++,
              archetypeId: 'yt_infantry',
              def: miniDef,
              pos: { x: enemy.pos.x + off, y: enemy.pos.y + off * 0.4 },
              facing: enemy.facing,
              laneIndex: enemy.laneIndex,
              waypointIndex: enemy.waypointIndex,
              distanceTraveled: enemy.distanceTraveled,
              hp: maxHp,
              maxHp,
              armor: miniDef.armor,
              slowTimer: 0,
              slowFactor: 0,
              stunTimer: 0,
              knockVx: 0,
              knockVy: 0,
              armorBreakTimer: 0,
              armorBreakAmount: 0,
              hitFlash: 0.14,
              walkPhase: Math.random() * Math.PI * 2,
              state: 'idle',
              deathTimer: 0,
              alive: true,
            };
            this.enemies.push(minion);
            this.events.emit('enemySpawned', { enemy: minion });
          }
        }
      }
      if (this.feverTimer <= 0) {
        this.fever = Math.min(100, this.fever + 10);
        this.feverIdleTimer = 0;
        if (this.fever >= 100) {
          this.feverTimer = 6.0;
          this.events.emit('sfx', { id: 'victory', volume: 0.7 });
          this.showBanner('無雙狂熱！攻速+45% 金幣×2', 2.4);
        }
      }
      const reward = this.feverTimer > 0 ? enemy.def.reward * 2 : enemy.def.reward;
      this.gold += reward;
      this.kills++;
      if (hero) hero.kills++;
      this.events.emit('enemyDied', { enemy, reward });
      const deathSfx =
        enemy.def.isBoss ||
        enemy.archetypeId === 'yt_taoist' ||
        enemy.archetypeId === 'yt_bomber' ||
        enemy.archetypeId === 'yt_bannerman'
          ? 'enemy_die_monster'
          : enemy.archetypeId === 'yt_shield' ||
              enemy.archetypeId === 'yt_elite' ||
              enemy.archetypeId === 'yt_ironclad' ||
              enemy.archetypeId === 'yt_ram' ||
              enemy.archetypeId === 'yt_warlord'
            ? 'enemy_die_armor'
            : 'enemy_die_human';
      this.events.emit('sfx', { id: deathSfx, volume: enemy.def.isBoss ? 1.0 : 0.72 });
      this.events.emit('sfx', { id: 'coin', volume: 0.3 });
    } else if (skill && skill.stunDuration > 0) {
      enemy.stunTimer = Math.max(enemy.stunTimer, skill.stunDuration);
    }
  }

  private checkWaveProgress(dt: number): void {
    if (this.waveIndex < 0) return;
    if (this.spawnQueue.length > 0) return;

    const anyAlive = this.enemies.some((e) => e.alive);
    if (anyAlive) return;

    const isLastWave = this.waveIndex >= this.stage.waves.length - 1;
    if (isLastWave) {
      this.status = 'victory';
      this.events.emit('sfx', { id: 'victory' });
      this.showBanner('🏆 全殲 8 波黃巾大軍！蜀漢・烽火古道大捷！', 6);
      this.emitSnapshot();
      return;
    }

    if (this.nextWaveTimer <= 0) {
      const wave = this.stage.waves[this.waveIndex];
      this.gold += wave.clearBonus;
      this.nextWaveTimer = 10;
      this.showBanner(`第 ${wave.id} 波擊退 (+${wave.clearBonus}金)`, 2.0);
      this.emitSnapshot();
    } else {
      this.nextWaveTimer = Math.max(0, this.nextWaveTimer - dt);
      if (this.nextWaveTimer <= 0) {
        this.callNextWave();
      }
    }
  }

  private pickBestTarget(hero: HeroEntity, range: number): EnemyEntity | null {
    const priority = hero.targetPriority ?? 'first';
    let best: EnemyEntity | null = null;
    let bestScore = -1;
    let bestDist = -1;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.pos.x - hero.pos.x, e.pos.y - hero.pos.y) > range) continue;

      let score = e.distanceTraveled;
      if (priority === 'strong') {
        score = e.hp;
      } else if (priority === 'support') {
        const isSpecial =
          e.def.isBoss ||
          e.def.ability === 'healer' ||
          e.def.ability === 'bomber' ||
          e.def.ability === 'splitter' ||
          e.def.ability === 'warlord';
        score = (isSpecial ? 10_000_000 : 0) + e.distanceTraveled;
      }

      if (score > bestScore || (score === bestScore && e.distanceTraveled > bestDist)) {
        bestScore = score;
        bestDist = e.distanceTraveled;
        best = e;
      }
    }
    return best;
  }

  private pickAnyAliveEnemy(): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (!best || e.distanceTraveled > best.distanceTraveled) {
        best = e;
      }
    }
    return best;
  }

  public getSnapshot(): SimulationSnapshot {
    let activeBoss: SimulationSnapshot['activeBoss'] = null;
    for (const e of this.enemies) {
      if (e.alive && e.def.isBoss) {
        activeBoss = { name: e.def.name, hp: Math.ceil(e.hp), maxHp: e.maxHp };
        break;
      }
    }

    const stars = this.lives >= this.stage.maxLives ? 3 : this.lives >= 6 ? 2 : this.lives > 0 ? 1 : 0;
    const canCallWaveEarly =
      this.waveIndex >= 0 &&
      this.waveIndex < this.stage.waves.length - 1 &&
      this.spawnQueue.length === 0 &&
      this.nextWaveTimer > 0;

    return {
      status: this.status,
      stageId: this.stage.id,
      stageName: this.stage.name,
      gold: this.gold,
      lives: this.lives,
      maxLives: this.stage.maxLives,
      waveIndex: this.waveIndex,
      totalWaves: this.stage.waves.length,
      kills: this.kills,
      speedMultiplier: this.speedMultiplier,
      canCallWaveEarly,
      earlyCallBonus: canCallWaveEarly ? Math.min(45, Math.round(this.nextWaveTimer * 3)) : 0,
      nextWaveCountdown: Math.ceil(this.nextWaveTimer),
      selectedPedestalId: this.selectedPedestalId,
      bannerText: this.bannerText,
      stars,
      activeBoss,
      fever: Math.round(this.fever),
      feverActive: this.feverTimer > 0,
      feverTimer: this.feverTimer,
      fireCooldown: this.fireCooldown,
      inspireCooldown: this.inspireCooldown,
      inspireActive: this.inspireTimer > 0,
      inspireTimer: this.inspireTimer,
      traps: this.traps.map((t) => ({ ...t, pos: { ...t.pos } })),
      heroes: Array.from(this.heroes.values()).map((h) => {
        const ult = this.registry.skills.get(h.def.ultimateSkillId);
        return {
          pedestalId: h.pedestalId,
          characterId: h.characterId,
          name: h.def.name,
          title: h.def.title,
          level: h.level,
          kills: h.kills,
          accentColor: h.def.visual.accentColor,
          ultimateCooldown: h.ultimateCooldown,
          ultimateIcon: ult?.icon ?? '⚡',
          ultimateName: ult?.name ?? '無雙',
          targetPriority: h.targetPriority ?? 'first',
        };
      }),
    };
  }

  private emitSnapshot(): void {
    this.events.emit('snapshot', this.getSnapshot());
  }
}
