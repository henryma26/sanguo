import type { AnimationState, CharacterDef, EnemyArchetypeDef, SkillDef, Vec2 } from '../schemas';

export type SimulationStatus = 'prep' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface CharacterFsmState {
  state: AnimationState;
  elapsed: number;
  duration: number;
  normalizedTime: number;
  loop: boolean;
  hitFrame: number | null;
  hitFired: boolean;
  pendingSkillId: string | null;
  pendingTargetId: number | null;
}

export interface HeroEntity {
  instanceId: string;
  pedestalId: string;
  characterId: string;
  def: CharacterDef;
  pos: Vec2;
  facing: 1 | -1;
  level: 1 | 2 | 3;
  totalSpent: number;
  kills: number;
  comboCount: number;
  attackCooldown: number;
  ultimateCooldown: number;
  atkSpeedDebuffTimer?: number;
  targetPriority?: TargetPriority;
  upgradeFlash: number;
  hitFlash: number;
  fsm: CharacterFsmState;
}

export interface EnemyEntity {
  id: number;
  archetypeId: string;
  def: EnemyArchetypeDef;
  pos: Vec2;
  facing: 1 | -1;
  laneIndex?: number;
  waypointIndex: number;
  distanceTraveled: number;
  hp: number;
  maxHp: number;
  armor: number;
  slowTimer: number;
  slowFactor: number;
  stunTimer: number;
  knockVx: number;
  knockVy: number;
  armorBreakTimer: number;
  armorBreakAmount: number;
  burnTimer?: number;
  burnTickAccum?: number;
  abilityTimer?: number;
  auraSpeedBoost?: number;
  auraArmorBoost?: number;
  hitFlash: number;
  walkPhase: number;
  state: AnimationState;
  deathTimer: number;
  blastLaunch?: boolean;
  blastDuration?: number;
  blastPeak?: number;
  blastSpin?: number;
  alive: boolean;
}

export interface ProjectileEntity {
  id: number;
  active: boolean;
  sourceHeroId: string;
  skillId: string;
  pos: Vec2;
  prevPos: Vec2;
  targetEnemyId: number;
  targetPos: Vec2;
  speed: number;
  damage: number;
  isCrit: boolean;
  empowered: boolean;
  aoeRadius: number;
  pierceLeft: number;
  hitEnemyIds: Set<number>;
  slowFactor: number;
  slowDuration: number;
  armorBreak: number;
  vfxColor: string;
  vfxSecondaryColor: string;
  vfxType: SkillDef['vfx']['type'];
}

export interface SimulationEventMap extends Record<string, unknown> {
  heroDeployed: { hero: HeroEntity };
  heroUpgraded: { hero: HeroEntity };
  heroRecalled: { pedestalId: string; characterId: string };
  ultimateCast: { hero: HeroEntity; skill: SkillDef };
  heroHitFrame: { hero: HeroEntity; skill: SkillDef; targetPos: Vec2; empowered: boolean };
  skillVfx: {
    skill: SkillDef;
    from: Vec2;
    to: Vec2;
    chainPoints?: Vec2[];
    facing: 1 | -1;
    empowered: boolean;
  };
  cameraShake: { intensity: number; duration: number };
  damageDealt: {
    enemyId: number;
    pos: Vec2;
    amount: number;
    isCrit: boolean;
    color: string;
  };
  enemySpawned: { enemy: EnemyEntity };
  enemyDied: { enemy: EnemyEntity; reward: number };
  enemyLeaked: { enemy: EnemyEntity; livesLeft: number };
  waveStarted: { waveIndex: number; title: string };
  trapTriggered: { pos: Vec2; radius: number };
  tacticFire: { id: number; pos: Vec2; radius: number; duration: number };
  banner: { text: string; duration: number };
  sfx: { id: string; volume?: number };
  snapshot: SimulationSnapshot;
}

export type TargetPriority = 'first' | 'strong' | 'support';

export interface TrapState {
  id: string;
  pos: Vec2;
  cost: number;
  damage: number;
  radius: number;
  cooldown: number;
  timer: number;
}

export interface SimulationSnapshot {
  status: SimulationStatus;
  stageId: string;
  stageName: string;
  gold: number;
  lives: number;
  maxLives: number;
  waveIndex: number;
  totalWaves: number;
  kills: number;
  speedMultiplier: 1 | 2;
  canCallWaveEarly: boolean;
  earlyCallBonus: number;
  nextWaveCountdown: number;
  selectedPedestalId: string | null;
  bannerText: string | null;
  stars: number;
  fever: number;
  feverActive: boolean;
  feverTimer: number;
  fireCooldown: number;
  inspireCooldown: number;
  inspireActive: boolean;
  inspireTimer: number;
  traps: TrapState[];
  activeBoss: {
    name: string;
    hp: number;
    maxHp: number;
  } | null;
  heroes: Array<{
    pedestalId: string;
    characterId: string;
    name: string;
    title: string;
    level: 1 | 2 | 3;
    kills: number;
    accentColor: string;
    ultimateCooldown: number;
    ultimateIcon: string;
    ultimateName: string;
    targetPriority: TargetPriority;
  }>;
}
