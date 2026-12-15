export type FactionId = 'shu' | 'wei' | 'wu';

export type CoreTroopKind = 'shield' | 'spear' | 'cavalry' | 'archer';

export type SiegeUnitKind = 'ram' | 'siege_tower';

export type HeroKind =
  | 'guanyu'
  | 'zhangfei'
  | 'zhaoyun'
  | 'caocao'
  | 'xiahou'
  | 'sunce'
  | 'zhouyu'
  | 'lvbu';

export type EnemyUnitKind =
  | 'yellow_turban'
  | 'yellow_archer'
  | 'yellow_cavalry'
  | 'enemy_spear'
  | 'enemy_shield'
  | 'enemy_medic'
  | 'dengmao'
  | 'chengyuanzhi'
  | 'enemy_lvbu'
  | 'enemy_caocao'
  | 'enemy_xiahou'
  | 'enemy_sunce'
  | 'enemy_guanyu';

export type UnitKind = CoreTroopKind | SiegeUnitKind | HeroKind | EnemyUnitKind;

export type OutpostKind = 'arrow_tower' | 'outpost_barracks' | 'catapult' | 'outpost_medic';

export type TowerKind =
  | 'arrow_tower'
  | 'catapult'
  | 'player_camp'
  | 'enemy_camp'
  | 'barricade'
  | 'outer_gate'
  | 'enemy_beacon'
  | 'outpost_barracks'
  | 'outpost_medic';

export type HeroStance = 'assault' | 'escort' | 'hold';

export type DifficultyId = 'normal' | 'hard' | 'shura';

export type TroopBranchId = 'a' | 'b';

export type TerrainArchetype = 'open_tactics' | 'narrow_pass' | 'three_lanes' | 'fortress_gate';

export type TerrainZoneKind = 'forest' | 'highland' | 'shallow';

export interface TerrainBarrier {
  id: string;
  kind: 'cliff' | 'river' | 'city_wall';
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  /** If true, ground units can cross once the stage's outer_gate is destroyed */
  opensWithGate?: boolean;
}

export interface TerrainCrossing {
  u: number;
  v: number;
  width: number;
  label?: string;
}

export interface TerrainZone {
  id: string;
  kind: TerrainZoneKind;
  pos: Vec2;
  rx: number;
  ry: number;
  label: string;
  /** Forests can be set ablaze by Fire tactics or fire arrows! */
  burningTimer?: number;
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  badge: string;
  color: string;
  desc: string;
  enemyHpMult: number;
  enemyDmgMult: number;
  enemySupplyMult: number;
  enemyCooldownMult: number;
  playerSupplyMult: number;
  meritMult: number;
  bonusTally: number;
}

export interface HeroBondDefinition {
  id: string;
  name: string;
  icon: string;
  heroes: HeroKind[];
  anySecondHero?: boolean;
  summary: string;
  color: string;
}

export type TacticId = 'rally' | 'fire' | 'chain' | 'thunder' | 'frost';

export type FormationId = 'yulin' | 'fengshi' | 'heyi';

export type MapBiome = 'map_zhuojun' | 'map_guandu' | 'map_chibi';

export type StageGimmick =
  | 'normal_granary'
  | 'hulao_barricade'
  | 'guandu_dual_granary'
  | 'chibi_east_wind'
  | 'finale_imperial';

export type DecreeId =
  | 'fire_arrows'
  | 'cav_recharge'
  | 'shield_thorns'
  | 'spear_siege'
  | 'supply_surge'
  | 'hero_frenzy'
  | 'tactic_mastery'
  | 'field_medics'
  | 'elite_airdrop'
  | 'battle_morale';

export type DamageType = 'melee' | 'arrow' | 'siege' | 'fire' | 'skill';

export type OrientationMode = 'auto' | 'portrait' | 'landscape';

export type TeamSide = 'player' | 'enemy';

export interface Vec2 {
  /** Attack axis: 0 (Player base) -> 1000 (Enemy base) */
  u: number;
  /** Lateral axis: 0 -> 600 */
  v: number;
}

export interface UnitDefinition {
  kind: UnitKind;
  name: string;
  shortLabel: string;
  faction?: FactionId | 'neutral';
  rarity?: 'SR' | 'SSR' | 'UR';
  spriteKey?: string;
  roleTag: string;
  description: string;
  cost: number;
  cooldown: number;
  squadSize: number;
  formationOffsets: Vec2[];
  maxHp: number;
  damage: number;
  attackRange: number;
  attackInterval: number;
  moveSpeed: number;
  radius: number;
  isHero?: boolean;
  isEnemy?: boolean;
  isRanged?: boolean;
  isSiege?: boolean;
  isMedic?: boolean;
  arrowDamageMultiplier?: number;
  buildingDamageMultiplier?: number;
  chargeBonusMultiplier?: number;
  cleaveRadius?: number;
  ultimateName?: string;
  ultimateDesc?: string;
  ultimateCooldown?: number;
  color: string;
  accentColor: string;
}

export interface TacticDefinition {
  id: TacticId;
  name: string;
  strategist: string;
  icon: string;
  costMerit: number;
  passiveTitle: string;
  passiveDesc: string;
  description: string;
  cooldown: number;
  radius: number;
  duration: number;
  color: string;
}

export interface DecreeDefinition {
  id: DecreeId;
  name: string;
  icon: string;
  tag: string;
  description: string;
  color: string;
}

export interface FormationDefinition {
  id: FormationId;
  name: string;
  icon: string;
  costMerit: number;
  summary: string;
  hpBonus: number;
  speedBonus: number;
  chargeBonus: number;
  archerRangeBonus: number;
  captureRateBonus: number;
}

export interface TroopBranchSpec {
  id: TroopBranchId;
  name: string;
  icon: string;
  desc: string;
  costMerit: number;
}

export interface TroopTechDefinition {
  kind: CoreTroopKind;
  name: string;
  eliteName: string;
  eliteDesc: string;
  eliteCostMerit: number;
  branches: Record<TroopBranchId, TroopBranchSpec>;
  levelCosts: number[];
}

export interface BattleLoadoutModifiers {
  faction: FactionId;
  difficulty: DifficultyId;
  formation: FormationId;
  equippedHeroes: [HeroKind, HeroKind];
  equippedTactics: [TacticId, TacticId];
  troopLevels: Record<CoreTroopKind, number>;
  troopElites: Record<CoreTroopKind, boolean>;
  troopBranches: Partial<Record<CoreTroopKind, TroopBranchId>>;
  heroStars: Partial<Record<HeroKind, number>>;
}

export interface ObstacleCircle {
  pos: Vec2;
  radius: number;
  kind: 'rock' | 'woods';
}

export interface CapturePointConfig {
  id: string;
  name: string;
  pos: Vec2;
  radius: number;
  supplyBonusPerSecond: number;
  expandedDeployMaxU: number;
  lockDurationSeconds: number;
}

export interface TowerPlacement {
  id: string;
  kind: TowerKind;
  team: TeamSide;
  pos: Vec2;
  maxHp: number;
  damage: number;
  attackRange: number;
  attackInterval: number;
  splashRadius?: number;
  rewardSupply: number;
  isWood?: boolean;
  label: string;
}

export interface ScenicProp {
  kind: 'tree' | 'rock' | 'tent';
  pos: Vec2;
  scale?: number;
}

export interface BuildPadConfig {
  id: string;
  label: string;
  pos: Vec2;
  forward: boolean;
}

export interface BuildPadState {
  id: string;
  label: string;
  pos: Vec2;
  forward: boolean;
  unlocked: boolean;
  towerId: string | null;
  outpostKind: OutpostKind | null;
  level: 0 | 1 | 2;
}

export interface OutpostDefinition {
  kind: OutpostKind;
  name: string;
  icon: string;
  cost: number;
  upgradeCost: number;
  maxHp: number;
  upgradeHp: number;
  desc: string;
  lv2Desc: string;
  color: string;
}

export interface StageDefinition {
  id: string;
  faction: FactionId;
  stageNumber: number;
  title: string;
  subtitle: string;
  briefing: string;
  biome: MapBiome;
  terrainArchetype: TerrainArchetype;
  terrainLabel: string;
  gimmick: StageGimmick;
  gimmickLabel: string;
  mapCoord: { xPct: number; yPct: number };
  enemyFactionName: string;
  enemySupplyRate: number;
  enemyHeroPool: EnemyUnitKind[];
  meritReward: number;
  tallyReward: number;
  isFinale?: boolean;
  finaleIndex?: 1 | 2;
  timeLimitSeconds: number;
  startingSupply: number;
  supplyPerSecond: number;
  baseDeployMaxU: number;
  playerCampPos: Vec2;
  enemyCampPos: Vec2;
  capturePoint: CapturePointConfig;
  capturePoints: CapturePointConfig[];
  buildPads: BuildPadConfig[];
  barriers: TerrainBarrier[];
  crossings: TerrainCrossing[];
  terrainZones: TerrainZone[];
  obstacles: ObstacleCircle[];
  towers: TowerPlacement[];
  props: ScenicProp[];
  availableUnits: CoreTroopKind[];
  availableHeroes: HeroKind[];
  availableTactics: TacticId[];
}

export interface HeroDuelState {
  playerHeroId: number;
  enemyHeroId: number;
  center: Vec2;
  radius: number;
  remaining: number;
  duration: number;
  /** 0..100 player momentum inside duel */
  momentum: number;
  /** >0 when golden parry/strike QTE window is active! */
  clashWindowTimer: number;
  nextClashTimer: number;
  clashCount: number;
}

export interface UnitEntity {
  id: number;
  squadId: number;
  kind: UnitKind;
  team: TeamSide;
  isEnemy: boolean;
  isHero: boolean;
  isSiege?: boolean;
  isMedic?: boolean;
  branch?: TroopBranchId;
  pos: Vec2;
  formationOffset: Vec2;
  orderPos: Vec2 | null;
  orderTargetUnitId: number | null;
  orderTargetTowerId: string | null;
  hp: number;
  maxHp: number;
  shieldHp: number;
  damage: number;
  attackRange: number;
  attackInterval: number;
  moveSpeed: number;
  arrowDamageMultiplier: number;
  buildingDamageMultiplier: number;
  chargeBonusMultiplier: number;
  attackTimer: number;
  skillTimer: number;
  chargeReady: boolean;
  chargeCooldown: number;
  hitFlash: number;
  attackAnim: number;
  hasteTimer: number;
  slowTimer: number;
  burnTimer: number;
  stunTimer: number;
  chainedTimer: number;
  invulnTimer: number;
  stealthed?: boolean;
  ambushReady?: boolean;
  onHighland?: boolean;
  inShallow?: boolean;
  tauntTargetId: number | null;
  tauntTimer: number;
  heroStance?: HeroStance;
  heroRage?: number;
  dashCooldown?: number;
  dashTrail?: Array<{ u: number; v: number; alpha: number }>;
  facingAngle: number;
}

export interface TowerEntity {
  id: string;
  kind: TowerKind;
  team: TeamSide;
  label: string;
  pos: Vec2;
  hp: number;
  maxHp: number;
  damage: number;
  attackRange: number;
  attackInterval: number;
  attackTimer: number;
  splashRadius: number;
  rewardSupply: number;
  isWood: boolean;
  alive: boolean;
  hitFlash: number;
  stunTimer: number;
  burnTimer: number;
  fireAnim: number;
  level?: 1 | 2;
  padId?: string;
  spawnTimer?: number;
  healTimer?: number;
}

export interface CapturePointState {
  id: string;
  name: string;
  pos: Vec2;
  radius: number;
  supplyBonusPerSecond: number;
  expandedDeployMaxU: number;
  progress: number;
  owner: TeamSide | 'neutral';
  contested: boolean;
  lockTimer: number;
  lockDuration: number;
}

export interface SupplyWagonEntity {
  id: number;
  pos: Vec2;
  targetV: number;
  hp: number;
  maxHp: number;
  speed: number;
  rewardSupply: number;
  hitFlash: number;
}

export interface RollingLogEntity {
  id: number;
  pos: Vec2;
  speed: number;
  radius: number;
  damage: number;
  hitUnitIds: number[];
}

export interface ProjectileEntity {
  id: number;
  team: TeamSide;
  from: Vec2;
  pos: Vec2;
  targetPos: Vec2;
  targetUnitId?: number;
  targetTowerId?: string;
  progress: number;
  duration: number;
  arcHeight: number;
  damage: number;
  damageType: DamageType;
  splashRadius: number;
  kind: 'arrow' | 'boulder' | 'player_arrow';
  isFireArrow?: boolean;
}

export type EnemyTacticKind = 'enemy_fire' | 'enemy_volley' | 'enemy_war_drum';

export interface EnemyTacticTelegraph {
  id: number;
  kind: EnemyTacticKind;
  name: string;
  pos: Vec2;
  radius: number;
  remaining: number;
  duration: number;
}

export interface ActiveZone {
  id: number;
  tacticId: TacticId;
  team?: TeamSide;
  pos: Vec2;
  radius: number;
  remaining: number;
  duration: number;
  tickTimer: number;
  moveVelU?: number; // Used by Chibi East Wind advancing fire wave!
}

export interface FloatingText {
  id: number;
  pos: Vec2;
  text: string;
  color: string;
  age: number;
  duration: number;
  scale: number;
}

export interface VisualEffect {
  id: number;
  kind:
    | 'ring'
    | 'slash'
    | 'melee_spark'
    | 'explosion'
    | 'heal'
    | 'roar'
    | 'dust'
    | 'enemy_skill'
    | 'lightning'
    | 'frost'
    | 'chain_link'
    | 'dash_slash'
    | 'taunt_ring'
    | 'build_burst'
    | 'ram_impact'
    | 'duel_clash';
  pos: Vec2;
  radius: number;
  color: string;
  age: number;
  duration: number;
  angle?: number;
}

export type BattleStatus = 'briefing' | 'playing' | 'paused' | 'decree' | 'victory' | 'defeat';

export interface BattleStats {
  deployedCount: number;
  lostCount: number;
  enemyKilled: number;
  enemyHeroesDefeated: number;
  towersDestroyed: number;
  combosTriggered: number;
  duelsWon: number;
  stars: number;
}

export interface HeroControlSnapshot {
  kind: HeroKind;
  name: string;
  hp: number;
  maxHp: number;
  shieldHp: number;
  rage: number;
  dashCd: number;
  ultCd: number;
  ultReady: boolean;
  stance: HeroStance;
  ultName: string;
  inDuel: boolean;
  canChallengeDuel: boolean;
  duelOpponentName: string | null;
  duelRemaining: number;
  duelMomentum: number;
  duelClashWindow: boolean;
}

export interface GameSnapshot {
  status: BattleStatus;
  defeatReason: 'timeout' | 'camp_fallen' | null;
  difficulty: DifficultyId;
  terrainArchetype: TerrainArchetype;
  terrainLabel: string;
  activeBonds: HeroBondDefinition[];
  outerGateHp: number;
  outerGateMaxHp: number;
  beaconCountdown: number | null;
  supply: number;
  maxSupply: number;
  supplyRate: number;
  timeRemaining: number;
  armedDeployKind: UnitKind | null;
  armedTactic: TacticId | null;
  armedHeroAction: 'dash' | 'ult' | null;
  selectedSquadId: number | null;
  selectedLabel: string | null;
  selectedBuildPadId: string | null;
  buildPads: BuildPadState[];
  focusedHeroKind: HeroKind | null;
  heroControl: HeroControlSnapshot | null;
  siegeAliveCount: number;
  deployMaxU: number;
  speedMultiplier: 1 | 1.5;
  playerCampHp: number;
  playerCampMaxHp: number;
  enemyCampHp: number;
  enemyCampMaxHp: number;
  captureOwner: TeamSide | 'neutral';
  captureProgress: number;
  captureLockRemaining: number;
  capturePointsSummary: Array<{ id: string; name: string; owner: TeamSide | 'neutral'; lockRemaining: number }>;
  morale: number;
  moraleHigh: boolean;
  eastWindActive: boolean;
  eastWindTimer: number;
  pendingDecrees: DecreeId[] | null;
  activeDecrees: DecreeId[];
  activeEventBanner: string | null;
  enemyAiStance: string;
  enemyDesperationActive: boolean;
  enemyCampShieldRemaining: number;
  enemyTelegraphCount: number;
  unitCooldowns: Record<string, number>;
  heroAlive: Record<string, boolean>;
  heroUltCooldowns: Record<string, number>;
  tacticCooldowns: Record<TacticId, number>;
  enemyHeroActive: string | null;
  stats: BattleStats;
}
