import type { SpriteKey } from '../assets/spriteData';

export interface Vec2 {
  x: number;
  y: number;
}

export type TdTowerKind = 'archer' | 'barracks' | 'mage' | 'catapult';
export type TdHeroKind = 'guanyu' | 'zhangfei' | 'zhaoyun';
export type TdEnemyKind =
  | 'yt_foot'
  | 'yt_scout'
  | 'yt_shield'
  | 'yt_archer'
  | 'yt_elite'
  | 'boss_dengmao'
  | 'boss_chengyuanzhi';

export type TdStatus = 'ready' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface TowerLevelSpec {
  name: string;
  cost: number;
  damage: number;
  range: number;
  fireRate: number; // seconds between shots (or respawn interval for barracks)
  splashRadius?: number;
  armorPierce?: boolean;
  burnDps?: number;
  soldierHp?: number;
  soldierDmg?: number;
  soldierArmor?: number;
  desc: string;
}

export interface TowerDef {
  kind: TdTowerKind;
  icon: string;
  label: string;
  role: string;
  color: string;
  spriteKey: SpriteKey;
  levels: [TowerLevelSpec, TowerLevelSpec, TowerLevelSpec];
}

export interface TdHeroDef {
  kind: TdHeroKind;
  name: string;
  title: string;
  spriteKey: SpriteKey;
  portraitKey: SpriteKey;
  deployCost: number;
  upgradeCosts: [number, number]; // Lv1->2, Lv2->3
  maxHp: number;
  damage: number;
  attackInterval: number;
  guardRadius: number;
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
  spriteKey: SpriteKey;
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

export interface TowerSlotConfig {
  id: string;
  pos: Vec2;
  defaultRally: Vec2;
}

export interface HeroPedestalConfig {
  id: string;
  name: string;
  pos: Vec2;
  guardAnchor: Vec2;
}

export interface TowerInstance {
  slotId: string;
  kind: TdTowerKind;
  level: 1 | 2 | 3;
  pos: Vec2;
  rallyPos: Vec2;
  cooldown: number;
  fireAnim: number;
  totalSpent: number;
  spawnTimer: number;
}

export interface HeroInstance {
  pedestalId: string;
  kind: TdHeroKind;
  level: 1 | 2 | 3;
  pos: Vec2;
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
  hitFlash: number;
}

export interface FriendlySoldier {
  id: number;
  source: 'barracks' | 'reinforce' | 'garrison';
  slotId?: string;
  kind: 'shield' | 'spear' | 'cavalry';
  pos: Vec2;
  rallyPos: Vec2;
  /** For garrison patrol soldiers marching reverse along the road */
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
  lifetime: number | null; // null = permanent until killed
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
  kind: 'arrow' | 'fireball' | 'boulder' | 'dragon_wave' | 'enemy_arrow';
  from: Vec2;
  pos: Vec2;
  targetPos: Vec2;
  targetEnemyId?: number;
  targetSoldierId?: number;
  targetHeroId?: TdHeroKind;
  progress: number;
  duration: number;
  arcHeight: number;
  damage: number;
  splashRadius: number;
  armorPierce: boolean;
  burnDps: number;
}

export interface TdEffect {
  id: number;
  kind: 'explosion' | 'fire_burst' | 'slash' | 'roar' | 'lightning' | 'heal' | 'spawn' | 'leak' | 'dragon_slash';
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
  waveIndex: number; // 0-based active wave, -1 before wave 1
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
  armedMode: null | 'reinforce' | { type: 'rally'; slotId: string };
  selectedTowerSlotId: string | null;
  selectedPedestalId: string | null;
  heroes: Array<{
    kind: TdHeroKind;
    pedestalId: string;
    name: string;
    level: 1 | 2 | 3;
    hp: number;
    maxHp: number;
    alive: boolean;
    respawnTimer: number;
    specialCd: number;
    specialMaxCd: number;
    specialName: string;
    specialIcon: string;
    portraitKey: SpriteKey;
  }>;
  bannerText: string | null;
  kills: number;
  stars: number;
}
