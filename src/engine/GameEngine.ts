import { OUTPOST_DEFS, SIEGE_LIST } from '../data/outposts';
import { DECREE_LIST, DECREES, DIFFICULTIES, FORMATIONS, getActiveHeroBonds, TACTICS, UNITS } from '../data/units';
import type {
  ActiveZone,
  BattleLoadoutModifiers,
  BattleStats,
  BattleStatus,
  BuildPadState,
  CapturePointState,
  CoreTroopKind,
  DamageType,
  DecreeId,
  DifficultyConfig,
  EnemyTacticKind,
  EnemyTacticTelegraph,
  FloatingText,
  GameSnapshot,
  HeroBondDefinition,
  HeroControlSnapshot,
  HeroDuelState,
  HeroKind,
  HeroStance,
  OutpostKind,
  ProjectileEntity,
  RollingLogEntity,
  StageDefinition,
  SupplyWagonEntity,
  TacticId,
  TeamSide,
  TerrainBarrier,
  TerrainZone,
  TowerEntity,
  UnitEntity,
  UnitKind,
  Vec2,
  VisualEffect,
} from '../types';
import { SoundEngine } from './audio';

export const WORLD_LENGTH = 1000;
export const WORLD_WIDTH = 600;

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.u - a.u, b.v - a.v);
}

function isPlayableHero(kind: UnitKind): kind is HeroKind {
  return (
    kind === 'guanyu' ||
    kind === 'zhangfei' ||
    kind === 'zhaoyun' ||
    kind === 'caocao' ||
    kind === 'xiahou' ||
    kind === 'sunce' ||
    kind === 'zhouyu' ||
    kind === 'lvbu'
  );
}

function isCoreTroop(kind: UnitKind): kind is CoreTroopKind {
  return kind === 'shield' || kind === 'spear' || kind === 'cavalry' || kind === 'archer';
}

export class GameEngine {
  public readonly stage: StageDefinition;
  public readonly sound: SoundEngine;
  public readonly loadout: BattleLoadoutModifiers;
  public readonly activeHeroes: HeroKind[];
  public readonly activeTactics: TacticId[];
  public readonly activeBonds: HeroBondDefinition[];
  public readonly diffConfig: DifficultyConfig;

  public status: BattleStatus = 'briefing';
  public defeatReason: 'timeout' | 'camp_fallen' | null = null;

  public supply = 0;
  public readonly maxSupply = 600;
  public enemySupply = 95;
  public timeRemaining = 300;
  public speedMultiplier: 1 | 1.5 = 1;

  public armedDeployKind: UnitKind | null = null;
  public armedTactic: TacticId | null = null;
  public armedHeroAction: 'dash' | 'ult' | null = null;
  public selectedSquadId: number | null = null;
  public selectedBuildPadId: string | null = null;
  public focusedHeroKind: HeroKind | null = null;

  public units: UnitEntity[] = [];
  public towers: TowerEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public zones: ActiveZone[] = [];
  public floatingTexts: FloatingText[] = [];
  public effects: VisualEffect[] = [];
  public capturePoints: CapturePointState[] = [];
  public buildPads: BuildPadState[] = [];
  public terrainZones: TerrainZone[] = [];
  public supplyWagons: SupplyWagonEntity[] = [];
  public rollingLogs: RollingLogEntity[] = [];
  public enemyTelegraphs: EnemyTacticTelegraph[] = [];

  // v4.0 Hero Duel, Fortress Outer Gate, & Enemy Beacon Threat
  public activeDuel: HeroDuelState | null = null;
  public outerGateDestroyed = false;
  public beaconTimer = 75;

  // Tactical Depth Systems
  public morale = 50; // 0..100 (>=80 High Morale!)
  public eastWindActive = false;
  public eastWindTimer = 10;
  public pendingDecrees: DecreeId[] | null = null;
  public activeDecrees: DecreeId[] = [];
  public activeEventBanner: string | null = null;
  public rollingLogWarningTimer = 0;

  // Smart Enemy Commander AI v2.1 / v4.0
  public enemyAiStance = '偵察布陣';
  public enemyDesperationTriggered = false;
  public enemyCampShieldTimer = 0;

  public unitCooldowns: Record<string, number> = {};
  public heroUltCooldowns: Record<string, number> = {};
  public tacticCooldowns: Record<TacticId, number> = { rally: 0, fire: 0, chain: 0, thunder: 0, frost: 0 };

  public screenShake = 0;
  public elapsedTime = 0;

  public stats: BattleStats = {
    deployedCount: 0,
    lostCount: 0,
    enemyKilled: 0,
    enemyHeroesDefeated: 0,
    towersDestroyed: 0,
    combosTriggered: 0,
    duelsWon: 0,
    stars: 0,
  };

  private nextId = 1;
  private nextSquadId = 1;
  private onSnapshot?: (snap: GameSnapshot) => void;
  private uiNotifyTimer = 0;
  private enemyDecisionTimer = 2.6;
  private enemyHeroCooldown = 34;
  private enemyHeroIndex = 0;
  private enemyTacticCooldown = 15;
  private enemyWaveCooldown = 22;
  private randomEventTimer = 26;
  private rollingLogTimer = 18;
  private eventBannerTimer = 0;
  private fieldMedicTimer = 3.0;
  private branchHealTimer = 2.5;
  private enemyMedicTimer = 2.4;
  private burnTickTimer = 0.6;
  private nextDecreeTime = 36;
  private decreesOfferedCount = 0;
  private pendingAmbushTimer = 0;
  private pendingAmbushV = 120;

  constructor(
    stage: StageDefinition,
    sound: SoundEngine,
    onSnapshot?: (snap: GameSnapshot) => void,
    loadout?: BattleLoadoutModifiers
  ) {
    this.stage = stage;
    this.sound = sound;
    this.onSnapshot = onSnapshot;
    const defaultHeroes: [HeroKind, HeroKind] =
      stage.availableHeroes.length >= 2
        ? [stage.availableHeroes[0], stage.availableHeroes[1]]
        : ['guanyu', 'zhangfei'];
    this.loadout = loadout ?? {
      faction: stage.faction,
      difficulty: 'normal',
      formation: 'yulin',
      equippedHeroes: defaultHeroes,
      equippedTactics: ['fire', 'chain'],
      troopLevels: { shield: 1, spear: 1, cavalry: 1, archer: 1 },
      troopElites: { shield: false, spear: false, cavalry: false, archer: false },
      troopBranches: {},
      heroStars: { [defaultHeroes[0]]: 1, [defaultHeroes[1]]: 1 },
    };
    this.diffConfig = DIFFICULTIES[this.loadout.difficulty ?? 'normal'];
    this.activeHeroes = [...this.loadout.equippedHeroes];
    this.activeTactics = [...this.loadout.equippedTactics];
    this.activeBonds = getActiveHeroBonds(this.loadout.equippedHeroes);
    this.reset(true);
  }

  public hasBond(id: string): boolean {
    return this.activeBonds.some((b) => b.id === id);
  }

  /** Backward-compatible getter pointing to primary capture point */
  public get capturePoint(): CapturePointState {
    return this.capturePoints[0];
  }

  public hasDecree(id: DecreeId): boolean {
    return this.activeDecrees.includes(id);
  }

  public hasTacticPassive(id: TacticId): boolean {
    return this.activeTactics.includes(id);
  }

  public reset(stayInBriefing = false): void {
    const diff = this.diffConfig;
    this.status = stayInBriefing ? 'briefing' : 'playing';
    this.defeatReason = null;
    this.supply = this.stage.startingSupply + (this.hasBond('wei_dominion') ? 65 : 0);
    this.enemySupply = Math.round(100 * diff.enemySupplyMult);
    this.timeRemaining = this.stage.timeLimitSeconds;
    this.speedMultiplier = 1;
    this.armedDeployKind = null;
    this.armedTactic = null;
    this.armedHeroAction = null;
    this.selectedSquadId = null;
    this.selectedBuildPadId = null;
    this.focusedHeroKind = null;
    this.activeDuel = null;
    this.outerGateDestroyed = false;
    this.beaconTimer = this.loadout.difficulty === 'shura' ? 60 : 75;
    this.elapsedTime = 0;
    this.screenShake = 0;
    this.enemyDecisionTimer = 2.4 * diff.enemyCooldownMult;
    this.enemyHeroCooldown = Math.round(34 * diff.enemyCooldownMult);
    this.enemyHeroIndex = 0;
    this.enemyTacticCooldown = Math.round(15 * diff.enemyCooldownMult);
    this.enemyWaveCooldown = Math.round(21 * diff.enemyCooldownMult);
    this.enemyAiStance = '偵察布陣';
    this.enemyDesperationTriggered = false;
    this.enemyCampShieldTimer = 0;

    this.morale = 55 + (this.hasBond('five_tigers') ? 15 : 0);
    this.eastWindActive = this.stage.gimmick === 'chibi_east_wind';
    this.eastWindTimer = this.eastWindActive ? 14 : 12;
    this.pendingDecrees = null;
    this.activeDecrees = [];
    this.activeEventBanner = null;
    this.eventBannerTimer = 0;
    this.randomEventTimer = 24;
    this.rollingLogTimer = 18;
    this.rollingLogWarningTimer = 0;
    this.fieldMedicTimer = 3.0;
    this.branchHealTimer = 2.5;
    this.enemyMedicTimer = 2.4;
    this.burnTickTimer = 0.6;
    this.nextDecreeTime = 34;
    this.decreesOfferedCount = 0;
    this.pendingAmbushTimer = 0;

    this.units = [];
    this.projectiles = [];
    this.zones = [];
    this.floatingTexts = [];
    this.effects = [];
    this.supplyWagons = [];
    this.rollingLogs = [];
    this.enemyTelegraphs = [];

    this.terrainZones = (this.stage.terrainZones ?? []).map((z) => ({
      ...z,
      pos: { ...z.pos },
      burningTimer: 0,
    }));

    const cpList = this.stage.capturePoints?.length ? this.stage.capturePoints : [this.stage.capturePoint];
    this.capturePoints = cpList.map((cfg) => ({
      id: cfg.id,
      name: cfg.name,
      pos: { ...cfg.pos },
      radius: cfg.radius,
      supplyBonusPerSecond: cfg.supplyBonusPerSecond,
      expandedDeployMaxU: cfg.expandedDeployMaxU,
      progress: 0,
      owner: 'neutral',
      contested: false,
      lockTimer: 0,
      lockDuration: cfg.lockDurationSeconds,
    }));

    this.towers = this.stage.towers.map((t) => {
      const isEnemy = t.team === 'enemy';
      const scaledHp = isEnemy ? Math.round(t.maxHp * diff.enemyHpMult) : t.maxHp;
      const scaledDmg = isEnemy ? Math.round(t.damage * diff.enemyDmgMult) : t.damage;
      return {
        id: t.id,
        kind: t.kind,
        team: t.team,
        label: t.label,
        pos: { ...t.pos },
        hp: scaledHp,
        maxHp: scaledHp,
        damage: scaledDmg,
        attackRange: t.attackRange,
        attackInterval: t.attackInterval,
        attackTimer: 0.4,
        splashRadius: t.splashRadius ?? 0,
        rewardSupply: t.rewardSupply,
        isWood: Boolean(t.isWood),
        alive: true,
        hitFlash: 0,
        stunTimer: 0,
        burnTimer: 0,
        fireAnim: 0,
      };
    });

    this.buildPads = (this.stage.buildPads ?? []).map((cfg) => ({
      id: cfg.id,
      label: cfg.label,
      pos: { ...cfg.pos },
      forward: cfg.forward,
      unlocked: !cfg.forward,
      towerId: null,
      outpostKind: null,
      level: 0,
    }));

    this.unitCooldowns = {};
    for (const k of [...this.stage.availableUnits, ...SIEGE_LIST, ...this.activeHeroes]) {
      this.unitCooldowns[k] = 0;
    }
    this.heroUltCooldowns = {};
    for (const h of this.activeHeroes) {
      this.heroUltCooldowns[h] = 0;
    }
    this.tacticCooldowns = { rally: 0, fire: 0, chain: 0, thunder: 0, frost: 0 };

    this.stats = {
      deployedCount: 0,
      lostCount: 0,
      enemyKilled: 0,
      enemyHeroesDefeated: 0,
      towersDestroyed: 0,
      combosTriggered: 0,
      duelsWon: 0,
      stars: 0,
    };

    this.emitSnapshot();
  }

  public isBarrierSolid(b: TerrainBarrier): boolean {
    if (b.opensWithGate && this.outerGateDestroyed) return false;
    return true;
  }

  public getDeployMaxU(): number {
    const owned = this.capturePoints.filter((cp) => cp.owner === 'player');
    let maxU = this.stage.baseDeployMaxU;
    if (owned.length > 0) {
      if (this.capturePoints.length >= 2 && owned.length === this.capturePoints.length) {
        maxU = 620;
      } else {
        maxU = Math.max(...owned.map((cp) => cp.expandedDeployMaxU));
      }
    }
    if (this.stage.terrainArchetype === 'fortress_gate' && !this.outerGateDestroyed) {
      maxU = Math.min(maxU, 545);
    }
    return maxU;
  }

  public getPlayerSupplyRate(): number {
    let rate = this.stage.supplyPerSecond * this.diffConfig.playerSupplyMult;
    if (this.hasTacticPassive('thunder')) rate += 1.4; // Zhuge Liang 木牛流馬 passive!
    if (this.hasDecree('supply_surge')) rate += 2.5;
    for (const cp of this.capturePoints) {
      if (cp.owner === 'player') rate += cp.supplyBonusPerSecond;
    }
    return Number(rate.toFixed(1));
  }

  public startBattle(): void {
    if (this.status === 'briefing' || this.status === 'paused') {
      this.status = 'playing';
      this.sound.playDrum(85, 0.3, 0.25);
      this.emitSnapshot();
    }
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

  public toggleSpeed(): void {
    this.speedMultiplier = this.speedMultiplier === 1 ? 1.5 : 1;
    this.emitSnapshot();
  }

  public isHeroAlive(heroKind: HeroKind): boolean {
    return this.units.some((u) => !u.isEnemy && u.kind === heroKind && u.hp > 0);
  }

  /** Offer a Roguelike 3-Choice Tactical Decree mid-battle! */
  public offerDecreeChoices(reasonText?: string): void {
    if (this.status !== 'playing' || this.decreesOfferedCount >= 3) return;
    const pool = DECREE_LIST.filter((id) => !this.activeDecrees.includes(id));
    if (pool.length < 3) return;

    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    this.pendingDecrees = shuffled.slice(0, 3);
    this.decreesOfferedCount++;
    this.status = 'decree';
    this.sound.playDecree();
    if (reasonText) {
      this.showEventBanner(reasonText, 4.0);
    }
    this.emitSnapshot();
  }

  public chooseDecree(id: DecreeId): boolean {
    if (this.status !== 'decree' || !this.pendingDecrees || !this.pendingDecrees.includes(id)) return false;
    this.activeDecrees.push(id);
    this.pendingDecrees = null;
    this.status = 'playing';
    const def = DECREES[id];
    this.sound.playHorn();
    this.addFloatingText({ u: 500, v: 210 }, `📜 軍令生效：【${def.name}】！`, def.color, 1.38);
    this.showEventBanner(`📜 軍令【${def.name}】已生效：${def.description}`, 4.5);

    // Immediate effects
    if (id === 'supply_surge') {
      this.supply = Math.min(this.maxSupply, this.supply + 115);
    } else if (id === 'tactic_mastery') {
      for (const k of this.activeTactics) this.tacticCooldowns[k] = 0;
    } else if (id === 'battle_morale') {
      this.adjustMorale(100);
      for (const u of this.units) {
        if (!u.isEnemy && u.hp > 0) u.hasteTimer = Math.max(u.hasteTimer, 10);
      }
    } else if (id === 'elite_airdrop') {
      const dropU = Math.min(this.getDeployMaxU() - 10, 440);
      this.spawnFreePlayerSquad('shield', { u: dropU, v: 270 });
      this.spawnFreePlayerSquad('archer', { u: dropU - 45, v: 330 });
    } else if (id === 'hero_frenzy') {
      for (const u of this.units) {
        if (!u.isEnemy && u.isHero && u.hp > 0) u.damage = Math.round(u.damage * 1.22);
      }
    }

    this.emitSnapshot();
    return true;
  }

  private adjustMorale(delta: number): void {
    const prevHigh = this.morale >= 80;
    this.morale = Math.max(0, Math.min(100, Math.round(this.morale + delta)));
    if (!prevHigh && this.morale >= 80) {
      this.addFloatingText({ u: 340, v: 160 }, '🔥 全軍士氣高昂！（攻速＋移速提升）', '#fde047', 1.3);
    }
  }

  private showEventBanner(text: string, seconds = 4.5): void {
    this.activeEventBanner = text;
    this.eventBannerTimer = seconds;
  }

  public onUnitCardClicked(kind: UnitKind): boolean {
    if (this.status !== 'playing') return false;

    this.selectedBuildPadId = null;

    if (isPlayableHero(kind)) {
      const hero = this.units.find((u) => !u.isEnemy && u.kind === kind && u.hp > 0);
      if (hero) {
        this.focusedHeroKind = kind;
        this.selectedSquadId = hero.squadId;
        this.armedDeployKind = null;
        this.armedTactic = null;
        if (this.isHeroUltReady(hero)) {
          if (this.isHeroUltAimable(hero.kind)) {
            this.armedHeroAction = this.armedHeroAction === 'ult' ? null : 'ult';
            this.emitSnapshot();
            return true;
          }
          return this.triggerHeroUltimate(hero);
        }
        this.emitSnapshot();
        return true;
      }
    }

    const def = UNITS[kind];
    if (!def || def.isEnemy) return false;
    if ((this.unitCooldowns[kind] ?? 0) > 0 || this.supply < def.cost) return false;

    this.armedTactic = null;
    this.armedHeroAction = null;
    this.armedDeployKind = this.armedDeployKind === kind ? null : kind;
    this.emitSnapshot();
    return true;
  }

  public deployArmedUnitAt(rawPos: Vec2): boolean {
    if (this.status !== 'playing' || !this.armedDeployKind) return false;
    const kind = this.armedDeployKind;
    const ok = this.spawnPlayerSquadAt(kind, rawPos);
    if (ok) {
      this.armedDeployKind = null;
      this.emitSnapshot();
    }
    return ok;
  }

  public quickDeployUnit(kind: UnitKind): boolean {
    if (this.status !== 'playing') return false;
    if (isPlayableHero(kind)) {
      const hero = this.units.find((u) => !u.isEnemy && u.kind === kind && u.hp > 0);
      if (hero) {
        this.focusedHeroKind = kind;
        this.selectedSquadId = hero.squadId;
        return this.triggerHeroUltimate(hero);
      }
    }
    const spawnU = Math.min(this.getDeployMaxU() - 35, 235);
    const spawnV = 220 + Math.random() * 160;
    const ok = this.spawnPlayerSquadAt(kind, { u: spawnU, v: spawnV });
    if (ok) {
      this.armedDeployKind = null;
      this.emitSnapshot();
    }
    return ok;
  }

  // === FORWARD BASE BUILDING (DIRECTION B) ===
  public findBuildPadAt(pos: Vec2): BuildPadState | null {
    let best: BuildPadState | null = null;
    let bestD = 44;
    for (const pad of this.buildPads) {
      const d = dist(pad.pos, pos);
      if (d <= bestD) {
        bestD = d;
        best = pad;
      }
    }
    return best;
  }

  public selectBuildPad(padId: string | null): void {
    if (this.status !== 'playing') return;
    if (padId) {
      const pad = this.buildPads.find((p) => p.id === padId);
      if (!pad) return;
      if (!pad.unlocked) {
        this.addFloatingText(pad.pos, '🔒 佔領糧倉或派兵推進即可解鎖！', '#fde047', 1.12);
        return;
      }
      this.armedDeployKind = null;
      this.armedTactic = null;
      this.armedHeroAction = null;
      this.selectedBuildPadId = this.selectedBuildPadId === padId ? null : padId;
    } else {
      this.selectedBuildPadId = null;
    }
    this.emitSnapshot();
  }

  public buildOutpostOnPad(padId: string, kind: OutpostKind): boolean {
    if (this.status !== 'playing') return false;
    const pad = this.buildPads.find((p) => p.id === padId);
    if (!pad || !pad.unlocked || pad.towerId) return false;
    const def = OUTPOST_DEFS[kind];
    if (this.supply < def.cost) return false;

    this.supply -= def.cost;
    const towerId = `outpost_${pad.id}_${this.nextId++}`;
    const tower: TowerEntity = {
      id: towerId,
      kind,
      team: 'player',
      label: def.name,
      pos: { ...pad.pos },
      hp: def.maxHp,
      maxHp: def.maxHp,
      damage: Math.round(
        (kind === 'arrow_tower' ? 24 : kind === 'catapult' ? 56 : 0) * (this.hasBond('wei_dominion') ? 1.25 : 1)
      ),
      attackRange: kind === 'arrow_tower' ? 225 : kind === 'catapult' ? 355 : 0,
      attackInterval: kind === 'arrow_tower' ? 0.78 : kind === 'catapult' ? 3.2 : 99,
      attackTimer: 0.4,
      splashRadius: kind === 'catapult' ? 58 : 0,
      rewardSupply: 0,
      isWood: true,
      alive: true,
      hitFlash: 0,
      stunTimer: 0,
      burnTimer: 0,
      fireAnim: 0,
      level: 1,
      padId: pad.id,
      spawnTimer: kind === 'outpost_barracks' ? 5.0 : undefined,
      healTimer: kind === 'outpost_medic' ? 1.0 : undefined,
    };
    this.towers.push(tower);
    pad.towerId = towerId;
    pad.outpostKind = kind;
    pad.level = 1;
    this.selectedBuildPadId = null;

    this.sound.playDrum(118, 0.24, 0.22);
    this.effects.push({
      id: this.nextId++,
      kind: 'build_burst',
      pos: { ...pad.pos },
      radius: 68,
      color: def.color,
      age: 0,
      duration: 0.6,
    });
    this.addFloatingText({ u: pad.pos.u, v: pad.pos.v - 28 }, `🔨 建成【${def.name}】！`, '#fef08a', 1.28);
    this.adjustMorale(6);
    this.emitSnapshot();
    return true;
  }

  public upgradeOutpostOnPad(padId: string): boolean {
    if (this.status !== 'playing') return false;
    const pad = this.buildPads.find((p) => p.id === padId);
    if (!pad || !pad.towerId || !pad.outpostKind || pad.level >= 2) return false;
    const tower = this.towers.find((t) => t.id === pad.towerId && t.alive);
    if (!tower) return false;
    const def = OUTPOST_DEFS[pad.outpostKind];
    if (this.supply < def.upgradeCost) return false;

    this.supply -= def.upgradeCost;
    pad.level = 2;
    tower.level = 2;
    const hpGain = def.upgradeHp - tower.maxHp;
    tower.maxHp = def.upgradeHp;
    tower.hp = Math.min(tower.maxHp, tower.hp + hpGain + 160);
    if (pad.outpostKind === 'arrow_tower') {
      tower.damage = 28;
      tower.attackInterval = 0.68;
      tower.attackRange = 250;
      tower.label = '火矢雙連弩';
    } else if (pad.outpostKind === 'catapult') {
      tower.damage = 84;
      tower.splashRadius = 74;
      tower.attackRange = 390;
      tower.label = '霹靂投石台';
    } else if (pad.outpostKind === 'outpost_barracks') {
      tower.label = '精銳前線營';
    } else if (pad.outpostKind === 'outpost_medic') {
      tower.label = '華佗醫營';
    }
    this.selectedBuildPadId = null;

    this.sound.playHorn();
    this.effects.push({
      id: this.nextId++,
      kind: 'build_burst',
      pos: { ...pad.pos },
      radius: 82,
      color: '#fde047',
      age: 0,
      duration: 0.65,
    });
    this.addFloatingText({ u: pad.pos.u, v: pad.pos.v - 32 }, `⬆ 升級【${tower.label} Lv.2】！`, '#fde047', 1.32);
    this.emitSnapshot();
    return true;
  }

  public demolishOutpostOnPad(padId: string): boolean {
    if (this.status !== 'playing') return false;
    const pad = this.buildPads.find((p) => p.id === padId);
    if (!pad || !pad.towerId || !pad.outpostKind) return false;
    const def = OUTPOST_DEFS[pad.outpostKind];
    const refund = Math.round((def.cost + (pad.level === 2 ? def.upgradeCost : 0)) * 0.5);
    this.towers = this.towers.filter((t) => t.id !== pad.towerId);
    pad.towerId = null;
    pad.outpostKind = null;
    pad.level = 0;
    this.supply = Math.min(this.maxSupply, this.supply + refund);
    this.selectedBuildPadId = null;
    this.addFloatingText(pad.pos, `拆除返還 +${refund}軍糧`, '#fde047', 1.05);
    this.emitSnapshot();
    return true;
  }

  // === ACTIVE HERO CONTROL (DASH, STANCES, RAGE, AIMABLE ULTS) ===
  public getFocusedHero(): UnitEntity | null {
    if (this.focusedHeroKind) {
      const h = this.units.find((u) => !u.isEnemy && u.isHero && u.kind === this.focusedHeroKind && u.hp > 0);
      if (h) return h;
    }
    const anyHero = this.units.find((u) => !u.isEnemy && u.isHero && u.hp > 0) ?? null;
    this.focusedHeroKind = anyHero && isPlayableHero(anyHero.kind) ? anyHero.kind : null;
    return anyHero;
  }

  public focusHero(kind: HeroKind): boolean {
    const hero = this.units.find((u) => !u.isEnemy && u.kind === kind && u.hp > 0);
    if (!hero) return false;
    this.focusedHeroKind = kind;
    this.selectedSquadId = hero.squadId;
    this.selectedBuildPadId = null;
    this.armedDeployKind = null;
    this.armedTactic = null;
    this.emitSnapshot();
    return true;
  }

  public isHeroUltReady(hero: UnitEntity): boolean {
    return (this.heroUltCooldowns[hero.kind] ?? 0) <= 0 || (hero.heroRage ?? 0) >= 100;
  }

  public isHeroUltAimable(kind: UnitKind): boolean {
    return (
      kind === 'guanyu' ||
      kind === 'zhaoyun' ||
      kind === 'zhouyu' ||
      kind === 'lvbu' ||
      kind === 'sunce' ||
      kind === 'xiahou'
    );
  }

  public armHeroAction(action: 'dash' | 'ult' | null): void {
    if (this.status !== 'playing') return;
    const hero = this.getFocusedHero();
    if (!hero) return;
    if (action === 'dash' && (hero.dashCooldown ?? 0) > 0) return;
    if (action === 'ult') {
      if (!this.isHeroUltReady(hero)) return;
      if (!this.isHeroUltAimable(hero.kind)) {
        this.armedHeroAction = null;
        this.triggerHeroUltimate(hero);
        return;
      }
    }
    this.armedDeployKind = null;
    this.armedTactic = null;
    this.selectedBuildPadId = null;
    this.selectedSquadId = hero.squadId;
    this.armedHeroAction = this.armedHeroAction === action ? null : action;
    this.emitSnapshot();
  }

  public setFocusedHeroStance(stance: HeroStance): void {
    const hero = this.getFocusedHero();
    if (!hero) return;
    hero.heroStance = stance;
    if (stance === 'hold') {
      hero.orderPos = { ...hero.pos };
      hero.orderTargetUnitId = null;
      hero.orderTargetTowerId = null;
    } else {
      hero.orderPos = null;
    }
    const labels: Record<HeroStance, string> = {
      assault: '⚔ 突陣斬將',
      escort: '🛡 護衛衝車/據點',
      hold: '✋ 原地駐守',
    };
    this.addFloatingText({ u: hero.pos.u, v: hero.pos.v - 30 }, `${UNITS[hero.kind].name}：${labels[stance]}`, '#fde047', 1.12);
    this.emitSnapshot();
  }

  public executeHeroActionAt(targetPos: Vec2): boolean {
    if (this.status !== 'playing' || !this.armedHeroAction) return false;
    const hero = this.getFocusedHero();
    if (!hero) {
      this.armedHeroAction = null;
      this.emitSnapshot();
      return false;
    }

    const action = this.armedHeroAction;
    this.armedHeroAction = null;

    if (action === 'dash') {
      return this.performHeroDash(hero, targetPos);
    }
    return this.triggerHeroUltimate(hero, targetPos);
  }

  public performHeroDash(hero: UnitEntity, targetPos: Vec2): boolean {
    if ((hero.dashCooldown ?? 0) > 0) return false;
    const startPos = { ...hero.pos };
    const wasInDanger = this.enemyTelegraphs.some(
      (tg) => tg.kind !== 'enemy_war_drum' && dist(startPos, tg.pos) <= tg.radius + 14
    );

    const du = targetPos.u - startPos.u;
    const dv = targetPos.v - startPos.v;
    const rawDist = Math.hypot(du, dv);
    const dashLen = Math.min(172, Math.max(75, rawDist));
    const ang = rawDist > 1 ? Math.atan2(dv, du) : hero.facingAngle;
    const dest = this.clampOutOfObstacles(
      {
        u: startPos.u + Math.cos(ang) * dashLen,
        v: startPos.v + Math.sin(ang) * dashLen,
      },
      UNITS[hero.kind].radius + 4
    );

    // Leave 4 glowing afterimages along the dash path
    hero.dashTrail = [0.15, 0.4, 0.65, 0.85].map((t, idx) => ({
      u: startPos.u + (dest.u - startPos.u) * t,
      v: startPos.v + (dest.v - startPos.v) * t,
      alpha: 0.35 + idx * 0.14,
    }));

    hero.pos = dest;
    hero.facingAngle = ang;
    hero.dashCooldown = 6.0;
    hero.invulnTimer = 0.55;
    hero.slowTimer = 0;
    hero.orderPos = hero.heroStance === 'hold' ? { ...dest } : null;
    this.sound.playClash();
    this.screenShake = Math.max(this.screenShake, 5);
    this.effects.push({
      id: this.nextId++,
      kind: 'dash_slash',
      pos: { u: (startPos.u + dest.u) * 0.5, v: (startPos.v + dest.v) * 0.5 },
      radius: dashLen * 0.52,
      color: UNITS[hero.kind].accentColor,
      age: 0,
      duration: 0.38,
      angle: ang,
    });

    // Slash & knockback enemies caught along the dash line!
    let hitCount = 0;
    const inDuel = this.isHeroInDuel(hero);
    const dashDmg = Math.round((hero.damage * 1.35 + 22) * (inDuel ? 1.35 : 1));
    for (const e of this.units) {
      if (!e.isEnemy || e.hp <= 0) continue;
      // Distance from point e.pos to segment startPos -> dest
      const segU = dest.u - startPos.u;
      const segV = dest.v - startPos.v;
      const segLenSq = Math.max(1, segU * segU + segV * segV);
      const proj = Math.max(0, Math.min(1, ((e.pos.u - startPos.u) * segU + (e.pos.v - startPos.v) * segV) / segLenSq));
      const closest = { u: startPos.u + segU * proj, v: startPos.v + segV * proj };
      if (dist(e.pos, closest) <= 46) {
        hitCount++;
        e.stunTimer = Math.max(e.stunTimer, e.isHero ? 0.45 : 0.9);
        this.damageUnit(e, dashDmg, 'skill');
      }
    }

    const nowSafe = !this.enemyTelegraphs.some(
      (tg) => tg.kind !== 'enemy_war_drum' && dist(dest, tg.pos) <= tg.radius + 6
    );
    if (wasInDanger && nowSafe) {
      hero.heroRage = Math.min(100, (hero.heroRage ?? 0) + 28);
      this.adjustMorale(10);
      this.addFloatingText({ u: dest.u, v: dest.v - 34 }, '⚡ 極限閃避！怒氣+28・士氣+10', '#fde047', 1.35);
    } else if (hitCount > 0) {
      hero.heroRage = Math.min(100, (hero.heroRage ?? 0) + hitCount * 7);
      this.addFloatingText({ u: dest.u, v: dest.v - 28 }, inDuel ? `⚔ 破招突進斬 ×${hitCount}！` : `💨 突進斬擊 ×${hitCount}！`, '#7dd3fc', 1.2);
    } else {
      this.addFloatingText({ u: dest.u, v: dest.v - 24 }, '💨 瞬步閃避！', '#bae6fd', 1.05);
    }

    this.emitSnapshot();
    return true;
  }

  public isHeroInDuel(hero: UnitEntity): boolean {
    if (this.activeDuel && this.activeDuel.playerHeroId === hero.id) return true;
    return this.units.some((e) => e.isEnemy && e.isHero && e.hp > 0 && dist(hero.pos, e.pos) <= 85);
  }

  public findDuelOpponent(hero: UnitEntity): UnitEntity | null {
    if (this.activeDuel) return null;
    let best: UnitEntity | null = null;
    let bestD = 170;
    for (const e of this.units) {
      if (!e.isEnemy || !e.isHero || e.hp <= 0) continue;
      const d = dist(hero.pos, e.pos);
      if (d <= bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  /** Initiate dramatic 1v1 三國一騎討 duel between focused Hero and nearby Enemy Boss! */
  public startHeroDuel(): boolean {
    if (this.status !== 'playing' || this.activeDuel) return false;
    const hero = this.getFocusedHero();
    if (!hero) return false;
    const enemy = this.findDuelOpponent(hero);
    if (!enemy) return false;

    const center = this.clampOutOfObstacles(
      { u: (hero.pos.u + enemy.pos.u) * 0.5, v: (hero.pos.v + enemy.pos.v) * 0.5 },
      28
    );
    hero.pos = this.clampOutOfObstacles({ u: center.u - 24, v: center.v }, 16);
    enemy.pos = this.clampOutOfObstacles({ u: center.u + 24, v: center.v }, 16);
    hero.orderPos = null;
    enemy.orderPos = null;
    hero.stunTimer = 0;
    enemy.stunTimer = 0;
    hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.1));

    this.activeDuel = {
      playerHeroId: hero.id,
      enemyHeroId: enemy.id,
      center,
      radius: 76,
      remaining: 6.5,
      duration: 6.5,
      momentum: 50,
      clashWindowTimer: 0,
      nextClashTimer: 1.15,
      clashCount: 0,
    };

    // Push non-dueling troops gently outside the Golden Duel Ring!
    for (const u of this.units) {
      if (u.id === hero.id || u.id === enemy.id || u.hp <= 0) continue;
      const d = dist(u.pos, center);
      if (d < 84) {
        const ang = d < 1 ? (u.isEnemy ? 0 : Math.PI) : Math.atan2(u.pos.v - center.v, u.pos.u - center.u);
        u.pos = this.clampOutOfObstacles({ u: center.u + Math.cos(ang) * 92, v: center.v + Math.sin(ang) * 92 }, 14);
      }
    }

    this.sound.playHorn();
    this.screenShake = Math.max(this.screenShake, 8);
    this.showEventBanner(`⚔ 一騎討開啟！【${UNITS[hero.kind].name}】vs【${UNITS[enemy.kind].name}】！看準金光按【破招斬擊】！`, 4.2);
    this.effects.push({
      id: this.nextId++,
      kind: 'duel_clash',
      pos: { ...center },
      radius: 95,
      color: '#facc15',
      age: 0,
      duration: 0.7,
    });
    this.emitSnapshot();
    return true;
  }

  /** Player QTE strike/parry during active Hero Duel! */
  public triggerDuelClash(): boolean {
    const duel = this.activeDuel;
    if (!duel || this.status !== 'playing') return false;
    const hero = this.units.find((u) => u.id === duel.playerHeroId && u.hp > 0);
    const enemy = this.units.find((u) => u.id === duel.enemyHeroId && u.hp > 0);
    if (!hero || !enemy) return false;

    if (duel.clashWindowTimer > 0) {
      duel.clashWindowTimer = 0;
      duel.nextClashTimer = 1.65;
      duel.clashCount++;
      duel.momentum = Math.min(100, duel.momentum + 26);
      hero.heroRage = Math.min(100, (hero.heroRage ?? 0) + 22);
      hero.attackAnim = 1;
      const dmg = Math.round(160 + hero.damage * 1.45);
      this.damageUnit(enemy, dmg, 'skill', true);
      this.sound.playClash();
      this.screenShake = Math.max(this.screenShake, 9);
      this.effects.push({
        id: this.nextId++,
        kind: 'duel_clash',
        pos: { ...duel.center },
        radius: 88,
        color: '#fde047',
        age: 0,
        duration: 0.55,
      });
      this.addFloatingText({ u: enemy.pos.u, v: enemy.pos.v - 34 }, `⚡ 破招重斬！-${dmg}`, '#fde047', 1.38);
      if (enemy.hp <= 0) {
        this.finishHeroDuel(true);
      }
      this.emitSnapshot();
      return true;
    }

    // Mistimed strike slightly reduces momentum
    duel.momentum = Math.max(15, duel.momentum - 6);
    this.addFloatingText({ u: hero.pos.u, v: hero.pos.v - 24 }, '時機未至！', '#cbd5e1', 0.95);
    return false;
  }

  private updateActiveDuel(dt: number): void {
    const duel = this.activeDuel;
    if (!duel) return;
    const hero = this.units.find((u) => u.id === duel.playerHeroId && u.hp > 0);
    const enemy = this.units.find((u) => u.id === duel.enemyHeroId && u.hp > 0);

    if (!hero || !enemy) {
      this.finishHeroDuel(Boolean(hero && !enemy));
      return;
    }

    duel.remaining -= dt;
    if (duel.clashWindowTimer > 0) {
      duel.clashWindowTimer = Math.max(0, duel.clashWindowTimer - dt);
      if (duel.clashWindowTimer === 0) {
        // Missed parry window — enemy boss lands a heavy strike!
        duel.momentum = Math.max(0, duel.momentum - 16);
        const bossHit = Math.round(enemy.damage * 1.25);
        this.damageUnit(hero, bossHit, 'melee', true);
        this.addFloatingText({ u: hero.pos.u, v: hero.pos.v - 26 }, `敵將反擊 -${bossHit}`, '#f87171', 1.15);
      }
    } else {
      duel.nextClashTimer -= dt;
      if (duel.nextClashTimer <= 0) {
        duel.clashWindowTimer = 1.25;
        duel.nextClashTimer = 1.85;
        this.sound.playClash();
        this.addFloatingText({ u: duel.center.u, v: duel.center.v - 38 }, '⚡ 金光破招！(空白鍵／點擊)', '#fef08a', 1.25);
      }
    }

    // Keep outsiders outside the duel circle
    for (const u of this.units) {
      if (u.id === hero.id || u.id === enemy.id || u.hp <= 0) continue;
      const d = dist(u.pos, duel.center);
      if (d < duel.radius + 6) {
        const ang = d < 1 ? (u.isEnemy ? 0 : Math.PI) : Math.atan2(u.pos.v - duel.center.v, u.pos.u - duel.center.u);
        u.pos.u = duel.center.u + Math.cos(ang) * (duel.radius + 10);
        u.pos.v = duel.center.v + Math.sin(ang) * (duel.radius + 10);
      }
    }

    if (duel.remaining <= 0) {
      this.finishHeroDuel(duel.momentum >= 52);
    }
  }

  private finishHeroDuel(playerWon: boolean): void {
    const duel = this.activeDuel;
    this.activeDuel = null;
    if (!duel) return;
    const hero = this.units.find((u) => u.id === duel.playerHeroId && u.hp > 0);
    const enemy = this.units.find((u) => u.id === duel.enemyHeroId && u.hp > 0);

    if (playerWon) {
      this.stats.duelsWon++;
      this.supply = Math.min(this.maxSupply, this.supply + 120);
      this.adjustMorale(25);
      if (enemy && enemy.hp > 0) {
        this.damageUnit(enemy, Math.round(enemy.maxHp * 0.28), 'skill', true);
        enemy.stunTimer = Math.max(enemy.stunTimer, 2.5);
      }
      if (hero) {
        hero.hasteTimer = Math.max(hero.hasteTimer, 5.5);
        hero.heroRage = Math.min(100, (hero.heroRage ?? 0) + 35);
      }
      for (const e of this.units) {
        if (e.isEnemy && e.hp > 0 && dist(e.pos, duel.center) <= 220) {
          e.stunTimer = Math.max(e.stunTimer, 2.2);
          e.slowTimer = Math.max(e.slowTimer, 4.0);
        }
      }
      this.sound.playVictory();
      this.screenShake = Math.max(this.screenShake, 12);
      this.effects.push({
        id: this.nextId++,
        kind: 'roar',
        pos: { ...duel.center },
        radius: 220,
        color: '#facc15',
        age: 0,
        duration: 0.7,
      });
      this.showEventBanner('👑 一騎討大勝！敵軍震懾潰散，+120 軍糧・士氣 +25！', 4.5);
    } else {
      this.adjustMorale(-12);
      this.showEventBanner('⚠ 一騎討受挫！敵將士氣大振，請調兵支援！', 3.4);
    }
    this.emitSnapshot();
  }

  private clampOutOfObstacles(pos: Vec2, pad = 16): Vec2 {
    let u = Math.max(120, Math.min(WORLD_LENGTH - 55, pos.u));
    let v = Math.max(42, Math.min(WORLD_WIDTH - 42, pos.v));
    for (const obs of this.stage.obstacles) {
      const du = u - obs.pos.u;
      const dv = v - obs.pos.v;
      const d = Math.hypot(du, dv);
      const minD = obs.radius + pad;
      if (d < minD) {
        const angle = d < 0.01 ? 0 : Math.atan2(dv, du);
        u = obs.pos.u + Math.cos(angle) * minD;
        v = obs.pos.v + Math.sin(angle) * minD;
      }
    }
    // Enforce solid physical TerrainBarriers (cliffs, rivers, city walls!)
    for (const b of this.stage.barriers ?? []) {
      if (!this.isBarrierSolid(b)) continue;
      const uMin = b.uMin - pad * 0.6;
      const uMax = b.uMax + pad * 0.6;
      const vMin = b.vMin - pad * 0.6;
      const vMax = b.vMax + pad * 0.6;
      if (u > uMin && u < uMax && v > vMin && v < vMax) {
        const dLeft = u - uMin;
        const dRight = uMax - u;
        const dTop = v - vMin;
        const dBot = vMax - v;
        const m = Math.min(dLeft, dRight, dTop, dBot);
        if (m === dLeft) u = uMin;
        else if (m === dRight) u = uMax;
        else if (m === dTop) v = vMin;
        else v = vMax;
      }
    }
    u = Math.max(110, Math.min(WORLD_LENGTH - 52, u));
    v = Math.max(38, Math.min(WORLD_WIDTH - 38, v));
    return { u, v };
  }

  private computePlayerUnitStats(kind: UnitKind) {
    const def = UNITS[kind];
    const form = FORMATIONS[this.loadout.formation];
    const branch = isCoreTroop(kind) ? this.loadout.troopBranches?.[kind] : undefined;

    let maxHp = def.maxHp * (1 + form.hpBonus + (this.hasTacticPassive('rally') ? 0.08 : 0));
    let damage = def.damage * (1 + form.chargeBonus);
    let attackRange = def.attackRange;
    let attackInterval = def.attackInterval;
    let moveSpeed = def.moveSpeed * (1 + form.speedBonus);
    let arrowMult = def.arrowDamageMultiplier ?? 1;
    let bldgMult = (def.buildingDamageMultiplier ?? 1) * (this.hasTacticPassive('fire') ? 1.12 : 1);
    let chargeMult = def.chargeBonusMultiplier ?? 1;

    // Hero Bonds affecting all squads
    if (this.hasBond('five_tigers') || this.hasBond('five_tigers_zf')) {
      attackInterval *= 0.87;
    }
    if (this.hasBond('peerless_lvbu') && (kind === 'cavalry' || def.isSiege)) {
      damage *= 1.2;
    }

    if (isCoreTroop(kind)) {
      const lv = Math.max(1, this.loadout.troopLevels[kind] ?? 1);
      const lvScale = 1 + (lv - 1) * 0.11;
      maxHp *= lvScale;
      damage *= lvScale;

      if (kind === 'shield') {
        if (branch === 'a') {
          // 🛡 陷陣重盾: Tank + melee reflect
          maxHp *= 1.28;
          arrowMult = 0.26;
        } else if (branch === 'b') {
          // 💚 白毦衛隊: Healing aura guardian
          maxHp *= 1.14;
          arrowMult = 0.34;
        } else if (this.loadout.troopElites.shield) {
          maxHp *= 1.25;
          arrowMult = 0.28;
        }
      } else if (kind === 'spear') {
        if (branch === 'b') {
          // ⚔ 大戟破陣士: Cleave + anti-fortification
          bldgMult *= 1.42;
        } else if (branch === 'a' || this.loadout.troopElites.spear) {
          bldgMult *= 1.2;
        }
        if (this.hasDecree('spear_siege')) bldgMult *= 1.4;
      } else if (kind === 'cavalry') {
        if (branch === 'a') {
          // 🐎 西涼鐵騎: Heavy stun charge
          chargeMult = 2.75;
          moveSpeed *= 1.14;
        } else if (branch === 'b') {
          // 🏹 白馬義從: Fast horse archer skirmisher!
          attackRange = 128;
          attackInterval *= 0.92;
          moveSpeed *= 1.1;
          chargeMult = 1;
        } else if (this.loadout.troopElites.cavalry) {
          chargeMult = 2.65;
          moveSpeed *= 1.15;
        }
      } else if (kind === 'archer') {
        attackRange *= 1 + form.archerRangeBonus;
        if (branch === 'a') {
          // 🎯 諸葛連弩: Rapid armor-piercing fire
          attackRange += 20;
          attackInterval *= 0.74;
        } else if (branch === 'b') {
          // 🔥 赤壁火箭手: Fire arrows + anti-building
          attackRange += 12;
          bldgMult *= 1.32;
        } else if (this.loadout.troopElites.archer) {
          attackRange += 22;
          attackInterval *= 0.81;
        }
      }
    } else if (isPlayableHero(kind)) {
      const stars = Math.max(1, this.loadout.heroStars[kind] ?? 1);
      const starMult = 1 + (stars - 1) * 0.14;
      maxHp *= starMult;
      damage *= starMult * (this.hasDecree('hero_frenzy') ? 1.22 : 1);
      if (this.hasBond('taoyuan') && (kind === 'guanyu' || kind === 'zhangfei')) {
        maxHp *= 1.18;
      }
    }

    return {
      maxHp: Math.round(maxHp),
      damage: Math.round(damage),
      attackRange: Math.round(attackRange),
      attackInterval,
      moveSpeed,
      arrowDamageMultiplier: arrowMult,
      buildingDamageMultiplier: bldgMult,
      chargeBonusMultiplier: chargeMult,
      branch,
    };
  }

  private spawnFreePlayerSquad(kind: UnitKind, rawPos: Vec2, countOverride?: number): void {
    const def = UNITS[kind];
    const clampedPos = this.clampOutOfObstacles(rawPos);
    const squadId = this.nextSquadId++;
    const offsets = def.formationOffsets.length > 0 ? def.formationOffsets : [{ u: 0, v: 0 }];
    const computed = this.computePlayerUnitStats(kind);
    const count = countOverride ?? def.squadSize;

    for (let i = 0; i < count; i++) {
      const off = offsets[i % offsets.length];
      const spawnPos = this.clampOutOfObstacles(
        { u: clampedPos.u + off.u, v: clampedPos.v + off.v },
        def.radius + 4
      );
      const initialRage = def.isHero ? (kind === 'lvbu' && this.hasBond('peerless_lvbu') ? 55 : 30) : undefined;
      this.units.push({
        id: this.nextId++,
        squadId,
        kind,
        team: 'player',
        isEnemy: false,
        isHero: Boolean(def.isHero),
        isSiege: Boolean(def.isSiege),
        branch: computed.branch,
        pos: spawnPos,
        formationOffset: { ...off },
        orderPos: null,
        orderTargetUnitId: null,
        orderTargetTowerId: null,
        hp: computed.maxHp,
        maxHp: computed.maxHp,
        shieldHp: 0,
        damage: computed.damage,
        attackRange: computed.attackRange,
        attackInterval: computed.attackInterval,
        moveSpeed: computed.moveSpeed,
        arrowDamageMultiplier: computed.arrowDamageMultiplier,
        buildingDamageMultiplier: computed.buildingDamageMultiplier,
        chargeBonusMultiplier: computed.chargeBonusMultiplier,
        attackTimer: 0.1 + i * 0.05,
        skillTimer: 0,
        chargeReady: Boolean(computed.chargeBonusMultiplier > 1),
        chargeCooldown: 0,
        hitFlash: 0,
        attackAnim: 0,
        hasteTimer: 0,
        slowTimer: 0,
        burnTimer: 0,
        stunTimer: 0,
        chainedTimer: 0,
        invulnTimer: 0,
        tauntTargetId: null,
        tauntTimer: 0,
        heroStance: def.isHero ? 'assault' : undefined,
        heroRage: initialRage,
        dashCooldown: def.isHero ? 0 : undefined,
        dashTrail: def.isHero ? [] : undefined,
        facingAngle: 0,
      });
      this.stats.deployedCount++;
    }
    this.effects.push({
      id: this.nextId++,
      kind: 'ring',
      pos: { ...clampedPos },
      radius: def.isHero || def.isSiege ? 58 : 42,
      color: def.accentColor,
      age: 0,
      duration: 0.45,
    });
  }

  private spawnPlayerSquadAt(kind: UnitKind, rawPos: Vec2): boolean {
    const def = UNITS[kind];
    if (!def || def.isEnemy) return false;
    if ((this.unitCooldowns[kind] ?? 0) > 0 || this.supply < def.cost) return false;

    const maxU = this.getDeployMaxU();
    const clampedPos = this.clampOutOfObstacles({
      u: Math.max(135, Math.min(maxU, rawPos.u)),
      v: Math.max(48, Math.min(WORLD_WIDTH - 48, rawPos.v)),
    });

    this.supply -= def.cost;
    this.unitCooldowns[kind] = def.cooldown;
    this.spawnFreePlayerSquad(kind, clampedPos);
    this.sound.playDeploy(def.isHero || def.isSiege);

    if (def.isHero && isPlayableHero(kind)) {
      this.heroUltCooldowns[kind] = 2.0;
      const hero = this.units[this.units.length - 1];
      if (hero) {
        this.selectedSquadId = hero.squadId;
        this.focusedHeroKind = kind;
      }
      this.addFloatingText(clampedPos, `👑 ${def.name}親臨陣前！`, def.accentColor, 1.32);
    } else if (def.isSiege) {
      this.showEventBanner(`🚜 我軍派出【${def.name}】！請派兵與武將護送推進！`, 3.6);
      this.addFloatingText(clampedPos, `🚜 ${def.name}出動！`, '#fde047', 1.25);
    }

    return true;
  }

  public armTactic(tacticId: TacticId | null): void {
    if (this.status !== 'playing') return;
    if (tacticId && this.tacticCooldowns[tacticId] > 0) return;
    this.armedDeployKind = null;
    this.armedHeroAction = null;
    this.selectedBuildPadId = null;
    this.armedTactic = this.armedTactic === tacticId ? null : tacticId;
    this.emitSnapshot();
  }

  public castArmedTacticAt(pos: Vec2): boolean {
    if (this.status !== 'playing' || !this.armedTactic) return false;
    const tacticId = this.armedTactic;
    if (this.tacticCooldowns[tacticId] > 0) {
      this.armedTactic = null;
      this.emitSnapshot();
      return false;
    }

    const def = TACTICS[tacticId];
    const radiusMult = this.hasDecree('tactic_mastery') ? 1.2 : 1;
    const radius = Math.round(def.radius * radiusMult);
    const cdMult = (this.hasTacticPassive('chain') ? 0.9 : 1) * (this.hasDecree('tactic_mastery') ? 0.7 : 1);

    const clamped: Vec2 = {
      u: Math.max(70, Math.min(WORLD_LENGTH - 50, pos.u)),
      v: Math.max(40, Math.min(WORLD_WIDTH - 40, pos.v)),
    };

    this.tacticCooldowns[tacticId] = Math.round(def.cooldown * cdMult * 10) / 10;
    this.armedTactic = null;
    this.sound.playTactic(tacticId);

    if (tacticId === 'chain') {
      // Pang Tong: Iron Chains link enemies in radius!
      let count = 0;
      for (const e of this.units) {
        if (!e.isEnemy || e.hp <= 0) continue;
        if (dist(e.pos, clamped) <= radius) {
          e.chainedTimer = Math.max(e.chainedTimer, def.duration);
          e.slowTimer = Math.max(e.slowTimer, def.duration);
          count++;
        }
      }
      this.effects.push({ id: this.nextId++, kind: 'chain_link', pos: clamped, radius, color: '#facc15', age: 0, duration: 0.75 });
      this.addFloatingText(clamped, count > 0 ? `⛓ 鐵索連環鎖住 ${count} 敵！` : '⛓ 鐵索連環！', '#fde047', 1.3);
    } else if (tacticId === 'frost') {
      // Guo Jia: Frost Rain slows enemies & freezes towers/catapults!
      this.zones.push({
        id: this.nextId++,
        tacticId: 'frost',
        pos: clamped,
        radius,
        remaining: def.duration,
        duration: def.duration,
        tickTimer: 0,
      });
      for (const t of this.towers) {
        if (!t.alive || t.team !== 'enemy') continue;
        if (dist(t.pos, clamped) <= radius + 28) {
          t.stunTimer = Math.max(t.stunTimer, 4.2);
          this.damageTower(t, 55, 'skill');
        }
      }
      // Counterplay: Frost Rain interrupts enemy War Drum channeling!
      const prevTeleLen = this.enemyTelegraphs.length;
      this.enemyTelegraphs = this.enemyTelegraphs.filter(
        (tg) => !(tg.kind === 'enemy_war_drum' && dist(tg.pos, clamped) <= radius + tg.radius * 0.6)
      );
      if (this.enemyTelegraphs.length < prevTeleLen) {
        this.adjustMorale(10);
        this.addFloatingText({ u: clamped.u, v: clamped.v - 34 }, '❄ 冰雨打斷敵軍戰鼓！士氣 +10', '#7dd3fc', 1.35);
      }
      this.effects.push({ id: this.nextId++, kind: 'frost', pos: clamped, radius, color: '#7dd3fc', age: 0, duration: 0.7 });
      this.addFloatingText(clamped, '❄ 十勝冰雨・凍結敵塔！', '#bae6fd', 1.3);
    } else if (tacticId === 'thunder') {
      // Zhuge Liang: Eight Trigrams Thunderbolt Zone
      this.zones.push({
        id: this.nextId++,
        tacticId: 'thunder',
        pos: clamped,
        radius,
        remaining: def.duration,
        duration: def.duration,
        tickTimer: 0,
      });
      this.effects.push({ id: this.nextId++, kind: 'lightning', pos: clamped, radius, color: '#38bdf8', age: 0, duration: 0.5 });
      this.addFloatingText(clamped, '⚡ 八陣落雷！', '#7dd3fc', 1.35);
      this.screenShake = Math.max(this.screenShake, 8);
    } else if (tacticId === 'fire') {
      const moveVelU = this.eastWindActive ? 74 : 0;
      this.zones.push({
        id: this.nextId++,
        tacticId: 'fire',
        pos: clamped,
        radius,
        remaining: def.duration,
        duration: def.duration,
        tickTimer: 0,
        moveVelU,
      });
      this.effects.push({ id: this.nextId++, kind: 'explosion', pos: clamped, radius, color: '#f97316', age: 0, duration: 0.6 });
      this.screenShake = Math.max(this.screenShake, 8);
      if (this.eastWindActive) {
        this.addFloatingText(clamped, '🌬🔥 借東風・烈火蔓延！', '#fb923c', 1.4);
      } else {
        this.addFloatingText(clamped, '🔥 火計連營！', '#f97316', 1.25);
      }
      // Check instant Chain-Fire Combo!
      this.tryTriggerChainFireCombo(clamped, radius);
    } else {
      // Liu Bei: Rally & Heal
      this.zones.push({
        id: this.nextId++,
        tacticId: 'rally',
        pos: clamped,
        radius,
        remaining: def.duration,
        duration: def.duration,
        tickTimer: 0,
      });
      this.adjustMorale(8);
      this.effects.push({ id: this.nextId++, kind: 'heal', pos: clamped, radius, color: def.color, age: 0, duration: 0.6 });
      this.addFloatingText(clamped, '💚 仁德回春！', def.color, 1.25);
    }

    this.emitSnapshot();
    return true;
  }

  /** EPIC COMBO: Fire hitting ANY chained enemy detonates ALL chained enemies across the field! */
  private tryTriggerChainFireCombo(origin: Vec2, radius: number): void {
    const hitChained = this.units.some(
      (e) => e.isEnemy && e.hp > 0 && e.chainedTimer > 0 && dist(e.pos, origin) <= radius + 16
    );
    if (!hitChained) return;

    const allChained = this.units.filter((e) => e.isEnemy && e.hp > 0 && e.chainedTimer > 0);
    if (allChained.length === 0) return;

    this.stats.combosTriggered++;
    this.adjustMorale(20);
    this.screenShake = Math.max(this.screenShake, 13);
    this.sound.playExplosion(true);
    this.sound.playHorn();
    this.addFloatingText({ u: origin.u, v: origin.v - 38 }, '🔥⛓ 連環火攻 COMBO！！', '#fde047', 1.55);
    this.showEventBanner('🔥 奇謀連招【鐵索連環 × 火計連營】引爆全場業火！士氣 +20！', 4.5);

    for (const e of allChained) {
      e.chainedTimer = 0; // Consumes chain for massive detonation!
      e.burnTimer = Math.max(e.burnTimer, 4.0);
      this.effects.push({
        id: this.nextId++,
        kind: 'explosion',
        pos: { ...e.pos },
        radius: 64,
        color: '#fb923c',
        age: 0,
        duration: 0.55,
      });
      this.damageUnit(e, e.isHero ? 150 : 120, 'fire', true);
    }
  }

  public findPlayerSquadAt(pos: Vec2): number | null {
    let bestSquadId: number | null = null;
    let bestDist = Infinity;

    for (const u of this.units) {
      if (u.isEnemy || u.hp <= 0) continue;
      const hitRadius = u.isHero ? 38 : 28;
      const d = dist(u.pos, pos);
      const score = u.isHero ? d * 0.72 : d;
      if (d <= hitRadius && score < bestDist) {
        bestDist = score;
        bestSquadId = u.squadId;
      }
    }
    return bestSquadId;
  }

  public selectSquad(squadId: number | null): void {
    this.selectedSquadId = squadId;
    if (squadId !== null) {
      this.selectedBuildPadId = null;
      const hero = this.units.find((u) => !u.isEnemy && u.isHero && u.squadId === squadId && u.hp > 0);
      if (hero && isPlayableHero(hero.kind)) {
        this.focusedHeroKind = hero.kind;
      }
    }
    this.emitSnapshot();
  }

  public issueSquadOrder(squadId: number, targetPos: Vec2): boolean {
    if (this.status !== 'playing') return false;
    const members = this.units.filter((u) => !u.isEnemy && u.hp > 0 && u.squadId === squadId);
    if (members.length === 0) {
      this.selectedSquadId = null;
      this.emitSnapshot();
      return false;
    }

    let targetEnemy: UnitEntity | null = null;
    let bestEDist = 38;
    for (const e of this.units) {
      if (!e.isEnemy || e.hp <= 0) continue;
      const d = dist(e.pos, targetPos);
      if (d < bestEDist) {
        bestEDist = d;
        targetEnemy = e;
      }
    }

    let targetTower: TowerEntity | null = null;
    if (!targetEnemy) {
      for (const t of this.towers) {
        if (!t.alive || t.team !== 'enemy') continue;
        const hitR = t.kind === 'enemy_camp' ? 54 : 36;
        if (dist(t.pos, targetPos) <= hitR) {
          targetTower = t;
          break;
        }
      }
    }

    const clamped = this.clampOutOfObstacles(targetPos, 16);
    for (const m of members) {
      if (targetEnemy) {
        m.orderTargetUnitId = targetEnemy.id;
        m.orderTargetTowerId = null;
        m.orderPos = null;
      } else if (targetTower) {
        m.orderTargetTowerId = targetTower.id;
        m.orderTargetUnitId = null;
        m.orderPos = null;
      } else {
        m.orderTargetUnitId = null;
        m.orderTargetTowerId = null;
        m.orderPos = this.clampOutOfObstacles(
          { u: clamped.u + m.formationOffset.u, v: clamped.v + m.formationOffset.v },
          UNITS[m.kind].radius + 2
        );
      }
    }

    this.sound.playDrum(175, 0.08, 0.08);
    this.effects.push({
      id: this.nextId++,
      kind: 'ring',
      pos: targetEnemy ? { ...targetEnemy.pos } : targetTower ? { ...targetTower.pos } : clamped,
      radius: targetEnemy || targetTower ? 36 : 28,
      color: targetEnemy || targetTower ? '#ef4444' : '#4ade80',
      age: 0,
      duration: 0.38,
    });

    if (targetEnemy && members[0].isHero && targetEnemy.isHero) {
      this.addFloatingText(targetEnemy.pos, '武將單挑！', '#fde047', 1.15);
    }

    this.emitSnapshot();
    return true;
  }

  public issueArmyCharge(): void {
    if (this.status !== 'playing') return;
    for (const u of this.units) {
      if (u.isEnemy || u.hp <= 0) continue;
      u.orderPos = null;
      u.orderTargetUnitId = null;
      u.orderTargetTowerId = 'enemy_camp';
    }
    this.sound.playHorn();
    this.addFloatingText({ u: 500, v: 120 }, '全軍突擊敵營！', '#fde047', 1.25);
    this.emitSnapshot();
  }

  public issueArmyDefend(): void {
    if (this.status !== 'playing') return;
    for (const u of this.units) {
      if (u.isEnemy || u.hp <= 0) continue;
      u.orderTargetUnitId = null;
      u.orderTargetTowerId = null;
      u.orderPos = {
        u: 215 + (Math.random() * 44 - 22),
        v: 300 + (Math.random() * 140 - 70),
      };
    }
    this.sound.playDrum(110, 0.2, 0.18);
    this.addFloatingText({ u: 215, v: 220 }, '全軍回防大營！', '#86efac', 1.2);
    this.emitSnapshot();
  }

  private triggerHeroUltimate(hero: UnitEntity, aimPos?: Vec2): boolean {
    const def = UNITS[hero.kind];
    if (!def.ultimateCooldown) return false;
    if (!this.isHeroUltReady(hero)) return false;

    const starBoost = isPlayableHero(hero.kind) ? 1 + ((this.loadout.heroStars[hero.kind] ?? 1) - 1) * 0.15 : 1;
    const duelMult = this.isHeroInDuel(hero) ? 1.35 : 1;
    const totalMult = starBoost * duelMult;
    const cdMult = (this.hasTacticPassive('frost') ? 0.86 : 1) * (this.hasDecree('hero_frenzy') ? 0.7 : 1);
    const fullCd = Math.round(def.ultimateCooldown * cdMult * 10) / 10;
    this.heroUltCooldowns[hero.kind] = fullCd;
    hero.heroRage = 0;
    hero.invulnTimer = Math.max(hero.invulnTimer, 0.5);
    this.sound.playHorn();
    this.screenShake = Math.max(this.screenShake, 11);

    const aimAng = aimPos
      ? Math.atan2(aimPos.v - hero.pos.v, aimPos.u - hero.pos.u)
      : hero.facingAngle;
    hero.facingAngle = aimAng;

    const dealAoeAt = (center: Vec2, radius: number, unitDmg: number, towerDmg: number, stunSec = 0): number => {
      let kills = 0;
      for (const t of this.towers) {
        if (!t.alive || t.team !== 'enemy') continue;
        if (dist(center, t.pos) <= radius + (t.kind === 'enemy_camp' ? 42 : 22)) {
          if (stunSec > 0) t.stunTimer = Math.max(t.stunTimer, stunSec);
          this.damageTower(t, towerDmg * totalMult, 'skill');
        }
      }
      for (const e of this.units) {
        if (!e.isEnemy || e.hp <= 0) continue;
        if (dist(center, e.pos) <= radius) {
          if (stunSec > 0) e.stunTimer = Math.max(e.stunTimer, e.isHero ? stunSec * 0.8 : stunSec);
          const wasAlive = e.hp > 0;
          this.damageUnit(e, unitDmg * totalMult, 'skill');
          if (wasAlive && e.hp <= 0) kills++;
        }
      }
      return kills;
    };

    if (hero.kind === 'guanyu') {
      // Aimable forward Crescent Dragon Slash — every kill refunds 25% CD + 20 Rage!
      const slashCenter: Vec2 = {
        u: Math.min(WORLD_LENGTH - 50, Math.max(80, hero.pos.u + Math.cos(aimAng) * 105)),
        v: Math.min(WORLD_WIDTH - 45, Math.max(45, hero.pos.v + Math.sin(aimAng) * 105)),
      };
      this.effects.push({ id: this.nextId++, kind: 'slash', pos: slashCenter, radius: 175, color: '#4ade80', age: 0, duration: 0.6, angle: aimAng });
      const kills = dealAoeAt(slashCenter, 175, 305, 360);
      if (kills > 0) {
        const refund = Math.min(fullCd * 0.75, kills * fullCd * 0.25);
        this.heroUltCooldowns[hero.kind] = Math.max(1.5, Math.round((fullCd - refund) * 10) / 10);
        hero.heroRage = Math.min(100, kills * 20);
        this.addFloatingText({ u: slashCenter.u, v: slashCenter.v - 30 }, `青龍斬殺×${kills}！冷卻大幅刷新！`, '#86efac', 1.4);
      } else {
        this.addFloatingText({ u: slashCenter.u, v: slashCenter.v - 28 }, duelMult > 1 ? '⚔ 破招・青龍破陣斬！' : '青龍破陣斬！', '#4ade80', 1.38);
      }
    } else if (hero.kind === 'zhangfei') {
      // Taunt all enemies within 245px + 280 HP Iron Shield!
      this.effects.push({ id: this.nextId++, kind: 'taunt_ring', pos: { ...hero.pos }, radius: 245, color: '#fbbf24', age: 0, duration: 0.7 });
      hero.shieldHp = Math.max(hero.shieldHp, Math.round(280 * starBoost));
      this.addFloatingText({ u: hero.pos.u, v: hero.pos.v - 30 }, '當陽怒吼・全場嘲諷＋鐵盾！', '#fbbf24', 1.4);
      dealAoeAt(hero.pos, 245, 115, 100, 3.2);
      for (const e of this.units) {
        if (e.isEnemy && e.hp > 0 && dist(hero.pos, e.pos) <= 245) {
          e.tauntTargetId = hero.id;
          e.tauntTimer = 4.5;
        }
      }
      for (const ally of this.units) {
        if (!ally.isEnemy && ally.hp > 0 && dist(hero.pos, ally.pos) <= 245) {
          ally.hasteTimer = Math.max(ally.hasteTimer, 5.5);
        }
      }
    } else if (hero.kind === 'zhaoyun') {
      // Long-range targeted Dragon Pierce-Dash straight into backline!
      const startPos = { ...hero.pos };
      const rawD = aimPos ? dist(startPos, aimPos) : 210;
      const leapLen = Math.min(265, Math.max(120, rawD));
      const dest = this.clampOutOfObstacles({
        u: startPos.u + Math.cos(aimAng) * leapLen,
        v: startPos.v + Math.sin(aimAng) * leapLen,
      }, 22);
      hero.dashTrail = [0.15, 0.35, 0.55, 0.75, 0.9].map((t, i) => ({
        u: startPos.u + (dest.u - startPos.u) * t,
        v: startPos.v + (dest.v - startPos.v) * t,
        alpha: 0.35 + i * 0.13,
      }));
      hero.pos = dest;
      hero.invulnTimer = 0.7;
      hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.35));
      hero.hasteTimer = Math.max(hero.hasteTimer, 6.0);
      this.effects.push({ id: this.nextId++, kind: 'dash_slash', pos: { u: (startPos.u + dest.u) * 0.5, v: (startPos.v + dest.v) * 0.5 }, radius: leapLen * 0.55, color: '#99f6e4', age: 0, duration: 0.55, angle: aimAng });
      this.addFloatingText({ u: dest.u, v: dest.v - 30 }, '龍膽穿刺・七進七出！', '#99f6e4', 1.42);
      for (const e of this.units) {
        if (!e.isEnemy || e.hp <= 0) continue;
        const segU = dest.u - startPos.u;
        const segV = dest.v - startPos.v;
        const segLenSq = Math.max(1, segU * segU + segV * segV);
        const proj = Math.max(0, Math.min(1, ((e.pos.u - startPos.u) * segU + (e.pos.v - startPos.v) * segV) / segLenSq));
        const closest = { u: startPos.u + segU * proj, v: startPos.v + segV * proj };
        if (dist(e.pos, closest) <= 68) {
          this.damageUnit(e, 275 * totalMult, 'skill');
        }
      }
      dealAoeAt(dest, 135, 110, 260);
    } else if (hero.kind === 'caocao') {
      // Summons 3 Tiger-Leopard Guards + Supply + Army Frenzy!
      this.effects.push({ id: this.nextId++, kind: 'roar', pos: { ...hero.pos }, radius: 260, color: '#60a5fa', age: 0, duration: 0.65 });
      this.addFloatingText({ u: hero.pos.u, v: hero.pos.v - 30 }, '魏武揮鞭・召喚虎豹衛＋50糧！', '#93c5fd', 1.4);
      this.supply = Math.min(this.maxSupply, this.supply + 50);
      this.adjustMorale(14);
      this.spawnFreePlayerSquad('spear', { u: hero.pos.u + 26, v: hero.pos.v }, 3);
      for (const ally of this.units) {
        if (!ally.isEnemy && ally.hp > 0) {
          ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.28));
          ally.hasteTimer = Math.max(ally.hasteTimer, 6.0);
        }
      }
    } else if (hero.kind === 'xiahou') {
      const targetC: Vec2 = {
        u: Math.min(WORLD_LENGTH - 50, Math.max(80, hero.pos.u + Math.cos(aimAng) * 85)),
        v: Math.min(WORLD_WIDTH - 45, Math.max(45, hero.pos.v + Math.sin(aimAng) * 85)),
      };
      this.effects.push({ id: this.nextId++, kind: 'slash', pos: targetC, radius: 190, color: '#60a5fa', age: 0, duration: 0.55, angle: aimAng });
      this.addFloatingText({ u: targetC.u, v: targetC.v - 28 }, '剛烈血斬・吸血破營！', '#93c5fd', 1.38);
      dealAoeAt(targetC, 190, 255, 430);
      hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.32));
      hero.hasteTimer = Math.max(hero.hasteTimer, 5.5);
    } else if (hero.kind === 'sunce') {
      const startPos = { ...hero.pos };
      const leapLen = Math.min(205, Math.max(95, aimPos ? dist(startPos, aimPos) : 165));
      const dest = this.clampOutOfObstacles({
        u: startPos.u + Math.cos(aimAng) * leapLen,
        v: startPos.v + Math.sin(aimAng) * leapLen,
      }, 22);
      hero.pos = dest;
      hero.invulnTimer = 0.6;
      this.effects.push({ id: this.nextId++, kind: 'roar', pos: dest, radius: 205, color: '#f87171', age: 0, duration: 0.6 });
      this.addFloatingText({ u: dest.u, v: dest.v - 28 }, '霸王突擊・破陣槍！', '#fca5a5', 1.38);
      dealAoeAt(dest, 205, 255, 300, 2.5);
      for (const ally of this.units) {
        if (!ally.isEnemy && ally.hp > 0 && dist(dest, ally.pos) <= 210) {
          ally.hasteTimer = Math.max(ally.hasteTimer, 5.5);
        }
      }
    } else if (hero.kind === 'zhouyu') {
      // Aimable Chibi Fire Carpet at target location!
      const rawD = aimPos ? dist(hero.pos, aimPos) : 130;
      const castLen = Math.min(260, rawD);
      const castPos: Vec2 = aimPos
        ? {
            u: Math.min(WORLD_LENGTH - 65, Math.max(100, hero.pos.u + Math.cos(aimAng) * castLen)),
            v: Math.min(WORLD_WIDTH - 55, Math.max(55, hero.pos.v + Math.sin(aimAng) * castLen)),
          }
        : { ...hero.pos };
      this.effects.push({ id: this.nextId++, kind: 'explosion', pos: castPos, radius: 200, color: '#f97316', age: 0, duration: 0.65 });
      this.addFloatingText({ u: castPos.u, v: castPos.v - 28 }, '赤壁業火・精準焚陣！', '#fdba74', 1.4);
      dealAoeAt(castPos, 200, 205, 270);
      this.zones.push({
        id: this.nextId++,
        tacticId: 'fire',
        pos: castPos,
        radius: 155,
        remaining: 4.8,
        duration: 4.8,
        tickTimer: 0,
        moveVelU: this.eastWindActive ? 74 : 0,
      });
      this.tryTriggerChainFireCombo(castPos, 205);
    } else if (hero.kind === 'lvbu') {
      // Heroic Leap-Slam onto target area!
      const leapLen = Math.min(245, Math.max(85, aimPos ? dist(hero.pos, aimPos) : 135));
      const dest = this.clampOutOfObstacles({
        u: hero.pos.u + Math.cos(aimAng) * leapLen,
        v: hero.pos.v + Math.sin(aimAng) * leapLen,
      }, 24);
      hero.pos = dest;
      hero.invulnTimer = 0.65;
      this.effects.push({ id: this.nextId++, kind: 'slash', pos: dest, radius: 230, color: '#facc15', age: 0, duration: 0.65 });
      this.effects.push({ id: this.nextId++, kind: 'roar', pos: dest, radius: 230, color: '#ef4444', age: 0, duration: 0.65 });
      this.addFloatingText({ u: dest.u, v: dest.v - 30 }, '天下無雙・飛將裂地破！', '#fde047', 1.48);
      this.screenShake = Math.max(this.screenShake, 15);
      dealAoeAt(dest, 230, 370, 440, 3.0);
    }

    this.emitSnapshot();
    return true;
  }

  private updateBuildPads(): void {
    const anyPlayerGranary = this.capturePoints.some((c) => c.owner === 'player');
    for (const pad of this.buildPads) {
      if (pad.unlocked) continue;
      const nearbyAlly = this.units.some((u) => !u.isEnemy && u.hp > 0 && dist(u.pos, pad.pos) <= 155);
      if (anyPlayerGranary || nearbyAlly) {
        pad.unlocked = true;
        this.sound.playDrum(128, 0.2, 0.18);
        this.effects.push({ id: this.nextId++, kind: 'ring', pos: { ...pad.pos }, radius: 55, color: '#fde047', age: 0, duration: 0.7 });
        this.addFloatingText({ u: pad.pos.u, v: pad.pos.v - 24 }, `🔨 解鎖【${pad.label}】！點擊築城`, '#fde047', 1.2);
      }
    }
  }

  public update(rawDt: number): void {
    if (this.status !== 'playing') {
      this.updateVisualsOnly(Math.min(rawDt, 0.05));
      return;
    }

    const dt = Math.min(rawDt, 0.05) * this.speedMultiplier;
    this.elapsedTime += dt;

    if (this.eventBannerTimer > 0) {
      this.eventBannerTimer = Math.max(0, this.eventBannerTimer - dt);
      if (this.eventBannerTimer === 0) this.activeEventBanner = null;
    }

    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    this.supply = Math.min(this.maxSupply, this.supply + this.getPlayerSupplyRate() * dt);

    const enemyOwnedCp = this.capturePoints.filter((c) => c.owner === 'enemy');
    const allPlayerOwned = this.capturePoints.length >= 2 && this.capturePoints.every((c) => c.owner === 'player');
    let enemyRate =
      this.stage.enemySupplyRate *
        this.diffConfig.enemySupplyMult *
        (this.enemyDesperationTriggered ? 1.42 : 1.18) +
      enemyOwnedCp.reduce((acc, c) => acc + c.supplyBonusPerSecond, 0);
    if (allPlayerOwned) enemyRate *= 0.72; // Guandu Dual Granary Supply Cut!
    this.enemySupply = Math.min(460, this.enemySupply + enemyRate * dt);

    if (this.enemyCampShieldTimer > 0) {
      this.enemyCampShieldTimer = Math.max(0, this.enemyCampShieldTimer - dt);
    }

    for (const key of Object.keys(this.unitCooldowns)) {
      if (this.unitCooldowns[key] > 0) this.unitCooldowns[key] = Math.max(0, this.unitCooldowns[key] - dt);
    }
    for (const key of Object.keys(this.heroUltCooldowns)) {
      if (this.heroUltCooldowns[key] > 0) this.heroUltCooldowns[key] = Math.max(0, this.heroUltCooldowns[key] - dt);
    }
    for (const k of ['rally', 'fire', 'chain', 'thunder', 'frost'] as TacticId[]) {
      if (this.tacticCooldowns[k] > 0) this.tacticCooldowns[k] = Math.max(0, this.tacticCooldowns[k] - dt);
    }

    // Periodic Decree check (at 34s and 94s)
    if (this.elapsedTime >= this.nextDecreeTime && this.decreesOfferedCount < 3) {
      this.nextDecreeTime += 60;
      this.offerDecreeChoices('📜 軍師獻策！請選擇一項本局強化軍令');
      return;
    }

    // Field Medics Decree periodic heal
    if (this.hasDecree('field_medics')) {
      this.fieldMedicTimer -= dt;
      if (this.fieldMedicTimer <= 0) {
        this.fieldMedicTimer = 3.0;
        for (const u of this.units) {
          if (!u.isEnemy && u.hp > 0 && u.hp < u.maxHp) {
            u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.07));
          }
        }
      }
    }

    // Fire Arrow / Burn DoT tick (both teams)
    this.burnTickTimer -= dt;
    if (this.burnTickTimer <= 0) {
      this.burnTickTimer = 0.6;
      const fireBonus = (this.eastWindActive ? 1.35 : 1) * (this.hasBond('jiangdong_twin') ? 1.45 : 1);
      for (const u of this.units) {
        if (u.hp > 0 && u.burnTimer > 0) {
          this.damageUnit(u, Math.round((u.isEnemy ? 9 : 7) * (u.isEnemy ? fireBonus : 1)), 'fire');
        }
      }
    }

    this.updateTerrainZonesAndAuras(dt);
    this.updateActiveDuel(dt);
    this.updateStageGimmicksAndEvents(dt);
    this.updateCapturePoints(dt);
    this.updateBuildPads();
    this.updateEnemyCommanderAI(dt);
    this.updateEnemyTactics(dt);
    this.updateZones(dt);
    this.updateSupplyWagons(dt);
    this.updateRollingLogs(dt);
    this.updateUnits(dt);
    this.applyUnitSeparationAndObstacles(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.updateVisualsOnly(dt);

    this.units = this.units.filter((u) => u.hp > 0);
    if (this.selectedSquadId !== null && !this.units.some((u) => !u.isEnemy && u.squadId === this.selectedSquadId)) {
      this.selectedSquadId = null;
    }

    const enemyCamp = this.towers.find((t) => t.kind === 'enemy_camp');
    const playerCamp = this.towers.find((t) => t.kind === 'player_camp');

    // Dynamic BGM Intensity!
    const hasEnemyHero = this.units.some((u) => u.isEnemy && u.isHero && u.hp > 0);
    const lowCamp =
      (playerCamp && playerCamp.hp < playerCamp.maxHp * 0.48) ||
      (enemyCamp && enemyCamp.hp < enemyCamp.maxHp * 0.5) ||
      this.enemyDesperationTriggered;
    this.sound.setBattleIntense(Boolean(hasEnemyHero || lowCamp));

    if (enemyCamp && !enemyCamp.alive) {
      this.handleVictory();
      return;
    }
    if (playerCamp && !playerCamp.alive) {
      this.status = 'defeat';
      this.defeatReason = 'camp_fallen';
      this.emitSnapshot();
      return;
    }
    if (this.timeRemaining <= 0) {
      this.status = 'defeat';
      this.defeatReason = 'timeout';
      this.emitSnapshot();
      return;
    }

    this.uiNotifyTimer += rawDt;
    if (this.uiNotifyTimer >= 0.1) {
      this.uiNotifyTimer = 0;
      this.emitSnapshot();
    }
  }

  private updateStageGimmicksAndEvents(dt: number): void {
    // 1. Chibi / Finale East Wind Cycle
    if (this.stage.gimmick === 'chibi_east_wind' || this.stage.gimmick === 'finale_imperial') {
      this.eastWindTimer -= dt;
      if (this.eastWindTimer <= 0) {
        this.eastWindActive = !this.eastWindActive;
        this.eastWindTimer = this.eastWindActive ? 13 : 15;
        if (this.eastWindActive) {
          this.sound.playHorn();
          this.showEventBanner('🌬 東風大起（13秒）！此時施放火計將化為推進火海！', 4.5);
          this.addFloatingText({ u: 500, v: 120 }, '🌬 東風起！火計威力大增！', '#fdba74', 1.32);
        } else {
          this.showEventBanner('🍃 江風漸歇，靜待下一次東風。', 3.0);
        }
      }
    }

    // 2. Hulao Pass / Baima Rolling Flaming Logs down the center road
    if (this.stage.gimmick === 'hulao_barricade') {
      this.rollingLogTimer -= dt;
      if (this.rollingLogTimer <= 3.0 && this.rollingLogTimer > 0 && this.rollingLogWarningTimer <= 0) {
        this.rollingLogWarningTimer = 3.0;
        this.showEventBanner('⚠ 虎牢關中路將滾下【烈焰滾木】！請移開中路或走南北兩翼！', 3.2);
      }
      if (this.rollingLogWarningTimer > 0) {
        this.rollingLogWarningTimer = Math.max(0, this.rollingLogWarningTimer - dt);
      }
      if (this.rollingLogTimer <= 0) {
        this.rollingLogTimer = 22;
        this.sound.playExplosion(false);
        this.rollingLogs.push({
          id: this.nextId++,
          pos: { u: 760, v: 300 },
          speed: 145,
          radius: 36,
          damage: 95,
          hitUnitIds: [],
        });
      }
    }

    // 3. Pending Flank Ambush spawn
    if (this.pendingAmbushTimer > 0) {
      this.pendingAmbushTimer -= dt;
      if (this.pendingAmbushTimer <= 0) {
        this.spawnEnemySquad('yellow_cavalry', { u: 530, v: this.pendingAmbushV });
        this.addFloatingText({ u: 530, v: this.pendingAmbushV }, '🌲 敵軍伏兵殺出！', '#f87171', 1.3);
        this.sound.playHorn();
      }
    }

    // 4. Random Battlefield Dynamic Events (Supply Wagon / Flank Ambush)
    this.randomEventTimer -= dt;
    if (this.randomEventTimer <= 0) {
      this.randomEventTimer = 32 + Math.random() * 8;
      if (Math.random() < 0.62 && this.supplyWagons.length === 0) {
        const startTop = Math.random() < 0.5;
        this.supplyWagons.push({
          id: this.nextId++,
          pos: { u: 475, v: startTop ? 70 : 530 },
          targetV: startTop ? 530 : 70,
          hp: 210,
          maxHp: 210,
          speed: 24,
          rewardSupply: 120,
          hitFlash: 0,
        });
        this.sound.playGachaBell();
        this.showEventBanner('🚚 突發事件：中立【運糧馬車】經過戰場！攔截即得 +120 軍糧與士氣！', 5.0);
        this.addFloatingText({ u: 475, v: startTop ? 95 : 505 }, '🚚 運糧馬車出現！快攔截！', '#fde047', 1.3);
      } else {
        this.pendingAmbushTimer = 3.0;
        this.pendingAmbushV = Math.random() < 0.5 ? 85 : 515;
        this.showEventBanner(`⚠ 突發事件：敵軍伏兵 3 秒後將由【${this.pendingAmbushV < 300 ? '北側' : '南側'}密林】殺出！`, 3.5);
      }
    }
  }

  private updateSupplyWagons(dt: number): void {
    for (const w of this.supplyWagons) {
      w.hitFlash = Math.max(0, w.hitFlash - dt * 5);
      const dir = Math.sign(w.targetV - w.pos.v);
      w.pos.v += dir * w.speed * dt;

      // Player units near the wagon automatically capture/raid it!
      for (const u of this.units) {
        if (u.isEnemy || u.hp <= 0) continue;
        if (dist(u.pos, w.pos) <= 52) {
          w.hp -= (u.isHero ? 65 : 28) * dt;
          w.hitFlash = 0.7;
        }
      }

      if (w.hp <= 0) {
        this.supply = Math.min(this.maxSupply, this.supply + w.rewardSupply);
        this.adjustMorale(15);
        this.sound.playVictory();
        this.effects.push({ id: this.nextId++, kind: 'ring', pos: { ...w.pos }, radius: 68, color: '#fde047', age: 0, duration: 0.65 });
        this.addFloatingText(w.pos, `🚚 截獲運糧車！+${w.rewardSupply}軍糧・+15士氣`, '#fde047', 1.35);
      }
    }
    this.supplyWagons = this.supplyWagons.filter((w) => w.hp > 0 && Math.abs(w.targetV - w.pos.v) > 8);
  }

  private updateRollingLogs(dt: number): void {
    for (const log of this.rollingLogs) {
      log.pos.u -= log.speed * dt;
      for (const u of this.units) {
        if (u.isEnemy || u.hp <= 0 || log.hitUnitIds.includes(u.id)) continue;
        if (dist(u.pos, log.pos) <= log.radius + UNITS[u.kind].radius) {
          log.hitUnitIds.push(u.id);
          u.stunTimer = Math.max(u.stunTimer, 1.2);
          this.damageUnit(u, u.isHero ? log.damage * 0.75 : log.damage, 'siege');
          this.addFloatingText(u.pos, '🪵 滾木撞擊！', '#fb923c', 1.1);
        }
      }
    }
    this.rollingLogs = this.rollingLogs.filter((l) => l.pos.u > 155);
  }

  private updateCapturePoints(dt: number): void {
    for (const cp of this.capturePoints) {
      if (cp.lockTimer > 0) {
        const prevLock = cp.lockTimer;
        cp.lockTimer = Math.max(0, cp.lockTimer - dt);
        cp.contested = false;
        if (prevLock > 0 && cp.lockTimer === 0) {
          this.addFloatingText({ u: cp.pos.u, v: cp.pos.v - 34 }, `${cp.name}保護結束！`, '#e2e8f0', 1.1);
          this.emitSnapshot();
        }
        continue;
      }

      let playerWeight = 0;
      let enemyWeight = 0;

      for (const u of this.units) {
        if (u.hp <= 0) continue;
        if (dist(u.pos, cp.pos) <= cp.radius) {
          const w = u.isHero ? 3 : 1;
          if (u.isEnemy) enemyWeight += w;
          else playerWeight += w;
        }
      }

      cp.contested = playerWeight > 0 && enemyWeight > 0;
      const diff = playerWeight - enemyWeight;
      if (diff === 0) continue;

      const prevOwner = cp.owner;
      const formCapBonus = diff > 0 ? 1 + FORMATIONS[this.loadout.formation].captureRateBonus : 1;
      const rate = (11 + Math.min(6, Math.abs(diff)) * 2.5) * formCapBonus * Math.sign(diff);
      cp.progress = Math.max(-100, Math.min(100, cp.progress + rate * dt));

      if (cp.progress >= 100 && prevOwner !== 'player') {
        cp.owner = 'player';
        cp.lockTimer = cp.lockDuration;
        cp.contested = false;
        this.adjustMorale(22);
        this.sound.playHorn();
        this.effects.push({ id: this.nextId++, kind: 'ring', pos: { ...cp.pos }, radius: cp.radius + 40, color: '#4ade80', age: 0, duration: 0.75 });
        this.addFloatingText(
          { u: cp.pos.u, v: cp.pos.v - 36 },
          `佔領${cp.name}！前線推前＋${cp.lockDuration}s保護！`,
          '#4ade80',
          1.25
        );
        this.emitSnapshot();
      } else if (cp.progress <= -100 && prevOwner !== 'enemy') {
        cp.owner = 'enemy';
        cp.lockTimer = cp.lockDuration;
        cp.contested = false;
        this.adjustMorale(-16);
        this.sound.playDrum(72, 0.25, 0.2);
        this.effects.push({ id: this.nextId++, kind: 'ring', pos: { ...cp.pos }, radius: cp.radius + 40, color: '#facc15', age: 0, duration: 0.75 });
        this.addFloatingText({ u: cp.pos.u, v: cp.pos.v - 36 }, `敵奪${cp.name}！${cp.lockDuration}s保護中`, '#fde047', 1.2);
        this.emitSnapshot();
      } else if (Math.abs(cp.progress) < 20 && prevOwner !== 'neutral') {
        cp.owner = 'neutral';
        this.emitSnapshot();
      }
    }
  }

  private updateTerrainZonesAndAuras(dt: number): void {
    // 1. Forest fire spread & burning forest damage!
    for (const z of this.terrainZones) {
      if (z.kind === 'forest') {
        if (z.burningTimer && z.burningTimer > 0) {
          z.burningTimer = Math.max(0, z.burningTimer - dt);
        }
        // Any active fire zone touching a forest ignites the entire woods!
        for (const az of this.zones) {
          if (az.tacticId === 'fire' && dist(az.pos, z.pos) <= az.radius + Math.max(z.rx, z.ry) * 0.75) {
            if (!z.burningTimer || z.burningTimer <= 0.5) {
              this.addFloatingText({ u: z.pos.u, v: z.pos.v - 24 }, '🔥 密林起火！伏兵無處藏身！', '#fb923c', 1.25);
            }
            z.burningTimer = Math.max(z.burningTimer ?? 0, 8.5);
          }
        }
      }
    }

    // 2. Branch B Shield (白毦衛隊) friendly heal aura every 2.5s!
    this.branchHealTimer -= dt;
    if (this.branchHealTimer <= 0) {
      this.branchHealTimer = 2.5;
      const baiErShields = this.units.filter((u) => !u.isEnemy && u.kind === 'shield' && u.branch === 'b' && u.hp > 0);
      for (const guardian of baiErShields) {
        let healed = false;
        for (const ally of this.units) {
          if (ally.isEnemy || ally.hp <= 0 || ally.hp >= ally.maxHp) continue;
          if (dist(guardian.pos, ally.pos) <= 95) {
            ally.hp = Math.min(ally.maxHp, ally.hp + 15);
            healed = true;
          }
        }
        if (healed) {
          this.effects.push({
            id: this.nextId++,
            kind: 'heal',
            pos: { ...guardian.pos },
            radius: 56,
            color: '#4ade80',
            age: 0,
            duration: 0.45,
          });
        }
      }
    }

    // 3. Enemy Medic (敵軍軍醫) heal aura every 2.4s!
    this.enemyMedicTimer -= dt;
    if (this.enemyMedicTimer <= 0) {
      this.enemyMedicTimer = 2.4;
      const medics = this.units.filter((u) => u.isEnemy && u.kind === 'enemy_medic' && u.hp > 0);
      for (const m of medics) {
        let healedAny = false;
        const healAmt = Math.round(46 * this.diffConfig.enemyHpMult);
        for (const ally of this.units) {
          if (!ally.isEnemy || ally.hp <= 0 || ally.hp >= ally.maxHp) continue;
          if (dist(m.pos, ally.pos) <= 135) {
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            healedAny = true;
          }
        }
        if (healedAny) {
          this.effects.push({
            id: this.nextId++,
            kind: 'heal',
            pos: { ...m.pos },
            radius: 75,
            color: '#34d399',
            age: 0,
            duration: 0.5,
          });
          this.addFloatingText({ u: m.pos.u, v: m.pos.v - 20 }, `💚 敵醫治療 +${healAmt}`, '#6ee7b7', 0.92);
        }
      }
    }

    // 4. Enemy Beacon Tower timed double-reinforcement countdown!
    const beacon = this.towers.find((t) => t.kind === 'enemy_beacon' && t.alive);
    if (beacon) {
      this.beaconTimer -= dt;
      if (this.beaconTimer <= 0) {
        this.beaconTimer = this.loadout.difficulty === 'shura' ? 58 : 75;
        this.sound.playHorn();
        this.screenShake = Math.max(this.screenShake, 8);
        this.spawnEnemySquad('enemy_shield', { u: beacon.pos.u - 30, v: beacon.pos.v - 18 }, null, 5.0);
        this.spawnEnemySquad('yellow_cavalry', { u: beacon.pos.u - 25, v: beacon.pos.v + 18 }, { u: 240, v: 430 }, 5.0);
        this.spawnEnemySquad('enemy_medic', { u: beacon.pos.u - 10, v: beacon.pos.v }, null, 4.0);
        this.showEventBanner('🔥 敵軍烽火台舉火！南路殺出雙倍精銳援軍！請儘速拆毀烽火台！', 4.6);
      }
    }
  }

  private updateEnemyCommanderAI(dt: number): void {
    const diff = this.diffConfig;
    this.enemyDecisionTimer -= dt;
    this.enemyHeroCooldown = Math.max(0, this.enemyHeroCooldown - dt);
    this.enemyWaveCooldown = Math.max(0, this.enemyWaveCooldown - dt);

    const activeEnemies = this.units.filter((u) => u.isEnemy && u.hp > 0).length;
    const activeEnemyHero = this.units.some((u) => u.isEnemy && u.isHero && u.hp > 0);
    const enemyCap = this.enemyDesperationTriggered ? 30 : 25;

    // 1. Enemy Hero Deployment (faster on Hard/Shura & Desperation Phase)
    if (!activeEnemyHero && this.enemyHeroCooldown <= 0 && this.stage.enemyHeroPool.length > 0) {
      const heroKind = this.stage.enemyHeroPool[this.enemyHeroIndex % this.stage.enemyHeroPool.length];
      const heroDef = UNITS[heroKind];
      if (this.enemySupply >= heroDef.cost) {
        this.enemySupply -= heroDef.cost;
        this.enemyHeroIndex++;
        this.enemyHeroCooldown = Math.round((this.enemyDesperationTriggered ? 24 : 30) * diff.enemyCooldownMult);
        const spawnPos = this.clampOutOfObstacles({ u: 830, v: 260 + Math.random() * 80 });
        this.spawnEnemySquad(heroKind, spawnPos);
        this.sound.playHorn();
        this.addFloatingText({ u: spawnPos.u - 30, v: spawnPos.v - 28 }, `敵將【${heroDef.name}】親率大軍出陣！`, '#f87171', 1.35);
        return;
      }
    }

    if (this.enemyDecisionTimer > 0 || activeEnemies >= enemyCap) return;

    const playerUnits = this.units.filter((u) => !u.isEnemy && u.hp > 0);
    const pCavalry = playerUnits.filter((u) => u.kind === 'cavalry');
    const pArchers = playerUnits.filter((u) => u.kind === 'archer');
    const pSiege = playerUnits.filter((u) => u.isSiege);
    const playerNearEnemyCamp = playerUnits.some((u) => u.pos.u > 660);
    const enemyHasCp = this.capturePoints.some((c) => c.owner === 'enemy');
    const contestedOrPlayerCp = this.capturePoints.find((c) => c.owner !== 'enemy' && c.lockTimer <= 0);
    const hasActiveEnemyMedic = this.units.some((u) => u.isEnemy && u.kind === 'enemy_medic' && u.hp > 0);

    // 2. Coordinated Push Wave (Iron-Bucket Medic Combo OR Three-Lane Split-Push!)
    if (this.enemyWaveCooldown <= 0 && !playerNearEnemyCamp && activeEnemies <= enemyCap - 5) {
      if (this.enemySupply >= 104) {
        this.enemySupply -= 104;
        this.enemyWaveCooldown = Math.round((this.enemyDesperationTriggered ? 18 : 23) * diff.enemyCooldownMult);
        this.enemyDecisionTimer = 3.0 * diff.enemyCooldownMult;
        const baseU =
          this.stage.terrainArchetype === 'fortress_gate' && !this.outerGateDestroyed
            ? 680
            : enemyHasCp
              ? 660
              : 825;

        if (this.stage.terrainArchetype === 'three_lanes') {
          // 🌊 Three-Lane Split-Push! Heavy decoy North + fast flanking cavalry South!
          this.enemyAiStance = '🌊 聲東擊西';
          const decoyV = 126;
          const raidV = 464;
          const frontKind: UnitKind = pCavalry.length >= 3 ? 'enemy_spear' : 'enemy_shield';
          this.spawnEnemySquad(frontKind, { u: baseU, v: decoyV }, { u: 455, v: decoyV }, 4.5);
          this.spawnEnemySquad('yellow_cavalry', { u: baseU + 20, v: raidV }, { u: 225, v: raidV }, 5.0);
          this.sound.playDrum(78, 0.24, 0.22);
          this.showEventBanner('🌊 敵帥施展【聲東擊西】！北橋重兵牽制、南橋輕騎偷襲我營！', 4.0);
          return;
        }

        // Iron-Bucket Shield + Enemy Medic formation or Double Assault!
        this.enemyAiStance = this.enemyDesperationTriggered ? '🌋 背水總攻' : '🛡 鐵桶軍醫陣';
        const waveV = this.stage.terrainArchetype === 'narrow_pass' ? 300 : 220 + Math.random() * 160;
        const frontKind: UnitKind = pCavalry.length >= 3 ? 'enemy_spear' : 'enemy_shield';
        const supportKind: UnitKind = !hasActiveEnemyMedic ? 'enemy_medic' : pArchers.length >= 3 ? 'yellow_cavalry' : 'yellow_archer';
        this.spawnEnemySquad(frontKind, { u: baseU, v: waveV }, null, 4.5);
        const flankV =
          this.stage.terrainArchetype === 'narrow_pass'
            ? 300
            : waveV < 300
              ? Math.min(460, waveV + 110)
              : Math.max(140, waveV - 110);
        const targetBack = supportKind === 'enemy_medic' ? null : pArchers[0]?.pos ?? (contestedOrPlayerCp ? contestedOrPlayerCp.pos : null);
        this.spawnEnemySquad(supportKind, { u: baseU + 36, v: flankV }, targetBack, 4.5);
        this.sound.playDrum(78, 0.24, 0.22);
        this.showEventBanner(`⚔ 敵軍集結【${UNITS[frontKind].name} ＋ ${UNITS[supportKind].name}】！優先繞後切斷敵醫！`, 3.8);
        return;
      }
      this.enemyDecisionTimer = 1.3;
      return;
    }

    this.enemyDecisionTimer = ((this.enemyDesperationTriggered ? 2.0 : 2.7) + Math.random() * 1.0) * diff.enemyCooldownMult;

    // 3. Reactive Counter-Picking Deployment!
    let pick: UnitKind = 'yellow_turban';
    let orderPos: Vec2 | null = null;
    let announceText: string | null = null;
    let spawnV = this.stage.terrainArchetype === 'narrow_pass' ? 300 : 250 + Math.random() * 100;

    if (playerNearEnemyCamp) {
      this.enemyAiStance = this.enemyDesperationTriggered ? '🌋 背水死守' : '🔥 固守大營';
      pick = pCavalry.length >= 2 ? 'enemy_spear' : Math.random() < 0.45 ? 'enemy_shield' : 'yellow_archer';
      spawnV = 230 + Math.random() * 140;
    } else if (pSiege.length > 0 && Math.random() < 0.68) {
      this.enemyAiStance = '⚠ 攔截攻城車';
      pick = Math.random() < 0.55 ? 'yellow_cavalry' : 'yellow_turban';
      const targetSiege = pSiege[0];
      spawnV = Math.max(120, Math.min(480, targetSiege.pos.v));
      orderPos = { ...targetSiege.pos };
      announceText = `⚠ 敵軍優先攔截【${UNITS[targetSiege.kind].name}】！`;
    } else if (pCavalry.length >= 3) {
      this.enemyAiStance = '🛡 反制騎兵';
      pick = 'enemy_spear';
      const cavTarget = pCavalry[0];
      spawnV = Math.max(125, Math.min(475, cavTarget.pos.v));
      orderPos = { ...cavTarget.pos };
      announceText = '敵帥派【反騎長槍】反制騎兵！';
    } else if (pArchers.length >= 3) {
      if (Math.random() < 0.55) {
        this.enemyAiStance = '🐎 繞後切弓手';
        pick = 'yellow_cavalry';
        const arch = pArchers[0];
        spawnV = arch.pos.v < 300 ? 126 : 464;
        orderPos = { u: Math.max(160, arch.pos.u - 10), v: arch.pos.v };
        announceText = '⚠ 敵軍輕騎側翼繞後突襲弓手！';
      } else {
        this.enemyAiStance = '🛡 重盾抗箭';
        pick = 'enemy_shield';
        spawnV = Math.max(140, Math.min(460, pArchers[0].pos.v));
        announceText = '敵帥派【重盾兵】抵擋箭雨！';
      }
    } else if (contestedOrPlayerCp && Math.random() < 0.55) {
      this.enemyAiStance = '⚑ 反奪糧倉';
      pick = Math.random() < 0.4 ? 'enemy_shield' : Math.random() < 0.7 ? 'yellow_turban' : 'yellow_cavalry';
      spawnV = Math.max(125, Math.min(475, contestedOrPlayerCp.pos.v));
      orderPos = { ...contestedOrPlayerCp.pos };
    } else {
      this.enemyAiStance = this.enemyDesperationTriggered ? '🌋 背水一戰' : '⚔ 全線壓進';
      const pool: UnitKind[] = hasActiveEnemyMedic
        ? ['yellow_turban', 'yellow_archer', 'yellow_cavalry', 'enemy_shield']
        : ['yellow_turban', 'yellow_archer', 'yellow_cavalry', 'enemy_shield', 'enemy_medic'];
      pick = pool[Math.floor(Math.random() * pool.length)];
      if (this.stage.terrainArchetype === 'three_lanes') {
        const lanes = [126, 300, 464];
        spawnV = lanes[Math.floor(Math.random() * lanes.length)];
      } else if (this.stage.terrainArchetype === 'narrow_pass') {
        spawnV = 275 + Math.random() * 50;
      } else {
        const flankRoll = Math.random();
        spawnV =
          flankRoll < 0.3
            ? 135 + Math.random() * 65
            : flankRoll > 0.7
              ? 400 + Math.random() * 65
              : 250 + Math.random() * 100;
      }
    }

    const def = UNITS[pick];
    if (this.enemySupply < def.cost) return;

    this.enemySupply -= def.cost;
    const spawnU =
      this.stage.terrainArchetype === 'fortress_gate' && !this.outerGateDestroyed
        ? 685
        : enemyHasCp && !playerNearEnemyCamp
          ? 655
          : 825;
    this.spawnEnemySquad(pick, { u: spawnU, v: spawnV }, orderPos, this.enemyDesperationTriggered ? 4.0 : 0);
    if (announceText && Math.random() < 0.65) {
      this.addFloatingText({ u: spawnU - 25, v: spawnV - 24 }, announceText, '#fca5a5', 1.08);
    }
  }

  private updateEnemyTactics(dt: number): void {
    // 1. Tick active telegraphs and resolve when countdown hits 0
    for (const tg of this.enemyTelegraphs) {
      tg.remaining -= dt;
      if (tg.remaining <= 0) {
        this.resolveEnemyTactic(tg);
      }
    }
    this.enemyTelegraphs = this.enemyTelegraphs.filter((tg) => tg.remaining > 0);

    // 2. Schedule next smart enemy strategist tactic
    this.enemyTacticCooldown -= dt;
    if (this.enemyTacticCooldown > 0 || this.enemyTelegraphs.length >= 2) return;

    const playerUnits = this.units.filter((u) => !u.isEnemy && u.hp > 0);
    const enemyUnits = this.units.filter((u) => u.isEnemy && u.hp > 0);
    if (playerUnits.length === 0) {
      this.enemyTacticCooldown = 4;
      return;
    }

    // Find densest cluster of player units
    let bestCenter: Vec2 | null = null;
    let bestScore = 0;
    for (const u of playerUnits) {
      let score = 0;
      for (const other of playerUnits) {
        if (dist(u.pos, other.pos) <= 108) {
          score += other.isHero ? 2.4 : 1;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestCenter = { ...u.pos };
      }
    }

    // Choose tactic smartly based on battlefield geometry
    if (bestCenter && bestScore >= 2.8) {
      const pArchersNear = playerUnits.filter((u) => u.kind === 'archer' && dist(u.pos, bestCenter!) <= 115).length;
      const kind: EnemyTacticKind = pArchersNear >= 2 || Math.random() < 0.45 ? 'enemy_volley' : 'enemy_fire';
      this.queueEnemyTelegraph(kind, bestCenter);
      this.enemyTacticCooldown = (this.enemyDesperationTriggered ? 11.5 : 15.5) + Math.random() * 3.5;
    } else if (enemyUnits.length >= 5) {
      // Buff pushing enemy vanguard with War Drum!
      const lead = enemyUnits.reduce((best, cur) => (cur.pos.u < best.pos.u ? cur : best), enemyUnits[0]);
      this.queueEnemyTelegraph('enemy_war_drum', { ...lead.pos });
      this.enemyTacticCooldown = (this.enemyDesperationTriggered ? 12 : 16) + Math.random() * 3;
    } else {
      this.enemyTacticCooldown = 4.5;
    }
  }

  public queueEnemyTelegraph(kind: EnemyTacticKind, pos: Vec2): void {
    const clamped: Vec2 = {
      u: Math.max(150, Math.min(WORLD_LENGTH - 120, pos.u)),
      v: Math.max(95, Math.min(WORLD_WIDTH - 95, pos.v)),
    };
    const spec: Record<EnemyTacticKind, { name: string; radius: number; duration: number; banner: string }> = {
      enemy_fire: {
        name: '敵軍火矢焚陣',
        radius: 102,
        duration: 2.2,
        banner: '⚠ 敵軍智將施放【火矢焚陣】！2.2秒後落下，快拉開紅圈內部隊！',
      },
      enemy_volley: {
        name: '敵軍萬箭齊發',
        radius: 112,
        duration: 2.0,
        banner: '⚠ 敵軍預警【萬箭齊發】！2秒後覆蓋紅圈（盾兵可減傷，快拉走後排）！',
      },
      enemy_war_drum: {
        name: '敵軍戰鼓狂襲',
        radius: 120,
        duration: 1.9,
        banner: '🥁 敵軍擂響【戰鼓狂襲】！即將全軍回血加速（可用冰雨打斷）！',
      },
    };
    const cfg = spec[kind];
    this.enemyTelegraphs.push({
      id: this.nextId++,
      kind,
      name: cfg.name,
      pos: clamped,
      radius: cfg.radius,
      remaining: cfg.duration,
      duration: cfg.duration,
    });
    this.sound.playHorn();
    this.showEventBanner(cfg.banner, 3.2);
  }

  private resolveEnemyTactic(tg: EnemyTacticTelegraph): void {
    const stageMult = this.stage.isFinale ? 1.25 : 1 + (this.stage.stageNumber - 1) * 0.12;
    if (tg.kind === 'enemy_fire') {
      this.sound.playExplosion(true);
      this.screenShake = Math.max(this.screenShake, 7);
      this.effects.push({ id: this.nextId++, kind: 'explosion', pos: { ...tg.pos }, radius: tg.radius, color: '#dc2626', age: 0, duration: 0.55 });
      const dmg = Math.round(78 * stageMult);
      let hits = 0;
      for (const u of this.units) {
        if (!u.isEnemy && u.hp > 0 && dist(u.pos, tg.pos) <= tg.radius) {
          hits++;
          u.burnTimer = Math.max(u.burnTimer, 3.0);
          this.damageUnit(u, u.isHero ? Math.round(dmg * 0.72) : dmg, 'fire');
        }
      }
      // Persistent 3.2s enemy fire zone
      this.zones.push({
        id: this.nextId++,
        tacticId: 'fire',
        team: 'enemy',
        pos: { ...tg.pos },
        radius: tg.radius * 0.88,
        remaining: 3.2,
        duration: 3.2,
        tickTimer: 0.5,
      });
      if (hits <= 1) {
        this.adjustMorale(8);
        this.addFloatingText(tg.pos, '✨ 完美閃避敵方火攻！士氣 +8', '#86efac', 1.2);
      } else {
        this.addFloatingText(tg.pos, `🔥 敵火重創 ${hits} 人！`, '#f87171', 1.2);
      }
    } else if (tg.kind === 'enemy_volley') {
      this.sound.playArrow();
      this.screenShake = Math.max(this.screenShake, 5);
      this.effects.push({ id: this.nextId++, kind: 'enemy_skill', pos: { ...tg.pos }, radius: tg.radius, color: '#ef4444', age: 0, duration: 0.45 });
      const dmg = Math.round(76 * stageMult);
      let hits = 0;
      for (const u of this.units) {
        if (!u.isEnemy && u.hp > 0 && dist(u.pos, tg.pos) <= tg.radius) {
          hits++;
          this.damageUnit(u, u.isHero ? Math.round(dmg * 0.68) : dmg, 'arrow');
        }
      }
      if (hits <= 1) {
        this.adjustMorale(8);
        this.addFloatingText(tg.pos, '✨ 完美避開箭雨！士氣 +8', '#86efac', 1.2);
      } else {
        this.addFloatingText(tg.pos, `🏹 箭雨覆蓋 ${hits} 人！`, '#fca5a5', 1.15);
      }
    } else if (tg.kind === 'enemy_war_drum') {
      this.sound.playDrum(68, 0.3, 0.28);
      this.effects.push({ id: this.nextId++, kind: 'roar', pos: { ...tg.pos }, radius: tg.radius, color: '#f59e0b', age: 0, duration: 0.55 });
      let buffed = 0;
      for (const u of this.units) {
        if (u.isEnemy && u.hp > 0 && dist(u.pos, tg.pos) <= tg.radius) {
          buffed++;
          u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.18));
          u.hasteTimer = Math.max(u.hasteTimer, 6.0);
        }
      }
      if (buffed > 0) {
        this.addFloatingText(tg.pos, `🥁 敵軍狂襲（${buffed}人回血加速）！`, '#fde047', 1.2);
      }
    }
  }

  private triggerEnemyCampDesperation(camp: TowerEntity): void {
    this.enemyDesperationTriggered = true;
    this.enemyCampShieldTimer = 6.0;
    this.enemyAiStance = '🌋 背水一戰';
    this.sound.setBattleIntense(true);
    this.sound.playHorn();
    this.sound.playDrum(64, 0.38, 0.32);
    this.screenShake = Math.max(this.screenShake, 14);
    this.effects.push({ id: this.nextId++, kind: 'roar', pos: { ...camp.pos }, radius: 170, color: '#ef4444', age: 0, duration: 0.85 });
    this.showEventBanner('🌋 敵營血量過半・背水一戰！營門大開，精英援軍全線反撲！', 5.2);
    this.addFloatingText({ u: camp.pos.u - 30, v: camp.pos.v - 48 }, '🌋 背水一戰・鐵門護陣6s！', '#fca5a5', 1.45);

    const playerUnits = this.units.filter((u) => !u.isEnemy && u.hp > 0);
    const pCavalry = playerUnits.filter((u) => u.kind === 'cavalry').length;

    // 1. Burst out counter vanguard + archer support + flanking cavalry raid!
    const frontKind: UnitKind = pCavalry >= 2 ? 'enemy_spear' : 'enemy_shield';
    this.spawnEnemySquad(frontKind, { u: camp.pos.u - 88, v: camp.pos.v }, null, 6.5);
    this.spawnEnemySquad('yellow_archer', { u: camp.pos.u - 64, v: Math.min(480, camp.pos.v + 95) }, null, 6.5);
    const raidV = camp.pos.v > 300 ? 130 : 470;
    this.spawnEnemySquad('yellow_cavalry', { u: camp.pos.u - 95, v: raidV }, { u: 240, v: raidV }, 6.5);

    // 2. Immediately deploy Stage Boss Hero if none alive!
    const activeEnemyHero = this.units.some((u) => u.isEnemy && u.isHero && u.hp > 0);
    if (!activeEnemyHero && this.stage.enemyHeroPool.length > 0) {
      const bossKind = this.stage.enemyHeroPool[this.stage.enemyHeroPool.length - 1];
      this.spawnEnemySquad(bossKind, { u: camp.pos.u - 78, v: camp.pos.v - 30 }, null, 6.5);
      this.addFloatingText({ u: camp.pos.u - 50, v: camp.pos.v - 80 }, `🔥 主將【${UNITS[bossKind].name}】親臨決戰！`, '#fde047', 1.4);
    }

    // 3. Fire retaliatory enemy_fire telegraph onto player siege frontline!
    const besiegers = playerUnits.filter((u) => u.pos.u >= 620);
    if (besiegers.length > 0) {
      const target = besiegers[0];
      this.queueEnemyTelegraph('enemy_fire', { ...target.pos });
    }
    this.emitSnapshot();
  }

  private spawnEnemySquad(kind: UnitKind, center: Vec2, orderPos: Vec2 | null = null, hasteTimer = 0): void {
    const def = UNITS[kind];
    const diff = this.diffConfig;
    const squadId = this.nextSquadId++;
    const offsets = def.formationOffsets.length > 0 ? def.formationOffsets : [{ u: 0, v: 0 }];
    const stageScale = this.stage.isFinale
      ? 1.24 + (this.stage.finaleIndex === 2 ? 0.1 : 0)
      : 1 + (this.stage.stageNumber - 1) * 0.1;

    for (let i = 0; i < def.squadSize; i++) {
      const off = offsets[i % offsets.length];
      const pos = this.clampOutOfObstacles({ u: center.u + off.u, v: center.v + off.v }, def.radius + 4);
      const hp = Math.round(def.maxHp * (def.isHero ? 1 : stageScale) * diff.enemyHpMult);
      const dmg = Math.round(def.damage * (def.isHero ? 1 : stageScale) * diff.enemyDmgMult);
      this.units.push({
        id: this.nextId++,
        squadId,
        kind,
        team: 'enemy',
        isEnemy: true,
        isHero: Boolean(def.isHero),
        isMedic: Boolean(def.isMedic),
        pos,
        formationOffset: { ...off },
        orderPos: orderPos ? { u: orderPos.u + off.u * 0.6, v: orderPos.v + off.v * 0.6 } : null,
        orderTargetUnitId: null,
        orderTargetTowerId: null,
        hp,
        maxHp: hp,
        shieldHp: 0,
        damage: dmg,
        attackRange: def.attackRange,
        attackInterval: def.attackInterval,
        moveSpeed: def.moveSpeed,
        arrowDamageMultiplier: def.arrowDamageMultiplier ?? 1,
        buildingDamageMultiplier: def.buildingDamageMultiplier ?? 1,
        chargeBonusMultiplier: def.chargeBonusMultiplier ?? 1,
        attackTimer: 0.25 + i * 0.06,
        skillTimer: def.isHero ? Math.round(8.5 * diff.enemyCooldownMult) : 0,
        chargeReady: Boolean(def.chargeBonusMultiplier),
        chargeCooldown: 0,
        hitFlash: 0,
        attackAnim: 0,
        hasteTimer,
        slowTimer: 0,
        burnTimer: 0,
        stunTimer: 0,
        chainedTimer: 0,
        invulnTimer: 0,
        tauntTargetId: null,
        tauntTimer: 0,
        facingAngle: Math.PI,
      });
    }
  }

  private updateVisualsOnly(dt: number): void {
    this.screenShake = Math.max(0, this.screenShake - dt * 26);
    for (const fx of this.effects) fx.age += dt;
    this.effects = this.effects.filter((fx) => fx.age < fx.duration);

    for (const ft of this.floatingTexts) {
      ft.age += dt;
      ft.pos.v -= dt * 16;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.age < ft.duration);
  }

  private updateZones(dt: number): void {
    for (const zone of this.zones) {
      zone.remaining -= dt;
      zone.tickTimer -= dt;
      if (zone.moveVelU) {
        zone.pos.u = Math.min(WORLD_LENGTH - 75, zone.pos.u + zone.moveVelU * dt);
      }

      if (zone.tickTimer <= 0) {
        if (zone.tacticId === 'rally') {
          zone.tickTimer = 0.5;
          for (const u of this.units) {
            if (!u.isEnemy && u.hp > 0 && dist(u.pos, zone.pos) <= zone.radius) {
              const heal = Math.min(u.maxHp - u.hp, u.isHero ? 42 : 20);
              if (heal > 0) u.hp += heal;
              u.hasteTimer = Math.max(u.hasteTimer, 1.15);
            }
          }
        } else if (zone.tacticId === 'fire') {
          zone.tickTimer = 0.5;
          const windMult = this.eastWindActive ? 1.35 : 1;
          if (zone.team === 'enemy') {
            for (const u of this.units) {
              if (!u.isEnemy && u.hp > 0 && dist(u.pos, zone.pos) <= zone.radius) {
                u.burnTimer = Math.max(u.burnTimer, 1.2);
                this.damageUnit(u, Math.round(18 * windMult), 'fire');
              }
            }
          } else {
            for (const t of this.towers) {
              if (!t.alive || t.team !== 'enemy') continue;
              if (dist(t.pos, zone.pos) <= zone.radius + (t.kind === 'enemy_camp' ? 36 : 18)) {
                const dmg = Math.round((t.isWood ? 46 : 25) * windMult);
                t.burnTimer = Math.max(t.burnTimer, 1.0);
                this.damageTower(t, dmg, 'fire');
              }
            }
            for (const u of this.units) {
              if (u.isEnemy && u.hp > 0 && dist(u.pos, zone.pos) <= zone.radius) {
                u.burnTimer = Math.max(u.burnTimer, 1.2);
                this.damageUnit(u, Math.round(25 * windMult), 'fire');
              }
            }
            this.tryTriggerChainFireCombo(zone.pos, zone.radius);
          }
        } else if (zone.tacticId === 'thunder') {
          zone.tickTimer = 0.85;
          this.sound.playThunder();
          this.effects.push({ id: this.nextId++, kind: 'lightning', pos: { ...zone.pos }, radius: zone.radius, color: '#38bdf8', age: 0, duration: 0.42 });
          for (const u of this.units) {
            if (u.isEnemy && u.hp > 0 && dist(u.pos, zone.pos) <= zone.radius) {
              u.stunTimer = Math.max(u.stunTimer, 0.75);
              this.damageUnit(u, u.isHero ? 58 : 48, 'skill');
            }
          }
          for (const t of this.towers) {
            if (t.alive && t.team === 'enemy' && dist(t.pos, zone.pos) <= zone.radius + 20) {
              this.damageTower(t, 45, 'skill');
            }
          }
        } else if (zone.tacticId === 'frost') {
          zone.tickTimer = 0.55;
          for (const u of this.units) {
            if (u.isEnemy && u.hp > 0 && dist(u.pos, zone.pos) <= zone.radius) {
              u.slowTimer = Math.max(u.slowTimer, 1.6);
              this.damageUnit(u, 12, 'skill');
            }
          }
        }
      }
    }
    this.zones = this.zones.filter((z) => z.remaining > 0);
  }

  private isInsideZone(pos: Vec2, z: TerrainZone): boolean {
    const du = (pos.u - z.pos.u) / Math.max(1, z.rx);
    const dv = (pos.v - z.pos.v) / Math.max(1, z.ry);
    return du * du + dv * dv <= 1;
  }

  private updateUnits(dt: number): void {
    const highMorale = this.morale >= 80;
    for (const u of this.units) {
      if (u.hp <= 0) continue;

      u.hitFlash = Math.max(0, u.hitFlash - dt * 5);
      u.attackAnim = Math.max(0, u.attackAnim - dt * 5);
      u.hasteTimer = Math.max(0, u.hasteTimer - dt);
      u.slowTimer = Math.max(0, u.slowTimer - dt);
      u.burnTimer = Math.max(0, u.burnTimer - dt);
      u.stunTimer = Math.max(0, u.stunTimer - dt);
      u.chainedTimer = Math.max(0, u.chainedTimer - dt);
      u.invulnTimer = Math.max(0, u.invulnTimer - dt);
      if (u.tauntTimer > 0) {
        u.tauntTimer = Math.max(0, u.tauntTimer - dt);
        if (u.tauntTimer === 0) u.tauntTargetId = null;
      }
      if (u.dashCooldown && u.dashCooldown > 0) {
        const dashRate = this.hasBond('five_tigers_zf') ? 1.33 : 1;
        u.dashCooldown = Math.max(0, u.dashCooldown - dt * dashRate);
      }
      if (u.dashTrail && u.dashTrail.length > 0) {
        for (const ghost of u.dashTrail) ghost.alpha -= dt * 2.2;
        u.dashTrail = u.dashTrail.filter((g) => g.alpha > 0.04);
      }

      // v4.0 Interactive Micro-Terrain evaluation (Forest Stealth, Highland Range, Shallow Mud!)
      let inForest = false;
      let onHighland = false;
      let inShallow = false;
      for (const z of this.terrainZones) {
        if (!this.isInsideZone(u.pos, z)) continue;
        if (z.kind === 'forest') {
          if (z.burningTimer && z.burningTimer > 0) {
            u.burnTimer = Math.max(u.burnTimer, 2.2);
          } else {
            inForest = true;
          }
        } else if (z.kind === 'highland') {
          onHighland = true;
        } else if (z.kind === 'shallow') {
          inShallow = true;
        }
      }
      const isCavKind = u.kind === 'cavalry' || u.kind === 'yellow_cavalry';
      u.onHighland = onHighland && (Boolean(UNITS[u.kind].isRanged) || (u.kind === 'cavalry' && u.branch === 'b'));
      u.inShallow = inShallow && isCavKind;
      if (u.inShallow && u.chargeReady) {
        u.chargeReady = false;
      }
      if (inForest && !u.isSiege && u.burnTimer <= 0 && u.attackAnim <= 0.1) {
        const revealedByClose = this.units.some((o) => o.hp > 0 && o.team !== u.team && dist(u.pos, o.pos) <= 64);
        u.stealthed = !revealedByClose;
        if (u.stealthed) u.ambushReady = true;
      } else {
        u.stealthed = false;
      }

      // Cavalry Charge Recharge Decree!
      if (!u.isEnemy && u.kind === 'cavalry' && !u.chargeReady && !u.inShallow && u.branch !== 'b' && this.hasDecree('cav_recharge')) {
        u.chargeCooldown -= dt;
        if (u.chargeCooldown <= 0) {
          u.chargeReady = true;
          this.addFloatingText(u.pos, '⚡ 衝鋒就緒', '#fde047', 0.9);
        }
      }

      if (u.stunTimer > 0) continue;

      const moraleSpeed = !u.isEnemy && highMorale ? 1.12 : 1;
      const moraleAtk = !u.isEnemy && highMorale ? 1.16 : 1;
      const shallowMult = u.inShallow ? 0.55 : 1;
      const speedMult = (u.hasteTimer > 0 ? 1.32 : 1) * (u.slowTimer > 0 ? 0.5 : 1) * moraleSpeed * shallowMult;
      const atkRateMult = (u.hasteTimer > 0 ? 1.38 : 1) * moraleAtk;
      u.attackTimer = Math.max(0, u.attackTimer - dt * atkRateMult);

      // Lock active 1v1 Duel participants inside the Golden Duel Ring!
      if (this.activeDuel && (u.id === this.activeDuel.playerHeroId || u.id === this.activeDuel.enemyHeroId)) {
        const oppId = u.id === this.activeDuel.playerHeroId ? this.activeDuel.enemyHeroId : this.activeDuel.playerHeroId;
        const opp = this.units.find((x) => x.id === oppId && x.hp > 0);
        if (opp) {
          this.engageUnit(u, opp, u.moveSpeed * speedMult, dt);
        }
        continue;
      }

      if (u.isEnemy && u.isHero) {
        u.skillTimer = Math.max(0, u.skillTimer - dt);
        if (u.skillTimer <= 0) {
          this.tryEnemyHeroSkill(u);
        }
      }

      this.stepOpenFieldUnit(u, u.moveSpeed * speedMult, dt);
    }
  }

  private tryEnemyHeroSkill(hero: UnitEntity): void {
    const nearbyPlayers = this.units.filter((p) => !p.isEnemy && p.hp > 0 && dist(hero.pos, p.pos) <= 145);
    if (nearbyPlayers.length < 2 && !nearbyPlayers.some((p) => p.isHero)) return;

    const def = UNITS[hero.kind];
    hero.skillTimer = 13.0;
    const isGrandBoss = hero.kind === 'enemy_lvbu' || hero.kind === 'enemy_caocao' || hero.kind === 'chengyuanzhi';
    const radius = isGrandBoss ? 168 : 135;
    const dmg = hero.kind === 'enemy_lvbu' ? 85 : isGrandBoss ? 68 : 58;

    this.effects.push({
      id: this.nextId++,
      kind: 'enemy_skill',
      pos: { ...hero.pos },
      radius,
      color: hero.kind === 'enemy_lvbu' ? '#facc15' : '#ef4444',
      age: 0,
      duration: 0.65,
    });
    this.addFloatingText({ u: hero.pos.u, v: hero.pos.v - 28 }, `${def.name}・無雙猛襲！`, '#fca5a5', 1.25);
    this.sound.playHorn();
    this.screenShake = Math.max(this.screenShake, 7);

    for (const p of this.units) {
      if (p.isEnemy || p.hp <= 0) continue;
      if (dist(hero.pos, p.pos) <= radius) {
        this.damageUnit(p, dmg, 'skill');
      }
    }
    if (isGrandBoss) {
      for (const ally of this.units) {
        if (!ally.isEnemy || ally.hp <= 0) continue;
        if (dist(hero.pos, ally.pos) <= radius) {
          ally.hasteTimer = Math.max(ally.hasteTimer, 4.5);
        }
      }
    }
  }

  private stepOpenFieldUnit(u: UnitEntity, speed: number, dt: number): void {
    const def = UNITS[u.kind];
    const opposingTeam: TeamSide = u.team === 'player' ? 'enemy' : 'player';

    // 0a. Zhang Fei Taunt override (forces enemy units to attack the taunting Hero!)
    if (u.isEnemy && u.tauntTargetId !== null && u.tauntTimer > 0) {
      const taunter = this.units.find((x) => x.id === u.tauntTargetId && x.hp > 0);
      if (taunter) {
        this.engageUnit(u, taunter, speed, dt);
        return;
      }
      u.tauntTargetId = null;
    }

    // 0b. Battering Ram (衝城車) ignores soldiers and rolls straight for enemy barricades/towers/camp!
    if (u.kind === 'ram') {
      let bestTower: TowerEntity | null = null;
      let bestDist = Infinity;
      for (const t of this.towers) {
        if (!t.alive || t.team !== 'enemy') continue;
        const d = dist(u.pos, t.pos) - (t.kind === 'barricade' ? 60 : 0);
        if (d < bestDist) {
          bestDist = d;
          bestTower = t;
        }
      }
      if (bestTower) {
        const tRadius = bestTower.kind === 'enemy_camp' ? 44 : 26;
        if (dist(u.pos, bestTower.pos) <= u.attackRange + tRadius) {
          u.facingAngle = Math.atan2(bestTower.pos.v - u.pos.v, bestTower.pos.u - u.pos.u);
          if (u.attackTimer <= 0) this.performAttackOnTower(u, bestTower);
        } else {
          this.moveTowards(u, bestTower.pos, speed, dt);
        }
      }
      return;
    }

    // 0c. Active Hero Tactical Stances ('hold' / 'escort' / 'assault')
    if (!u.isEnemy && u.isHero && u.heroStance === 'hold') {
      if (u.orderPos && dist(u.pos, u.orderPos) > 18) {
        this.moveTowards(u, u.orderPos, speed, dt);
        return;
      }
      const closeThreat = this.findNearestOpposingUnit(u, 78);
      if (closeThreat) {
        this.engageUnit(u, closeThreat, speed, dt);
      }
      return;
    }

    if (!u.isEnemy && u.isHero && u.heroStance === 'escort' && !u.orderPos) {
      const escortTarget =
        this.units.find((x) => !x.isEnemy && x.isSiege && x.hp > 0) ??
        this.towers.find((t) => t.alive && t.team === 'player' && Boolean(t.padId));
      if (escortTarget) {
        const threat = this.findNearestOpposingUnit(u, 135);
        if (threat && dist(threat.pos, escortTarget.pos) <= 155) {
          this.engageUnit(u, threat, speed, dt);
          return;
        }
        const guardPos = { u: escortTarget.pos.u + 26, v: escortTarget.pos.v + 12 };
        if (dist(u.pos, guardPos) > 34) {
          this.moveTowards(u, guardPos, speed, dt);
        }
        return;
      }
    }

    if (u.orderPos) {
      const d = dist(u.pos, u.orderPos);
      if (d <= 22) {
        u.orderPos = null;
      } else {
        if (u.isEnemy) {
          const interceptor = this.findNearestOpposingUnit(u, 58);
          if (interceptor) {
            u.orderPos = null;
          } else {
            this.moveTowards(u, u.orderPos, speed, dt);
            return;
          }
        } else if (!u.isHero && def.isRanged) {
          const closeEnemy = this.findNearestOpposingUnit(u, u.attackRange);
          if (closeEnemy) {
            u.orderPos = null;
          } else {
            this.moveTowards(u, u.orderPos, speed, dt);
            return;
          }
        } else {
          this.moveTowards(u, u.orderPos, speed, dt);
          return;
        }
      }
    }

    if (u.orderTargetUnitId !== null) {
      const target = this.units.find((x) => x.id === u.orderTargetUnitId && x.hp > 0);
      if (!target) {
        u.orderTargetUnitId = null;
      } else {
        const reach = u.attackRange + UNITS[target.kind].radius;
        if (dist(u.pos, target.pos) <= reach) {
          u.facingAngle = Math.atan2(target.pos.v - u.pos.v, target.pos.u - u.pos.u);
          if (u.attackTimer <= 0) this.performAttackOnUnit(u, target);
        } else {
          this.moveTowards(u, target.pos, speed, dt);
        }
        return;
      }
    }

    if (u.orderTargetTowerId !== null) {
      const tower = this.towers.find((t) => t.id === u.orderTargetTowerId && t.alive);
      if (!tower) {
        u.orderTargetTowerId = null;
      } else {
        const closeEnemy = this.findNearestOpposingUnit(u, u.isHero ? 75 : 90);
        if (closeEnemy && tower.kind === 'enemy_camp' && dist(u.pos, tower.pos) > 130) {
          this.engageUnit(u, closeEnemy, speed, dt);
          return;
        }
        const tRadius = tower.kind === 'enemy_camp' || tower.kind === 'player_camp' ? 42 : 24;
        if (dist(u.pos, tower.pos) <= u.attackRange + tRadius) {
          u.facingAngle = Math.atan2(tower.pos.v - u.pos.v, tower.pos.u - u.pos.u);
          if (u.attackTimer <= 0) this.performAttackOnTower(u, tower);
        } else {
          this.moveTowards(u, tower.pos, speed, dt);
        }
        return;
      }
    }

    // Check nearby neutral Supply Wagon for player troops!
    if (!u.isEnemy && this.supplyWagons.length > 0) {
      const wagon = this.supplyWagons[0];
      if (dist(u.pos, wagon.pos) <= 135) {
        this.moveTowards(u, wagon.pos, speed, dt);
        return;
      }
    }

    const aggroRange = def.isRanged ? u.attackRange + 35 : 165;
    const nearestUnit = this.findNearestOpposingUnit(u, aggroRange);
    if (nearestUnit) {
      this.engageUnit(u, nearestUnit, speed, dt);
      return;
    }

    let nearestTower: TowerEntity | null = null;
    let bestTDist = def.isRanged ? u.attackRange + 30 : 165;
    for (const t of this.towers) {
      if (!t.alive || t.team !== opposingTeam) continue;
      const tRadius = t.kind === 'enemy_camp' || t.kind === 'player_camp' ? 42 : 24;
      const d = dist(u.pos, t.pos) - tRadius;
      if (d < bestTDist) {
        bestTDist = d;
        nearestTower = t;
      }
    }

    if (nearestTower) {
      const tRadius = nearestTower.kind === 'enemy_camp' || nearestTower.kind === 'player_camp' ? 42 : 24;
      if (dist(u.pos, nearestTower.pos) <= u.attackRange + tRadius) {
        u.facingAngle = Math.atan2(nearestTower.pos.v - u.pos.v, nearestTower.pos.u - u.pos.u);
        if (u.attackTimer <= 0) this.performAttackOnTower(u, nearestTower);
      } else {
        this.moveTowards(u, nearestTower.pos, speed, dt);
      }
      return;
    }

    // Contest nearest unowned, unlocked Capture Point!
    let bestCp: CapturePointState | null = null;
    let bestCpDist = Infinity;
    for (const cp of this.capturePoints) {
      if (cp.owner === u.team || cp.lockTimer > 0) continue;
      const validSide = (u.team === 'player' && u.pos.u < cp.pos.u + 95) || (u.team === 'enemy' && u.pos.u > cp.pos.u - 95);
      if (!validSide) continue;
      const d = dist(u.pos, cp.pos);
      if (d < bestCpDist) {
        bestCpDist = d;
        bestCp = cp;
      }
    }

    if (bestCp) {
      const dest: Vec2 = {
        u: bestCp.pos.u + u.formationOffset.u * 0.7,
        v: bestCp.pos.v + u.formationOffset.v * 0.7,
      };
      if (dist(u.pos, dest) > 20) {
        this.moveTowards(u, dest, speed, dt);
      }
      return;
    }

    const goalPos = u.team === 'player' ? this.stage.enemyCampPos : this.stage.playerCampPos;
    this.moveTowards(u, goalPos, speed, dt);
  }

  private findNearestOpposingUnit(u: UnitEntity, maxRange: number): UnitEntity | null {
    let best: UnitEntity | null = null;
    let bestD = maxRange;
    for (const other of this.units) {
      if (other.hp <= 0 || other.team === u.team) continue;
      // Don't target units locked in a 1v1 Duel!
      if (this.activeDuel && (other.id === this.activeDuel.playerHeroId || other.id === this.activeDuel.enemyHeroId)) {
        if (u.id !== this.activeDuel.playerHeroId && u.id !== this.activeDuel.enemyHeroId) continue;
      }
      const d = dist(u.pos, other.pos);
      // Forest Stealth hides units from ranged/distant enemies until within 64 units!
      if (other.stealthed && d > 64) continue;
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    return best;
  }

  private engageUnit(u: UnitEntity, target: UnitEntity, speed: number, dt: number): void {
    const highlandRangeMult = u.onHighland ? 1.25 : 1;
    const reach = u.attackRange * highlandRangeMult + UNITS[target.kind].radius;
    if (dist(u.pos, target.pos) <= reach) {
      u.facingAngle = Math.atan2(target.pos.v - u.pos.v, target.pos.u - u.pos.u);
      if (u.attackTimer <= 0) this.performAttackOnUnit(u, target);
    } else {
      this.moveTowards(u, target.pos, speed, dt);
    }
  }

  private performAttackOnUnit(u: UnitEntity, target: UnitEntity): void {
    const def = UNITS[u.kind];
    u.attackTimer = u.attackInterval;
    u.attackAnim = 1;
    u.stealthed = false;

    const isHorseArcher = !u.isEnemy && u.kind === 'cavalry' && u.branch === 'b';
    const isRangedAttacker = Boolean(def.isRanged) || isHorseArcher;

    // Forest Ambush First-Strike 2.0× Crit!
    let ambushMult = 1;
    if (u.ambushReady) {
      u.ambushReady = false;
      ambushMult = 2.0;
      this.addFloatingText({ u: target.pos.u, v: target.pos.v - 22 }, '🌲 伏兵暴擊 ×2！', '#4ade80', 1.15);
    }

    if (isRangedAttacker) {
      this.sound.playArrow();
      const isFireArrow =
        !u.isEnemy && u.kind === 'archer' && (this.hasDecree('fire_arrows') || u.branch === 'b');
      const shots = u.kind === 'siege_tower' ? 2 : 1;
      const highlandMult = u.onHighland ? 1.22 : 1;
      const finalDmg = Math.round(u.damage * highlandMult * ambushMult);
      // Fire arrows ignite any forest the target stands in!
      if (isFireArrow) {
        for (const z of this.terrainZones) {
          if (z.kind === 'forest' && this.isInsideZone(target.pos, z)) {
            z.burningTimer = Math.max(z.burningTimer ?? 0, 7.5);
          }
        }
      }
      for (let s = 0; s < shots; s++) {
        this.projectiles.push({
          id: this.nextId++,
          team: u.team,
          from: { u: u.pos.u, v: u.pos.v + (s === 0 ? -4 : 4) },
          pos: { ...u.pos },
          targetPos: { ...target.pos },
          targetUnitId: target.id,
          progress: 0,
          duration: Math.max(0.2, dist(u.pos, target.pos) / 340 + s * 0.05),
          arcHeight: u.kind === 'siege_tower' ? 28 : 18,
          damage: finalDmg,
          damageType: isFireArrow ? 'fire' : 'arrow',
          splashRadius: 0,
          kind: u.team === 'player' ? 'player_arrow' : 'arrow',
          isFireArrow,
        });
      }
      return;
    }

    if (!u.isEnemy && u.isHero) {
      const rageGain = this.hasBond('jiangdong_twin') ? 12 : 9;
      u.heroRage = Math.min(100, (u.heroRage ?? 0) + rageGain);
    }

    let dmg = u.damage * ambushMult;
    if (!u.isEnemy && this.morale >= 80) dmg *= 1.16;

    // Hard Counter: Spear vs Cavalry (Branch A 青州破騎槍 = 2.25× + Slow!)
    if (u.kind === 'spear' && (target.kind === 'cavalry' || target.kind === 'yellow_cavalry')) {
      const antiCavMult = u.branch === 'a' ? 2.25 : this.loadout.troopElites.spear ? 1.85 : 1.5;
      dmg *= antiCavMult;
      if (u.branch === 'a') target.slowTimer = Math.max(target.slowTimer, 1.5);
      if (Math.random() < 0.45) {
        this.addFloatingText(target.pos, `🔱 克騎 ×${antiCavMult.toFixed(1)}！`, '#38bdf8', 0.98);
      }
    }
    if (u.kind === 'enemy_spear' && target.kind === 'cavalry') {
      dmg *= 1.75;
      if (Math.random() < 0.35) {
        this.addFloatingText(target.pos, '反騎克制！', '#f87171', 0.95);
      }
    }
    if (u.chargeReady && u.chargeBonusMultiplier > 1) {
      dmg *= u.chargeBonusMultiplier;
      u.chargeReady = false;
      u.chargeCooldown = 10.0;
      if (!u.isEnemy && u.kind === 'cavalry' && u.branch === 'a') {
        target.stunTimer = Math.max(target.stunTimer, 0.85);
        this.addFloatingText(target.pos, '🐎 鐵騎震暈衝鋒！', '#fde047', 1.08);
      } else {
        this.addFloatingText(target.pos, '衝鋒！', '#fde047', 1.0);
      }
    }

    // Taoyuan Bond: Guan Yu & Zhang Fei take 20% reduced damage!
    if (
      !target.isEnemy &&
      this.hasBond('taoyuan') &&
      (target.kind === 'guanyu' || target.kind === 'zhangfei')
    ) {
      dmg *= 0.8;
    }

    if (u.isHero || Math.random() < 0.35) this.sound.playClash();
    this.effects.push({
      id: this.nextId++,
      kind: 'melee_spark',
      pos: { u: (u.pos.u + target.pos.u) * 0.5, v: (u.pos.v + target.pos.v) * 0.5 },
      radius: u.isHero ? 26 : 14,
      color: u.isHero ? def.accentColor : '#fef9c3',
      age: 0,
      duration: 0.22,
      angle: u.facingAngle,
    });

    this.damageUnit(target, dmg, 'melee');

    // Shield Reflection: Branch A (陷陣重盾 24%) + Shield Thorns Decree (40%)!
    if (!target.isEnemy && target.kind === 'shield' && u.isEnemy) {
      let reflectPct = 0;
      if (target.branch === 'a') reflectPct += 0.24;
      if (this.hasDecree('shield_thorns')) reflectPct += 0.4;
      if (reflectPct > 0) {
        this.damageUnit(u, Math.round(dmg * reflectPct), 'skill', true);
      }
    }

    // Cleave Splash: Hero cleave OR Branch B Spear (大戟破陣士 44 radius cleave!)
    const cleaveR = def.cleaveRadius ?? (!u.isEnemy && u.kind === 'spear' && u.branch === 'b' ? 44 : 0);
    if (cleaveR > 0) {
      for (const other of this.units) {
        if (other.team === u.team || other.id === target.id || other.hp <= 0) continue;
        if (dist(target.pos, other.pos) <= cleaveR) {
          this.damageUnit(other, dmg * (u.isHero ? 0.65 : 0.55), 'melee');
        }
      }
    }
  }

  private performAttackOnTower(u: UnitEntity, tower: TowerEntity): void {
    const def = UNITS[u.kind];
    u.attackTimer = u.attackInterval;
    u.attackAnim = 1;
    u.stealthed = false;

    let dmg = u.damage * u.buildingDamageMultiplier;
    if (!u.isEnemy && this.morale >= 80) dmg *= 1.14;
    // Battering Ram smashes Fortress Outer Gates for massive bonus siege damage!
    if (u.kind === 'ram' && tower.kind === 'outer_gate') {
      dmg *= 2.1;
    }

    const isHorseArcher = !u.isEnemy && u.kind === 'cavalry' && u.branch === 'b';
    if (def.isRanged || isHorseArcher) {
      this.sound.playArrow();
      const isFireArrow =
        !u.isEnemy && u.kind === 'archer' && (this.hasDecree('fire_arrows') || u.branch === 'b');
      this.projectiles.push({
        id: this.nextId++,
        team: u.team,
        from: { ...u.pos },
        pos: { ...u.pos },
        targetPos: { ...tower.pos },
        targetTowerId: tower.id,
        progress: 0,
        duration: Math.max(0.2, dist(u.pos, tower.pos) / 340),
        arcHeight: 22,
        damage: dmg * (isFireArrow && tower.isWood ? 1.35 : 1),
        damageType: isFireArrow ? 'fire' : 'arrow',
        splashRadius: 0,
        kind: u.team === 'player' ? 'player_arrow' : 'arrow',
        isFireArrow,
      });
      return;
    }

    if (u.chargeReady && u.chargeBonusMultiplier > 1) {
      dmg *= u.chargeBonusMultiplier;
      u.chargeReady = false;
      u.chargeCooldown = 10.0;
      this.addFloatingText(tower.pos, '衝鋒破陣！', '#fde047', 1.0);
    }

    if (!u.isEnemy && u.isHero) {
      u.heroRage = Math.min(100, (u.heroRage ?? 0) + 8);
    }

    if (u.kind === 'ram') {
      this.sound.playDrum(58, 0.28, 0.28);
      this.screenShake = Math.max(this.screenShake, 7);
      this.effects.push({
        id: this.nextId++,
        kind: 'ram_impact',
        pos: { u: (u.pos.u + tower.pos.u) * 0.5, v: (u.pos.v + tower.pos.v) * 0.5 },
        radius: 44,
        color: '#fbbf24',
        age: 0,
        duration: 0.42,
      });
      this.addFloatingText(tower.pos, `💥 衝城重擊 -${Math.round(dmg)}！`, '#fde047', 1.18);
      this.damageTower(tower, dmg, 'siege');
      return;
    }

    this.effects.push({
      id: this.nextId++,
      kind: 'melee_spark',
      pos: { u: (u.pos.u + tower.pos.u) * 0.5, v: (u.pos.v + tower.pos.v) * 0.5 },
      radius: u.isHero ? 26 : 16,
      color: '#fde047',
      age: 0,
      duration: 0.24,
      angle: u.facingAngle,
    });

    this.damageTower(tower, dmg, 'melee');
  }

  private applyUnitSeparationAndObstacles(dt: number): void {
    const n = this.units.length;
    for (let i = 0; i < n; i++) {
      const a = this.units[i];
      if (a.hp <= 0) continue;
      const ra = UNITS[a.kind].radius;

      for (let j = i + 1; j < n; j++) {
        const b = this.units[j];
        if (b.hp <= 0) continue;
        const minD = (ra + UNITS[b.kind].radius) * (a.team === b.team ? 0.95 : 0.85);
        const du = b.pos.u - a.pos.u;
        const dv = b.pos.v - a.pos.v;
        const d = Math.hypot(du, dv);
        if (d > 0.01 && d < minD) {
          const push = Math.min(38 * dt, (minD - d) * 0.45);
          const nx = du / d;
          const ny = dv / d;
          a.pos.u -= nx * push;
          a.pos.v -= ny * push;
          b.pos.u += nx * push;
          b.pos.v += ny * push;
        }
      }

      for (const obs of this.stage.obstacles) {
        const du = a.pos.u - obs.pos.u;
        const dv = a.pos.v - obs.pos.v;
        const d = Math.hypot(du, dv);
        const minD = obs.radius + ra + 2;
        if (d < minD) {
          const ang = d < 0.01 ? 0 : Math.atan2(dv, du);
          a.pos.u = obs.pos.u + Math.cos(ang) * minD;
          a.pos.v = obs.pos.v + Math.sin(ang) * minD;
        }
      }

      a.pos.u = Math.max(45, Math.min(WORLD_LENGTH - 45, a.pos.u));
      a.pos.v = Math.max(32, Math.min(WORLD_WIDTH - 32, a.pos.v));
    }
  }

  private updateTowers(dt: number): void {
    for (const t of this.towers) {
      if (!t.alive) continue;
      t.hitFlash = Math.max(0, t.hitFlash - dt * 5);
      t.stunTimer = Math.max(0, t.stunTimer - dt);
      t.burnTimer = Math.max(0, t.burnTimer - dt);
      t.fireAnim = Math.max(0, t.fireAnim - dt * 4);
      if (t.stunTimer > 0) continue;

      // 1. Forward Barracks (前線兵營): periodically spawns free reinforcements!
      if (t.kind === 'outpost_barracks' && t.team === 'player') {
        t.spawnTimer = (t.spawnTimer ?? 12) - dt;
        if (t.spawnTimer <= 0) {
          const isLv2 = t.level === 2;
          t.spawnTimer = isLv2 ? 11.0 : 13.0;
          const troopKind: UnitKind = Math.random() < 0.5 ? 'shield' : 'spear';
          this.spawnFreePlayerSquad(troopKind, { u: t.pos.u + 26, v: t.pos.v }, isLv2 ? 3 : 2);
          this.addFloatingText({ u: t.pos.u, v: t.pos.v - 24 }, isLv2 ? '⛺ 精銳援軍 ×3！' : '⛺ 兵營出兵 ×2！', '#7dd3fc', 1.0);
        }
        continue;
      }

      // 2. Medic Tent (軍醫大帳): heals nearby friendly units, heroes & siege engines + cleanses burn!
      if (t.kind === 'outpost_medic' && t.team === 'player') {
        t.healTimer = (t.healTimer ?? 1.2) - dt;
        if (t.healTimer <= 0) {
          t.healTimer = 1.2;
          const isLv2 = t.level === 2;
          const healRadius = isLv2 ? 195 : 165;
          let healedAny = false;
          for (const u of this.units) {
            if (u.isEnemy || u.hp <= 0) continue;
            if (dist(t.pos, u.pos) <= healRadius) {
              if (u.burnTimer > 0) u.burnTimer = 0;
              if (u.hp < u.maxHp) {
                const amt = u.isHero || u.isSiege ? (isLv2 ? 62 : 34) : isLv2 ? 36 : 22;
                u.hp = Math.min(u.maxHp, u.hp + amt);
                healedAny = true;
              }
              if (isLv2) u.hasteTimer = Math.max(u.hasteTimer, 1.8);
            }
          }
          if (healedAny) {
            this.effects.push({ id: this.nextId++, kind: 'heal', pos: { ...t.pos }, radius: healRadius * 0.72, color: '#4ade80', age: 0, duration: 0.45 });
          }
        }
        continue;
      }

      if (t.damage <= 0) continue;
      t.attackTimer -= dt;
      if (t.attackTimer > 0) continue;

      // 3. Player Siege Catapult prioritizes enemy towers/barricades/camp in range!
      if (t.kind === 'catapult' && t.team === 'player') {
        let siegeTargetPos: Vec2 | null = null;
        let bestTDist = t.attackRange;
        for (const et of this.towers) {
          if (!et.alive || et.team !== 'enemy') continue;
          const d = dist(t.pos, et.pos);
          if (d <= bestTDist) {
            bestTDist = d;
            siegeTargetPos = { ...et.pos };
          }
        }
        if (!siegeTargetPos) {
          let bestU: UnitEntity | null = null;
          let bestUD = t.attackRange;
          for (const u of this.units) {
            if (u.hp <= 0 || !u.isEnemy) continue;
            const d = dist(t.pos, u.pos);
            if (d <= bestUD) {
              bestUD = d;
              bestU = u;
            }
          }
          if (bestU) siegeTargetPos = { ...bestU.pos };
        }
        if (!siegeTargetPos) continue;
        t.attackTimer = t.attackInterval;
        t.fireAnim = 1;
        this.sound.playDrum(72, 0.18, 0.16);
        this.projectiles.push({
          id: this.nextId++,
          team: 'player',
          from: { ...t.pos },
          pos: { ...t.pos },
          targetPos: siegeTargetPos,
          progress: 0,
          duration: 1.0,
          arcHeight: 78,
          damage: t.damage,
          damageType: 'siege',
          splashRadius: t.splashRadius,
          kind: 'boulder',
        });
        continue;
      }

      let target: UnitEntity | null = null;
      let bestDist = t.attackRange;
      for (const u of this.units) {
        if (u.hp <= 0 || u.team === t.team) continue;
        const d = dist(t.pos, u.pos);
        if (d <= bestDist) {
          bestDist = d;
          target = u;
        }
      }

      if (!target) continue;
      t.attackTimer = t.attackInterval;
      t.fireAnim = 1;

      if (t.kind === 'catapult') {
        this.sound.playDrum(72, 0.16, 0.14);
        this.projectiles.push({
          id: this.nextId++,
          team: t.team,
          from: { ...t.pos },
          pos: { ...t.pos },
          targetPos: { ...target.pos },
          progress: 0,
          duration: 1.05,
          arcHeight: 72,
          damage: t.damage,
          damageType: 'siege',
          splashRadius: t.splashRadius,
          kind: 'boulder',
        });
      } else {
        this.sound.playArrow();
        const isLv2PlayerArrow = t.team === 'player' && t.kind === 'arrow_tower' && t.level === 2;
        const shots = isLv2PlayerArrow ? 2 : 1;
        for (let s = 0; s < shots; s++) {
          this.projectiles.push({
            id: this.nextId++,
            team: t.team,
            from: { u: t.pos.u, v: t.pos.v + (s === 0 ? -3 : 3) },
            pos: { ...t.pos },
            targetPos: { ...target.pos },
            targetUnitId: target.id,
            progress: 0,
            duration: Math.max(0.22, bestDist / 330 + s * 0.05),
            arcHeight: 24,
            damage: t.damage,
            damageType: isLv2PlayerArrow ? 'fire' : 'arrow',
            splashRadius: 0,
            kind: t.team === 'player' ? 'player_arrow' : 'arrow',
            isFireArrow: isLv2PlayerArrow,
          });
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (p.kind !== 'boulder' && p.targetUnitId !== undefined) {
        const target = this.units.find((u) => u.id === p.targetUnitId && u.hp > 0);
        if (target) p.targetPos = { ...target.pos };
      }

      p.progress += dt / p.duration;
      const t = Math.min(1, p.progress);
      p.pos = {
        u: p.from.u + (p.targetPos.u - p.from.u) * t,
        v: p.from.v + (p.targetPos.v - p.from.v) * t,
      };

      if (p.progress >= 1) {
        if (p.kind === 'boulder') {
          this.sound.playExplosion(false);
          this.screenShake = Math.max(this.screenShake, 4);
          this.effects.push({ id: this.nextId++, kind: 'explosion', pos: { ...p.targetPos }, radius: p.splashRadius, color: '#f59e0b', age: 0, duration: 0.38 });
          for (const u of this.units) {
            if (u.team === p.team || u.hp <= 0) continue;
            if (dist(u.pos, p.targetPos) <= p.splashRadius) {
              this.damageUnit(u, p.damage, 'siege');
            }
          }
          if (p.team === 'player') {
            for (const tw of this.towers) {
              if (!tw.alive || tw.team !== 'enemy') continue;
              if (dist(tw.pos, p.targetPos) <= p.splashRadius + (tw.kind === 'enemy_camp' ? 38 : 22)) {
                this.damageTower(tw, Math.round(p.damage * 1.85), 'siege');
              }
            }
          }
        } else if (p.targetTowerId) {
          const tower = this.towers.find((tw) => tw.id === p.targetTowerId && tw.alive);
          if (tower) {
            if (p.isFireArrow) tower.burnTimer = Math.max(tower.burnTimer, 2.0);
            this.damageTower(tower, p.damage, p.damageType);
          }
        } else if (p.targetUnitId) {
          const target = this.units.find((u) => u.id === p.targetUnitId && u.hp > 0);
          if (target) {
            if (p.isFireArrow) {
              target.burnTimer = Math.max(target.burnTimer, 3.0);
              if (target.chainedTimer > 0) this.tryTriggerChainFireCombo(target.pos, 32);
            }
            this.damageUnit(target, p.damage, p.damageType);
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.progress < 1);
  }

  private damageUnit(unit: UnitEntity, rawAmount: number, type: DamageType, suppressChain = false): void {
    if (unit.hp <= 0) return;
    // Invulnerability frames during Hero Dash / Ult!
    if (unit.invulnTimer > 0) {
      if (unit.isHero && Math.random() < 0.45) {
        this.addFloatingText({ u: unit.pos.u, v: unit.pos.v - 20 }, '閃避！', '#7dd3fc', 0.95);
      }
      return;
    }

    const def = UNITS[unit.kind];
    let amount = rawAmount;
    if (type === 'arrow') {
      amount *= unit.arrowDamageMultiplier;
      // Nearby friendly Mobile Siege Tower provides 22% arrow cover!
      if (!unit.isEnemy && !unit.isSiege) {
        const covered = this.units.some(
          (s) => !s.isEnemy && s.kind === 'siege_tower' && s.hp > 0 && dist(s.pos, unit.pos) <= 105
        );
        if (covered) amount *= 0.78;
      }
    }
    let finalDmg = Math.max(1, Math.round(amount));

    // Absorb damage via Shield HP first (Zhang Fei Iron Shield!)
    if (unit.shieldHp > 0) {
      const absorbed = Math.min(unit.shieldHp, finalDmg);
      unit.shieldHp -= absorbed;
      finalDmg -= absorbed;
    }
    if (finalDmg > 0) {
      unit.hp -= finalDmg;
      if (!unit.isEnemy && unit.isHero) {
        unit.heroRage = Math.min(100, (unit.heroRage ?? 0) + 4);
      }
    }
    unit.hitFlash = 1;

    // Pang Tong Iron Chain damage sharing (40% splashed to all other chained enemies!)
    if (!suppressChain && unit.isEnemy && unit.chainedTimer > 0 && finalDmg >= 8) {
      const shareDmg = Math.max(3, Math.round(finalDmg * 0.4));
      for (const other of this.units) {
        if (other.id !== unit.id && other.isEnemy && other.hp > 0 && other.chainedTimer > 0) {
          this.damageUnit(other, shareDmg, type, true);
        }
      }
    }

    if (unit.hp <= 0) {
      if (unit.isEnemy) {
        this.stats.enemyKilled++;
        if (unit.isHero) {
          this.stats.enemyHeroesDefeated++;
          this.supply = Math.min(this.maxSupply, this.supply + 75);
          this.adjustMorale(28);
          this.screenShake = Math.max(this.screenShake, 9);
          this.sound.playExplosion(true);
          this.addFloatingText(unit.pos, `斬殺敵將${def.name}！+75軍糧`, '#fde047', 1.35);
          if (this.decreesOfferedCount < 3) {
            this.offerDecreeChoices(`斬殺敵將【${def.name}】！軍師獻上強化軍令`);
          }
        } else {
          this.supply = Math.min(this.maxSupply, this.supply + 6);
        }
      } else {
        this.stats.lostCount++;
        if (unit.isHero) {
          this.adjustMorale(-15);
          this.addFloatingText(unit.pos, `${def.name}負傷暫退！`, '#f87171', 1.2);
          this.unitCooldowns[unit.kind] = 16;
        }
      }

      this.effects.push({
        id: this.nextId++,
        kind: 'dust',
        pos: { ...unit.pos },
        radius: unit.isHero ? 42 : 16,
        color: '#e5e7eb',
        age: 0,
        duration: 0.35,
      });
    }
  }

  private damageTower(tower: TowerEntity, rawAmount: number, type: DamageType): void {
    if (!tower.alive) return;
    let scaled = rawAmount;
    if (tower.kind === 'enemy_camp' && this.enemyCampShieldTimer > 0) {
      scaled *= 0.5;
    }
    const finalDmg = Math.max(1, Math.round(scaled));
    tower.hp = Math.max(0, tower.hp - finalDmg);
    tower.hitFlash = 1;

    if (
      tower.kind === 'enemy_camp' &&
      tower.hp > 0 &&
      tower.hp / tower.maxHp <= 0.5 &&
      !this.enemyDesperationTriggered
    ) {
      this.triggerEnemyCampDesperation(tower);
    }

    if (type === 'skill' || type === 'fire' || finalDmg >= 35) {
      this.addFloatingText(
        { u: tower.pos.u + (Math.random() * 20 - 10), v: tower.pos.v - 18 },
        `-${finalDmg}`,
        type === 'fire' ? '#fb923c' : '#fef08a',
        type === 'skill' ? 1.2 : 0.95
      );
    }

    if (tower.hp <= 0) {
      tower.alive = false;
      this.sound.playExplosion(true);
      this.screenShake = Math.max(this.screenShake, tower.kind === 'enemy_camp' || tower.kind === 'player_camp' ? 16 : 9);
      this.effects.push({
        id: this.nextId++,
        kind: 'explosion',
        pos: { ...tower.pos },
        radius: tower.kind === 'enemy_camp' || tower.kind === 'player_camp' ? 100 : 58,
        color: '#f97316',
        age: 0,
        duration: 0.65,
      });

      if (tower.team === 'enemy' && tower.kind !== 'enemy_camp') {
        this.stats.towersDestroyed++;
        this.adjustMorale(16);
        if (tower.rewardSupply > 0) {
          this.supply = Math.min(this.maxSupply, this.supply + tower.rewardSupply);
          this.addFloatingText(tower.pos, `破毀！+${tower.rewardSupply}軍糧`, '#fde047', 1.15);
        }

        // Phase 2 Fortress Breach when Outer City Gate falls!
        if (tower.kind === 'outer_gate' && !this.outerGateDestroyed) {
          this.outerGateDestroyed = true;
          this.screenShake = Math.max(this.screenShake, 16);
          this.sound.playHorn();
          this.showEventBanner('💥 外城巨門轟然倒塌！內城通道開啟，敵將率親衛總反攻！', 5.0);
          // Spawn Phase 2 Inner City Guard Counter-Attack!
          const bossKind = this.stage.enemyHeroPool[this.stage.enemyHeroPool.length - 1] ?? 'dengmao';
          const hasBoss = this.units.some((u) => u.isEnemy && u.isHero && u.hp > 0);
          if (!hasBoss) {
            this.spawnEnemySquad(bossKind, { u: 760, v: 300 }, null, 5.5);
          }
          this.spawnEnemySquad('enemy_shield', { u: 720, v: 260 }, null, 5.0);
          this.spawnEnemySquad('enemy_medic', { u: 775, v: 335 }, null, 5.0);
        } else if (tower.kind === 'enemy_beacon') {
          this.showEventBanner('🔥 敵軍烽火台已摧毀！敵軍援軍倒數永久終止！', 4.2);
        }

        if (this.stats.towersDestroyed === 1 && this.decreesOfferedCount < 3) {
          this.offerDecreeChoices('破毀首座敵塔！軍師獻策三選一');
        }
      } else if (tower.team === 'player' && tower.kind !== 'player_camp') {
        this.adjustMorale(-15);
        if (tower.padId) {
          const pad = this.buildPads.find((p) => p.id === tower.padId);
          if (pad) {
            pad.towerId = null;
            pad.outpostKind = null;
            pad.level = 0;
          }
          this.addFloatingText(tower.pos, `⚠ 【${tower.label}】被摧毀！營基已空出`, '#f87171', 1.15);
        }
      }
    }
  }

  private handleVictory(): void {
    this.status = 'victory';
    this.sound.setBattleIntense(false);
    this.sound.playVictory();
    const playerCamp = this.towers.find((t) => t.kind === 'player_camp');
    const campRatio = playerCamp ? playerCamp.hp / playerCamp.maxHp : 1;
    if (this.timeRemaining >= 95 && campRatio >= 0.72) {
      this.stats.stars = 3;
    } else if (this.timeRemaining >= 40 && campRatio >= 0.4) {
      this.stats.stars = 2;
    } else {
      this.stats.stars = 1;
    }
    this.emitSnapshot();
  }

  private moveTowards(u: UnitEntity, target: Vec2, speed: number, dt: number): void {
    let dest = target;

    // v4.0 Smart Physical Terrain Routing (steers smoothly through narrow passes, bridges, and city gates!)
    const crossings = this.stage.crossings ?? [];
    if (crossings.length > 0 && (this.stage.barriers?.length ?? 0) > 0) {
      const crossingU = crossings[0].u;
      const uSide = u.pos.u < crossingU - 24 ? -1 : u.pos.u > crossingU + 24 ? 1 : 0;
      const tSide = target.u < crossingU - 24 ? -1 : target.u > crossingU + 24 ? 1 : 0;

      if (uSide !== 0 && tSide !== 0 && uSide !== tSide) {
        // Need to cross the barrier belt -> steer toward the nearest crossing mouth!
        let bestCrossing = crossings[0];
        let bestScore = Infinity;
        for (const c of crossings) {
          const sc = Math.abs(u.pos.v - c.v) * 0.65 + Math.abs(target.v - c.v) * 0.35;
          if (sc < bestScore) {
            bestScore = sc;
            bestCrossing = c;
          }
        }
        const halfW = bestCrossing.width * 0.38;
        if (Math.abs(u.pos.v - bestCrossing.v) > halfW) {
          // Approach the crossing entrance cleanly before entering!
          const entryU = uSide < 0 ? bestCrossing.u - 36 : bestCrossing.u + 36;
          dest = { u: entryU, v: bestCrossing.v };
        } else {
          // If outer gate is still intact, halt just outside gate and let combat hit it
          if (this.stage.terrainArchetype === 'fortress_gate' && !this.outerGateDestroyed && uSide < 0) {
            dest = { u: bestCrossing.u - 32, v: bestCrossing.v };
          } else {
            dest = { u: bestCrossing.u + (uSide < 0 ? 38 : -38), v: bestCrossing.v };
          }
        }
      }
    }

    const du = dest.u - u.pos.u;
    const dv = dest.v - u.pos.v;
    const d = Math.hypot(du, dv);
    if (d < 0.001) return;
    const step = Math.min(d, speed * dt);
    const nextPos = this.clampOutOfObstacles(
      { u: u.pos.u + (du / d) * step, v: u.pos.v + (dv / d) * step },
      Math.max(10, UNITS[u.kind].radius * 0.85)
    );
    u.pos.u = nextPos.u;
    u.pos.v = nextPos.v;
    u.facingAngle = Math.atan2(dv, du);
  }

  private addFloatingText(pos: Vec2, text: string, color: string, scale = 1): void {
    this.floatingTexts.push({
      id: this.nextId++,
      pos: { ...pos },
      text,
      color,
      age: 0,
      duration: 1.2,
      scale,
    });
  }

  public getSnapshot(): GameSnapshot {
    const playerCamp = this.towers.find((t) => t.kind === 'player_camp');
    const enemyCamp = this.towers.find((t) => t.kind === 'enemy_camp');
    const outerGate = this.towers.find((t) => t.kind === 'outer_gate');
    const enemyBeacon = this.towers.find((t) => t.kind === 'enemy_beacon' && t.alive);
    const activeEnemyHero = this.units.find((u) => u.isEnemy && u.isHero && u.hp > 0);
    const selectedMember =
      this.selectedSquadId !== null
        ? this.units.find((u) => !u.isEnemy && u.squadId === this.selectedSquadId)
        : null;

    const heroAlive: Record<string, boolean> = {};
    for (const h of this.activeHeroes) {
      heroAlive[h] = this.isHeroAlive(h);
    }

    const primaryCp = this.capturePoints[0];
    const focusedHero = this.getFocusedHero();
    let heroControl: HeroControlSnapshot | null = null;
    if (focusedHero && isPlayableHero(focusedHero.kind)) {
      const hDef = UNITS[focusedHero.kind];
      const duelOpp = this.findDuelOpponent(focusedHero);
      const inActiveDuel = Boolean(this.activeDuel && this.activeDuel.playerHeroId === focusedHero.id);
      const activeDuelEnemy = inActiveDuel
        ? this.units.find((u) => u.id === this.activeDuel!.enemyHeroId)
        : null;
      heroControl = {
        kind: focusedHero.kind,
        name: hDef.name,
        hp: Math.ceil(focusedHero.hp),
        maxHp: focusedHero.maxHp,
        shieldHp: Math.ceil(focusedHero.shieldHp),
        rage: Math.round(focusedHero.heroRage ?? 0),
        dashCd: Math.ceil((focusedHero.dashCooldown ?? 0) * 10) / 10,
        ultCd: Math.ceil(this.heroUltCooldowns[focusedHero.kind] ?? 0),
        ultReady: this.isHeroUltReady(focusedHero),
        stance: focusedHero.heroStance ?? 'assault',
        ultName: hDef.ultimateName ?? '無雙',
        inDuel: inActiveDuel || this.isHeroInDuel(focusedHero),
        canChallengeDuel: Boolean(!this.activeDuel && duelOpp),
        duelOpponentName: inActiveDuel
          ? activeDuelEnemy
            ? UNITS[activeDuelEnemy.kind].name
            : null
          : duelOpp
            ? UNITS[duelOpp.kind].name
            : null,
        duelRemaining: inActiveDuel && this.activeDuel ? Math.ceil(this.activeDuel.remaining * 10) / 10 : 0,
        duelMomentum: inActiveDuel && this.activeDuel ? Math.round(this.activeDuel.momentum) : 50,
        duelClashWindow: Boolean(inActiveDuel && this.activeDuel && this.activeDuel.clashWindowTimer > 0),
      };
    }

    return {
      status: this.status,
      defeatReason: this.defeatReason,
      difficulty: this.loadout.difficulty ?? 'normal',
      terrainArchetype: this.stage.terrainArchetype,
      terrainLabel: this.stage.terrainLabel,
      activeBonds: this.activeBonds,
      outerGateHp: outerGate && outerGate.alive ? Math.ceil(outerGate.hp) : 0,
      outerGateMaxHp: outerGate ? outerGate.maxHp : 0,
      beaconCountdown: enemyBeacon ? Math.ceil(this.beaconTimer) : null,
      supply: Math.floor(this.supply),
      maxSupply: this.maxSupply,
      supplyRate: this.getPlayerSupplyRate(),
      timeRemaining: Math.ceil(this.timeRemaining),
      armedDeployKind: this.armedDeployKind,
      armedTactic: this.armedTactic,
      armedHeroAction: this.armedHeroAction,
      selectedSquadId: this.selectedSquadId,
      selectedLabel: selectedMember ? UNITS[selectedMember.kind].name : null,
      selectedBuildPadId: this.selectedBuildPadId,
      buildPads: this.buildPads.map((p) => ({ ...p, pos: { ...p.pos } })),
      focusedHeroKind: this.focusedHeroKind,
      heroControl,
      siegeAliveCount: this.units.filter((u) => !u.isEnemy && u.isSiege && u.hp > 0).length,
      deployMaxU: this.getDeployMaxU(),
      speedMultiplier: this.speedMultiplier,
      playerCampHp: playerCamp ? Math.ceil(playerCamp.hp) : 0,
      playerCampMaxHp: playerCamp ? playerCamp.maxHp : 1,
      enemyCampHp: enemyCamp ? Math.ceil(enemyCamp.hp) : 0,
      enemyCampMaxHp: enemyCamp ? enemyCamp.maxHp : 1,
      captureOwner: primaryCp.owner,
      captureProgress: Math.round(primaryCp.progress),
      captureLockRemaining: Math.ceil(primaryCp.lockTimer),
      capturePointsSummary: this.capturePoints.map((c) => ({
        id: c.id,
        name: c.name,
        owner: c.owner,
        lockRemaining: Math.ceil(c.lockTimer),
      })),
      morale: this.morale,
      moraleHigh: this.morale >= 80,
      eastWindActive: this.eastWindActive,
      eastWindTimer: Math.ceil(this.eastWindTimer),
      pendingDecrees: this.pendingDecrees ? [...this.pendingDecrees] : null,
      activeDecrees: [...this.activeDecrees],
      activeEventBanner: this.activeEventBanner,
      enemyAiStance: this.enemyAiStance,
      enemyDesperationActive: this.enemyDesperationTriggered,
      enemyCampShieldRemaining: Math.ceil(this.enemyCampShieldTimer),
      enemyTelegraphCount: this.enemyTelegraphs.length,
      unitCooldowns: { ...this.unitCooldowns },
      heroAlive,
      heroUltCooldowns: { ...this.heroUltCooldowns },
      tacticCooldowns: { ...this.tacticCooldowns },
      enemyHeroActive: activeEnemyHero ? UNITS[activeEnemyHero.kind].name : null,
      stats: { ...this.stats },
    };
  }

  private emitSnapshot(): void {
    if (this.onSnapshot) {
      this.onSnapshot(this.getSnapshot());
    }
  }
}
