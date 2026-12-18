import type { StylishSpriteKey } from './stylishSprites';

export interface Vec2 {
  x: number;
  y: number;
}

export type TdHeroKind = 'guanyu' | 'zhangfei' | 'huangzhong' | 'zhuge' | 'zhaoyun' | 'machao';
export type HeroCombatStyle = 'melee' | 'ranged_phys' | 'ranged_magic';

export type TdEnemyKind =
  | 'yt_foot'
  | 'yt_scout'
  | 'yt_shield'
  | 'yt_archer'
  | 'yt_elite'
  | 'boss_dengmao'
  | 'boss_chengyuanzhi';

export type TdStatus = 'ready' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface TdHeroDef {
  kind: TdHeroKind;
  name: string;
  title: string;
  roleTag: string;
  style: HeroCombatStyle;
  spriteKey: StylishSpriteKey;
  portraitKey: StylishSpriteKey;
  naturalFacingLeft?: boolean;
  deployCost: number;
  upgradeCosts: [number, number]; // Lv1->2, Lv2->3
  maxHp: number;
  damage: number;
  attackInterval: number;
  attackRange: number; // guardRadius for melee, firing range for ranged!
  moveSpeed: number;
  blockCount: number;
  color: string;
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
  spriteKey: StylishSpriteKey;
  naturalFacingLeft?: boolean;
  maxHp: number;
  speed: number;
  damage: number;
  attackInterval: number;
  armor: number; // physical damage reduction 0..0.75
  reward: number;
  radius: number;
  isBoss?: boolean;
  isRanged?: boolean;
  rangedRange?: number;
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
  guardAnchor: Vec2;
}

export interface HeroInstance {
  pedestalId: string;
  kind: TdHeroKind;
  level: 1 | 2 | 3;
  pos: Vec2;
  pedestalPos: Vec2;
  anchorPos: Vec2;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  attackTimer: number;
  attackAnim: number;
  attackCounter: number;
  specialCd: number;
  invulnTimer: number;
  facingLeft: boolean;
  blockedEnemyIds: number[];
  totalSpent: number;
  hitFlash: number;
}

export interface FriendlySoldier {
  id: number;
  source: 'reinforce' | 'garrison';
  kind: 'shu_shield' | 'shu_spear';
  pos: Vec2;
  rallyPos: Vec2;
  pathIdx?: number;
  hp: number;
  maxHp: number;
  damage: number;
  armor: number;
  speed: number;
  attackTimer: number;
  attackAnim: number;
  facingLeft: boolean;
  blockedEnemyId: number | null;
  lifetime: number;
  hitFlash: number;
}

export interface EnemyEntity {
  id: number;
  kind: TdEnemyKind;
  pos: Vec2;
  pathIndex: number;
  distanceTraveled: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  armor: number;
  reward: number;
  radius: number;
  attackTimer: number;
  attackAnim: number;
  facingLeft: boolean;
  engagedByType: 'soldier' | 'hero' | null;
  engagedById: number | string | null;
  burnTimer: number;
  burnDps: number;
  slowTimer: number;
  stunTimer: number;
  armorBreakTimer: number;
  hitFlash: number;
}

export interface TdProjectile {
  id: number;
  kind: 'gold_arrow' | 'fire_arrow' | 'bagua_orb' | 'enemy_arrow' | 'dragon_wave' | 'gold_lance';
  from: Vec2;
  pos: Vec2;
  targetPos: Vec2;
  targetEnemyId?: number;
  targetSoldierId?: number;
  progress: number;
  duration: number;
  arcHeight: number;
  damage: number;
  splashRadius: number;
  armorPierce: boolean;
  burnDps: number;
  slowSec?: number;
}

export interface TdEffect {
  id: number;
  kind:
    | 'explosion'
    | 'fire_burst'
    | 'slash'
    | 'roar'
    | 'lightning'
    | 'heal'
    | 'spawn'
    | 'leak'
    | 'dragon_slash'
    | 'bagua_storm'
    | 'arrow_rain'
    | 'lance_charge';
  pos: Vec2;
  radius: number;
  color: string;
  age: number;
  duration: number;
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
  nextWaveWarning: string;
  canCallWaveEarly: boolean;
  earlyCallBonus: number;
  speedMultiplier: 1 | 2;
  reinforceCd: number;
  reinforceMaxCd: number;
  armedMode: null | 'reinforce';
  selectedPedestalId: string | null;
  heroes: Array<{
    kind: TdHeroKind;
    pedestalId: string;
    name: string;
    roleTag: string;
    level: 1 | 2 | 3;
    hp: number;
    maxHp: number;
    alive: boolean;
    respawnTimer: number;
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
