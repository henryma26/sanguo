import type { StylishSpriteKey } from './stylishSprites';

export interface Vec2 {
  x: number;
  y: number;
}

export type TdHeroKind = 'guanyu' | 'zhangfei' | 'huangzhong' | 'zhuge' | 'zhaoyun' | 'machao';

export type TdEnemyKind =
  | 'yt_foot'
  | 'yt_scout'
  | 'yt_shield'
  | 'yt_archer'
  | 'yt_elite'
  | 'boss_dengmao'
  | 'boss_chengyuanzhi';

export type TdStatus = 'ready' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface SpritePivot {
  ax: number;
  ay: number;
}

export interface TdHeroDef {
  kind: TdHeroKind;
  name: string;
  title: string;
  roleTag: string;
  styleTag: string;
  isMelee?: boolean;
  spriteKey: StylishSpriteKey;
  attackSpriteKey: StylishSpriteKey;
  lv2SpriteKey: StylishSpriteKey;
  lv2AttackSpriteKey: StylishSpriteKey;
  lv3SpriteKey: StylishSpriteKey;
  lv3AttackSpriteKey: StylishSpriteKey;
  portraitKey: StylishSpriteKey;
  idlePivot: SpritePivot;
  atkPivot: SpritePivot;
  lv3IdlePivot: SpritePivot;
  lv3AtkPivot: SpritePivot;
  naturalFacingLeft?: boolean;
  deployCost: number;
  upgradeCosts: [number, number];
  damage: number;
  attackInterval: number;
  attackRange: number;
  color: string;
  glowColor: string;
  autoSkillName: string;
  autoSkillDesc: string;
  specialName: string;
  specialIcon: string;
  specialDesc: string;
  specialCooldown: number;
}

export interface TdEnemyDef {
  kind: TdEnemyKind;
  name: string;
  naturalFacingLeft?: boolean;
  isCavalry?: boolean;
  maxHp: number;
  speed: number;
  armor: number; // physical damage reduction 0..0.65
  reward: number;
  radius: number;
  isBoss?: boolean;
  scale?: number;
  tag?: string;
}

export interface WaveGroup {
  kind: TdEnemyKind;
  count: number;
  interval: number;
  startDelay: number;
}

export interface WaveDef {
  waveNumber: number;
  title: string;
  warning: string;
  groups: WaveGroup[];
  clearBonus: number;
}

export interface HeroPedestalConfig {
  id: string;
  name: string;
  hint: string;
  pos: Vec2;
}

export interface HeroInstance {
  pedestalId: string;
  kind: TdHeroKind;
  level: 1 | 2 | 3;
  pos: Vec2;
  attackTimer: number;
  attackAnim: number;
  castAnim: number;
  upgradeAnim: number;
  attackCounter: number;
  specialCd: number;
  facingLeft: boolean;
  facingBlend: number; // smooth -1..+1 horizontal turn
  lastTargetAngle: number;
  totalSpent: number;
  kills: number;
}

export interface EnemyEntity {
  id: number;
  kind: TdEnemyKind;
  pos: Vec2;
  pathIndex: number;
  laneOffset: number; // subtle perpendicular marching lane offset so troops don't walk robotic single-file
  distanceTraveled: number;
  hp: number;
  maxHp: number;
  speed: number;
  armor: number;
  reward: number;
  radius: number;
  facingLeft: boolean;
  facingBlend: number;
  stridePhase: number;
  recoilAnim: number;
  burnTimer: number;
  burnDps: number;
  slowTimer: number;
  stunTimer: number;
  armorBreakTimer: number;
  hitFlash: number;
}

/** Fallen enemy animation entity: articulated knee-buckle collapse -> lies flat on flagstones -> smoke dissolve */
export interface TdCorpse {
  id: number;
  kind: TdEnemyKind;
  pos: Vec2;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  rot: number;
  targetRot: number;
  facingLeft: boolean;
  scale: number;
  isBoss: boolean;
  isCavalry: boolean;
  hitGround: boolean;
  age: number;
  duration: number;
}

/** Persistent fading battle scar on the flagstones (blade gouge, slam crack, lightning scorch) */
export interface TdGroundDecal {
  x: number;
  y: number;
  kind: 'scorch' | 'crack' | 'slash';
  angle: number;
  radius: number;
  age: number;
  duration: number;
}

/** Tiny spinning helmet/shield/weapon shard kicked up on kill */
export interface TdDebris {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  vrot: number;
  size: number;
  color: string;
  age: number;
  duration: number;
}

export interface TdProjectile {
  id: number;
  kind: 'jade_wave' | 'crimson_shock' | 'gold_arrow' | 'fire_arrow' | 'bagua_orb' | 'silver_spear' | 'thunder_lance';
  from: Vec2;
  pos: Vec2;
  prevPos: Vec2;
  targetPos: Vec2;
  targetEnemyId?: number;
  progress: number;
  duration: number;
  arcHeight: number;
  damage: number;
  splashRadius: number;
  armorPierce: boolean;
  burnDps: number;
  slowSec?: number;
  stunSec?: number;
  armorBreakSec?: number;
  color: string;
  ownerKind: TdHeroKind;
}

export interface TdEffect {
  id: number;
  kind:
    | 'explosion'
    | 'fire_burst'
    | 'slash'
    | 'roar'
    | 'lightning'
    | 'spawn'
    | 'leak'
    | 'dragon_slash'
    | 'bagua_storm'
    | 'arrow_rain'
    | 'lance_charge'
    | 'chain_beam'
    | 'melee_cleave'
    | 'melee_slam'
    | 'melee_thrust'
    | 'melee_thunder';
  pos: Vec2;
  endPos?: Vec2;
  angle?: number;
  tier?: 1 | 2 | 3;
  radius: number;
  color: string;
  age: number;
  duration: number;
}

export interface TdParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  duration: number;
  gravity?: number;
}

export interface TdFloatingText {
  id: number;
  pos: Vec2;
  text: string;
  color: string;
  age: number;
  duration: number;
  big?: boolean;
}

export interface UltimateCutIn {
  heroKind: TdHeroKind;
  heroName: string;
  skillName: string;
  color: string;
  portraitKey: StylishSpriteKey;
  age: number;
  duration: number;
}

export interface TdSnapshot {
  status: TdStatus;
  gold: number;
  lives: number;
  maxLives: number;
  leaks: number;
  waveIndex: number;
  totalWaves: number;
  waveInProgress: boolean;
  nextWaveCountdown: number;
  nextWaveTitle: string;
  canCallWaveEarly: boolean;
  earlyCallBonus: number;
  speedMultiplier: 1 | 2;
  selectedPedestalId: string | null;
  activeBoss: { name: string; hp: number; maxHp: number } | null;
  heroes: Array<{
    kind: TdHeroKind;
    pedestalId: string;
    name: string;
    roleTag: string;
    level: 1 | 2 | 3;
    kills: number;
    specialCd: number;
    specialMaxCd: number;
    specialName: string;
    specialIcon: string;
    portraitKey: StylishSpriteKey;
    color: string;
  }>;
  bannerText: string | null;
  kills: number;
  stars: number;
}
