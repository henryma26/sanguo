import type {
  BuildPadConfig,
  CapturePointConfig,
  EnemyUnitKind,
  FactionId,
  MapBiome,
  StageDefinition,
  StageGimmick,
  TerrainArchetype,
  TerrainBarrier,
  TerrainCrossing,
  TerrainZone,
  TowerPlacement,
} from '../types';
import { getFactionInfo } from './factions';

interface StageTemplate {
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
  enemyCampLabel: string;
  granaryName: string;
  enemyCampHp: number;
  towerHp: number;
  enemySupplyRate: number;
  enemyHeroPool: EnemyUnitKind[];
  meritReward: number;
  tallyReward: number;
  hasBeacon?: boolean;
  isFinale?: boolean;
  finaleIndex?: 1 | 2;
}

function buildTerrainLayout(archetype: TerrainArchetype): {
  barriers: TerrainBarrier[];
  crossings: TerrainCrossing[];
  terrainZones: TerrainZone[];
  buildPads: BuildPadConfig[];
} {
  if (archetype === 'narrow_pass') {
    // ⛰ 極狹窄單線咽喉：上下懸崖絕壁封死，中路只得 136 闊狹道！
    return {
      barriers: [
        { id: 'cliff_n', kind: 'cliff', uMin: 295, uMax: 655, vMin: 0, vMax: 222 },
        { id: 'cliff_s', kind: 'cliff', uMin: 295, uMax: 655, vMin: 378, vMax: 600 },
      ],
      crossings: [{ u: 475, v: 300, width: 148, label: '一夫當關狹道' }],
      terrainZones: [
        { id: 'z_high_p', kind: 'highland', pos: { u: 252, v: 242 }, rx: 46, ry: 38, label: '⛰ 我方高台' },
        { id: 'z_forest_w', kind: 'forest', pos: { u: 248, v: 365 }, rx: 52, ry: 42, label: '🌲 峽口密林' },
        { id: 'z_high_e', kind: 'highland', pos: { u: 695, v: 240 }, rx: 48, ry: 40, label: '⛰ 敵軍高台' },
      ],
      buildPads: [
        { id: 'pad_rear_n', label: '北崖口營基', pos: { u: 262, v: 132 }, forward: false },
        { id: 'pad_rear_s', label: '南崖口營基', pos: { u: 262, v: 428 }, forward: false },
        { id: 'pad_fwd_n', label: '狹道西口營基', pos: { u: 372, v: 256 }, forward: true },
        { id: 'pad_fwd_s', label: '狹道東口營基', pos: { u: 582, v: 344 }, forward: true },
      ],
    };
  }

  if (archetype === 'three_lanes') {
    // 🌊 三路河道分進：河道貫穿南北，靠北／中／南三條木橋分兵拉扯！
    return {
      barriers: [
        { id: 'river_top', kind: 'river', uMin: 432, uMax: 498, vMin: 0, vMax: 84 },
        { id: 'river_upper', kind: 'river', uMin: 432, uMax: 498, vMin: 168, vMax: 254 },
        { id: 'river_lower', kind: 'river', uMin: 432, uMax: 498, vMin: 346, vMax: 424 },
        { id: 'river_bot', kind: 'river', uMin: 432, uMax: 498, vMin: 504, vMax: 600 },
      ],
      crossings: [
        { u: 465, v: 126, width: 80, label: '北路木橋' },
        { u: 465, v: 300, width: 88, label: '中路大橋' },
        { u: 465, v: 464, width: 78, label: '南路木橋' },
      ],
      terrainZones: [
        { id: 'z_forest_n', kind: 'forest', pos: { u: 350, v: 140 }, rx: 52, ry: 38, label: '🌲 北岸伏林' },
        { id: 'z_shallow_s', kind: 'shallow', pos: { u: 560, v: 448 }, rx: 64, ry: 44, label: '💧 南灘泥沼' },
        { id: 'z_high_mid', kind: 'highland', pos: { u: 342, v: 296 }, rx: 46, ry: 40, label: '⛰ 河岸高台' },
      ],
      buildPads: [
        { id: 'pad_rear_n', label: '北橋頭營基', pos: { u: 332, v: 120 }, forward: false },
        { id: 'pad_rear_s', label: '南橋頭營基', pos: { u: 332, v: 410 }, forward: false },
        { id: 'pad_fwd_n', label: '東岸北營基', pos: { u: 608, v: 142 }, forward: true },
        { id: 'pad_fwd_s', label: '東岸南營基', pos: { u: 590, v: 392 }, forward: true },
      ],
    };
  }

  if (archetype === 'fortress_gate') {
    // 🏯 實體城牆・兩階段破門攻城：必須撞爆【外城巨門】方能殺入內城！
    return {
      barriers: [
        { id: 'wall_n', kind: 'city_wall', uMin: 572, uMax: 616, vMin: 0, vMax: 238 },
        { id: 'wall_gate', kind: 'city_wall', uMin: 572, uMax: 616, vMin: 238, vMax: 362, opensWithGate: true },
        { id: 'wall_s', kind: 'city_wall', uMin: 572, uMax: 616, vMin: 362, vMax: 600 },
      ],
      crossings: [{ u: 594, v: 300, width: 120, label: '外城巨門' }],
      terrainZones: [
        { id: 'z_forest_nw', kind: 'forest', pos: { u: 376, v: 174 }, rx: 56, ry: 40, label: '🌲 城外伏林' },
        { id: 'z_high_sw', kind: 'highland', pos: { u: 416, v: 418 }, rx: 52, ry: 38, label: '⛰ 攻城高台' },
        { id: 'z_shallow_mid', kind: 'shallow', pos: { u: 522, v: 215 }, rx: 46, ry: 34, label: '💧 護城河淺灘' },
      ],
      buildPads: [
        { id: 'pad_rear_n', label: '攻城北營基', pos: { u: 325, v: 120 }, forward: false },
        { id: 'pad_rear_s', label: '攻城南營基', pos: { u: 325, v: 410 }, forward: false },
        { id: 'pad_fwd_n', label: '城前北營基', pos: { u: 515, v: 132 }, forward: true },
        { id: 'pad_fwd_s', label: '城前南營基', pos: { u: 515, v: 415 }, forward: true },
      ],
    };
  }

  // 🌾 開放兵法地形（密林伏兵 ＋ 高地箭台 ＋ 泥沼淺灘）
  return {
    barriers: [],
    crossings: [],
    terrainZones: [
      { id: 'z_forest_n', kind: 'forest', pos: { u: 412, v: 162 }, rx: 58, ry: 42, label: '🌲 北翼伏林' },
      { id: 'z_high_s', kind: 'highland', pos: { u: 418, v: 426 }, rx: 54, ry: 38, label: '⛰ 南翼高台' },
      { id: 'z_shallow_e', kind: 'shallow', pos: { u: 608, v: 288 }, rx: 56, ry: 44, label: '💧 淺灘泥沼' },
    ],
    buildPads: [
      { id: 'pad_rear_n', label: '北翼營基', pos: { u: 332, v: 120 }, forward: false },
      { id: 'pad_rear_s', label: '南翼營基', pos: { u: 332, v: 410 }, forward: false },
      { id: 'pad_fwd_n', label: '北前線營基', pos: { u: 608, v: 142 }, forward: true },
      { id: 'pad_fwd_s', label: '南前線營基', pos: { u: 572, v: 392 }, forward: true },
    ],
  };
}

function buildStage(tpl: StageTemplate): StageDefinition {
  const fInfo = getFactionInfo(tpl.faction);
  const terrain = buildTerrainLayout(tpl.terrainArchetype);

  const towers: TowerPlacement[] = [
    {
      id: 'player_camp',
      kind: 'player_camp',
      team: 'player',
      label: fInfo.campLabel,
      pos: { u: 105, v: 298 },
      maxHp: 3200,
      damage: 25,
      attackRange: 195,
      attackInterval: 1.12,
      rewardSupply: 0,
      isWood: false,
    },
    {
      id: 'ally_tower_n',
      kind: 'arrow_tower',
      team: 'player',
      label: `${fInfo.shortName}北哨`,
      pos: { u: 215, v: 158 },
      maxHp: 640,
      damage: 21,
      attackRange: 198,
      attackInterval: 1.05,
      rewardSupply: 0,
      isWood: true,
    },
    {
      id: 'ally_tower_s',
      kind: 'arrow_tower',
      team: 'player',
      label: `${fInfo.shortName}南哨`,
      pos: { u: 215, v: 442 },
      maxHp: 640,
      damage: 21,
      attackRange: 198,
      attackInterval: 1.05,
      rewardSupply: 0,
      isWood: true,
    },
    {
      id: 'enemy_camp',
      kind: 'enemy_camp',
      team: 'enemy',
      label: tpl.enemyCampLabel,
      pos: { u: 892, v: 298 },
      maxHp: tpl.enemyCampHp,
      damage: 30,
      attackRange: 205,
      attackInterval: 1.08,
      rewardSupply: 0,
      isWood: false,
    },
    {
      id: 'enemy_tower_n',
      kind: 'arrow_tower',
      team: 'enemy',
      label: '敵北箭樓',
      pos:
        tpl.terrainArchetype === 'narrow_pass'
          ? { u: 685, v: 220 }
          : tpl.terrainArchetype === 'fortress_gate'
            ? { u: 626, v: 175 }
            : { u: 766, v: 158 },
      maxHp: tpl.towerHp,
      damage: 25,
      attackRange: 210,
      attackInterval: 1.0,
      rewardSupply: 60,
      isWood: true,
    },
    {
      id: 'enemy_tower_s',
      kind: 'arrow_tower',
      team: 'enemy',
      label: '敵南箭樓',
      pos:
        tpl.terrainArchetype === 'narrow_pass'
          ? { u: 685, v: 382 }
          : tpl.terrainArchetype === 'fortress_gate'
            ? { u: 626, v: 425 }
            : { u: 766, v: 442 },
      maxHp: tpl.towerHp,
      damage: 25,
      attackRange: 210,
      attackInterval: 1.0,
      rewardSupply: 60,
      isWood: true,
    },
    {
      id: 'enemy_catapult',
      kind: 'catapult',
      team: 'enemy',
      label: '敵投石車',
      pos: tpl.terrainArchetype === 'narrow_pass' ? { u: 742, v: 300 } : { u: 734, v: 304 },
      maxHp: Math.round(tpl.towerHp * 0.9),
      damage: 58,
      attackRange: 258,
      attackInterval: 3.3,
      splashRadius: 65,
      rewardSupply: 75,
      isWood: true,
    },
  ];

  // Destructible Outer City Gate for Fortress Siege stages!
  if (tpl.terrainArchetype === 'fortress_gate') {
    towers.push({
      id: 'outer_gate',
      kind: 'outer_gate',
      team: 'enemy',
      label: '外城巨門',
      pos: { u: 594, v: 300 },
      maxHp: Math.round(tpl.enemyCampHp * 0.45),
      damage: 22,
      attackRange: 175,
      attackInterval: 1.25,
      rewardSupply: 140,
      isWood: true,
    });
  }

  // Optional Enemy Beacon Tower (timed reinforcement pressure!)
  if (tpl.hasBeacon) {
    towers.push({
      id: 'enemy_beacon',
      kind: 'enemy_beacon',
      team: 'enemy',
      label: '敵軍烽火台',
      pos: { u: 705, v: 472 },
      maxHp: Math.round(tpl.towerHp * 1.1),
      damage: 0,
      attackRange: 0,
      attackInterval: 99,
      rewardSupply: 110,
      isWood: true,
    });
  }

  // Stage-specific barricades for Hulao Pass / Baima!
  if (tpl.gimmick === 'hulao_barricade') {
    towers.push(
      {
        id: 'barricade_n',
        kind: 'barricade',
        team: 'enemy',
        label: '關前拒馬',
        pos: { u: 605, v: 264 },
        maxHp: 560,
        damage: 0,
        attackRange: 0,
        attackInterval: 99,
        rewardSupply: 50,
        isWood: true,
      },
      {
        id: 'barricade_s',
        kind: 'barricade',
        team: 'enemy',
        label: '關前拒馬',
        pos: { u: 605, v: 336 },
        maxHp: 560,
        damage: 0,
        attackRange: 0,
        attackInterval: 99,
        rewardSupply: 50,
        isWood: true,
      }
    );
  }

  // Single Granary vs Dual North/South Granaries (placed clear of barriers!)
  const isDual =
    (tpl.gimmick === 'guandu_dual_granary' || tpl.gimmick === 'finale_imperial') &&
    tpl.terrainArchetype !== 'narrow_pass';
  const granaryU = tpl.terrainArchetype === 'fortress_gate' ? 468 : tpl.terrainArchetype === 'three_lanes' ? 545 : 495;
  const capturePoints: CapturePointConfig[] = isDual
    ? [
        {
          id: 'granary_north',
          name: `${tpl.granaryName}・北`,
          pos: { u: granaryU, v: 146 },
          radius: 66,
          supplyBonusPerSecond: 3.6,
          expandedDeployMaxU: 560,
          lockDurationSeconds: 18,
        },
        {
          id: 'granary_south',
          name: `${tpl.granaryName}・南`,
          pos: { u: granaryU, v: 454 },
          radius: 66,
          supplyBonusPerSecond: 3.6,
          expandedDeployMaxU: 560,
          lockDurationSeconds: 18,
        },
      ]
    : [
        {
          id: 'mid_granary',
          name: tpl.granaryName,
          pos: { u: granaryU, v: 300 },
          radius: tpl.terrainArchetype === 'narrow_pass' ? 62 : 76,
          supplyBonusPerSecond: 5.0,
          expandedDeployMaxU: tpl.terrainArchetype === 'fortress_gate' ? 545 : 580,
          lockDurationSeconds: 20,
        },
      ];

  return {
    id: tpl.id,
    faction: tpl.faction,
    stageNumber: tpl.stageNumber,
    title: tpl.title,
    subtitle: tpl.subtitle,
    briefing: tpl.briefing,
    biome: tpl.biome,
    terrainArchetype: tpl.terrainArchetype,
    terrainLabel: tpl.terrainLabel,
    gimmick: tpl.gimmick,
    gimmickLabel: tpl.gimmickLabel,
    mapCoord: tpl.mapCoord,
    enemyFactionName: tpl.enemyFactionName,
    enemyCampLabel: tpl.enemyCampLabel,
    enemySupplyRate: tpl.enemySupplyRate,
    enemyHeroPool: tpl.enemyHeroPool,
    meritReward: tpl.meritReward,
    tallyReward: tpl.tallyReward,
    isFinale: tpl.isFinale,
    finaleIndex: tpl.finaleIndex,
    timeLimitSeconds: 300,
    startingSupply: 175,
    // v4.0: Tighter base passive supply (7.5/s) so winning early counters & holding the Granary (+5/s) truly matters!
    supplyPerSecond: 7.5,
    baseDeployMaxU: tpl.terrainArchetype === 'three_lanes' ? 415 : 425,
    playerCampPos: { u: 105, v: 298 },
    enemyCampPos: { u: 892, v: 298 },
    capturePoint: capturePoints[0],
    capturePoints,
    buildPads: terrain.buildPads,
    barriers: terrain.barriers,
    crossings: terrain.crossings,
    terrainZones: terrain.terrainZones,
    obstacles:
      tpl.terrainArchetype === 'open_tactics'
        ? [
            { pos: { u: 362, v: 196 }, radius: 32, kind: 'rock' },
            { pos: { u: 634, v: 446 }, radius: 32, kind: 'rock' },
          ]
        : [],
    towers,
    props: [],
    availableUnits: ['shield', 'spear', 'cavalry', 'archer'],
    availableHeroes: tpl.faction === 'wei' ? ['caocao', 'xiahou'] : tpl.faction === 'wu' ? ['sunce', 'zhouyu'] : ['guanyu', 'zhangfei'],
    availableTactics: ['rally', 'fire'],
  } as StageDefinition;
}

export const PHASE1_STAGES: StageDefinition[] = [
  // === SHU ===
  buildStage({
    id: 'shu_1',
    faction: 'shu',
    stageNumber: 1,
    title: '涿郡原野大戰',
    subtitle: '蜀漢・第一關',
    briefing: '桃園結義首戰！善用【北翼伏林】隱身伏擊（首擊×2）、【南翼高台】弓手增程與避開【淺灘泥沼】！穩住前期兵種相剋、奪下糧倉儲夠 300 糧再派關羽發起「一騎討」斬退敵將！',
    biome: 'map_zhuojun',
    terrainArchetype: 'open_tactics',
    terrainLabel: '🌲 伏兵原野（密林／高台／泥沼）',
    gimmick: 'normal_granary',
    gimmickLabel: '⚑ 中場糧倉爭奪・伏林高地博弈',
    mapCoord: { xPct: 16, yPct: 79 },
    enemyFactionName: '黃巾軍',
    enemyCampLabel: '黃巾大營',
    granaryName: '涿郡糧倉',
    enemyCampHp: 4200,
    towerHp: 580,
    enemySupplyRate: 10.6,
    enemyHeroPool: ['dengmao', 'chengyuanzhi'],
    meritReward: 160,
    tallyReward: 2,
  }),
  buildStage({
    id: 'shu_2',
    faction: 'shu',
    stageNumber: 2,
    title: '虎牢關狹道決戰',
    subtitle: '蜀漢・第二關',
    briefing: '【極狹窄單線峽谷】！上下懸崖封死只得中路一線咽喉，敵軍雙箭樓＋投石車＋滾木＋拒馬嚴密交火！切勿無腦堆兵被一炮清場，須以井闌車掩護、武將閃避突陣破局對抗鬼神【呂布】！',
    biome: 'map_guandu',
    terrainArchetype: 'narrow_pass',
    terrainLabel: '⛰ 一夫當關・極狹窄咽喉峽道',
    gimmick: 'hulao_barricade',
    gimmickLabel: '⛰ 單線窄道・拒馬滾木・鬼神呂布',
    mapCoord: { xPct: 24, yPct: 60 },
    enemyFactionName: '西涼董軍',
    enemyCampLabel: '虎牢關營',
    granaryName: '關前軍倉',
    enemyCampHp: 4800,
    towerHp: 680,
    enemySupplyRate: 11.8,
    enemyHeroPool: ['dengmao', 'enemy_lvbu'],
    meritReward: 220,
    tallyReward: 2,
  }),
  buildStage({
    id: 'shu_3',
    faction: 'shu',
    stageNumber: 3,
    title: '新野破門伐曹',
    subtitle: '蜀漢・第三關（蜀線終戰）',
    briefing: '【實體城牆・兩階段破門攻城】！曹軍築起厚實城牆與【外城巨門】，並派敵軍軍醫治療鐵桶陣！必須護送衝城車撞爆外城門，破門瞬間曹操將率精銳發動內城總反攻！',
    biome: 'map_chibi',
    terrainArchetype: 'fortress_gate',
    terrainLabel: '🏯 實體城牆・外城巨門兩階段攻城',
    gimmick: 'normal_granary',
    gimmickLabel: '🏯 撞破外城門・曹軍鐵桶軍醫陣',
    mapCoord: { xPct: 37, yPct: 69 },
    enemyFactionName: '曹魏先鋒',
    enemyCampLabel: '曹軍內城',
    granaryName: '城外糧倉',
    enemyCampHp: 5400,
    towerHp: 740,
    enemySupplyRate: 12.8,
    enemyHeroPool: ['enemy_xiahou', 'enemy_caocao'],
    meritReward: 280,
    tallyReward: 3,
    hasBeacon: true,
  }),

  // === WEI ===
  buildStage({
    id: 'wei_1',
    faction: 'wei',
    stageNumber: 1,
    title: '陳留三橋平賊',
    subtitle: '曹魏・第一關',
    briefing: '【三路河道分進】！大河隔開戰場，只得北、中、南三條木橋連通！敵帥會聲東擊西偷襲邊橋，且南岸【敵軍烽火台】限時召喚雙倍援軍，考驗主公分兵佈防與雙線拉扯！',
    biome: 'map_zhuojun',
    terrainArchetype: 'three_lanes',
    terrainLabel: '🌊 三路河道木橋・雙線聲東擊西',
    gimmick: 'normal_granary',
    gimmickLabel: '🌊 三橋分進・限時拆毀烽火台',
    mapCoord: { xPct: 26, yPct: 24 },
    enemyFactionName: '中原賊軍',
    enemyCampLabel: '賊軍大寨',
    granaryName: '陳留渡倉',
    enemyCampHp: 4200,
    towerHp: 580,
    enemySupplyRate: 10.8,
    enemyHeroPool: ['dengmao', 'chengyuanzhi'],
    meritReward: 165,
    tallyReward: 2,
    hasBeacon: true,
  }),
  buildStage({
    id: 'wei_2',
    faction: 'wei',
    stageNumber: 2,
    title: '白馬峽口解圍',
    subtitle: '曹魏・第二關',
    briefing: '【白馬狹道咽喉】！袁軍據守狹窄峽口並不斷滾下烈焰滾木，配合夏侯惇破營重斬與前線投石台反壓敵方陣線！',
    biome: 'map_guandu',
    terrainArchetype: 'narrow_pass',
    terrainLabel: '⛰ 白馬峽口・極狹窄單線死戰',
    gimmick: 'hulao_barricade',
    gimmickLabel: '⛰ 狹道死戰・中路滾木機關',
    mapCoord: { xPct: 50, yPct: 22 },
    enemyFactionName: '袁紹先鋒',
    enemyCampLabel: '白馬敵營',
    granaryName: '白馬渡倉',
    enemyCampHp: 4800,
    towerHp: 680,
    enemySupplyRate: 11.8,
    enemyHeroPool: ['chengyuanzhi', 'enemy_lvbu'],
    meritReward: 220,
    tallyReward: 2,
  }),
  buildStage({
    id: 'wei_3',
    faction: 'wei',
    stageNumber: 3,
    title: '官渡三路燒烏巢',
    subtitle: '曹魏・第三關（魏線終戰）',
    briefing: '【三路木橋＋南北雙倉】！官渡南北兩路大倉並立，同時奪下烏巢雙倉切斷袁軍補給，拆毀南岸烽火台奠定北方霸業！',
    biome: 'map_guandu',
    terrainArchetype: 'three_lanes',
    terrainLabel: '🌊 三路水陸・南北雙糧倉爭奪',
    gimmick: 'guandu_dual_granary',
    gimmickLabel: '🌊 三路雙倉・烽火台援軍倒數',
    mapCoord: { xPct: 72, yPct: 33 },
    enemyFactionName: '河北大軍',
    enemyCampLabel: '袁軍主營',
    granaryName: '烏巢倉',
    enemyCampHp: 5400,
    towerHp: 740,
    enemySupplyRate: 12.8,
    enemyHeroPool: ['dengmao', 'enemy_lvbu'],
    meritReward: 280,
    tallyReward: 3,
    hasBeacon: true,
  }),

  // === WU ===
  buildStage({
    id: 'wu_1',
    faction: 'wu',
    stageNumber: 1,
    title: '江東險峽立基',
    subtitle: '東吳・第一關',
    briefing: '【極狹窄江峽咽喉】！江東山峽險要只容單路推進，敵方箭樓居高臨下！利用江東雙璧（孫策＋周瑜）羈絆火攻破陣、高台弓兵反壓奪下江東水倉！',
    biome: 'map_chibi',
    terrainArchetype: 'narrow_pass',
    terrainLabel: '⛰ 江東險峽・單線窄道強攻',
    gimmick: 'normal_granary',
    gimmickLabel: '⛰ 狹道險峽・高台弓矢對射',
    mapCoord: { xPct: 77, yPct: 80 },
    enemyFactionName: '江東豪強',
    enemyCampLabel: '江東賊寨',
    granaryName: '江東水倉',
    enemyCampHp: 4200,
    towerHp: 580,
    enemySupplyRate: 10.6,
    enemyHeroPool: ['dengmao', 'chengyuanzhi'],
    meritReward: 165,
    tallyReward: 2,
  }),
  buildStage({
    id: 'wu_2',
    faction: 'wu',
    stageNumber: 2,
    title: '柴桑三橋演兵',
    subtitle: '東吳・第二關',
    briefing: '【三路水寨木橋＋借東風】！三條浮橋連通江心水寨，趁東風吹起時施放《火計連營》橫掃橋面曹軍！',
    biome: 'map_chibi',
    terrainArchetype: 'three_lanes',
    terrainLabel: '🌊 三路水寨浮橋・順風火攻',
    gimmick: 'chibi_east_wind',
    gimmickLabel: '🌬 借東風火海・三橋分兵偷襲',
    mapCoord: { xPct: 83, yPct: 60 },
    enemyFactionName: '江夏水師',
    enemyCampLabel: '水寨大營',
    granaryName: '柴桑軍倉',
    enemyCampHp: 4800,
    towerHp: 680,
    enemySupplyRate: 11.8,
    enemyHeroPool: ['chengyuanzhi', 'enemy_xiahou'],
    meritReward: 220,
    tallyReward: 2,
    hasBeacon: true,
  }),
  buildStage({
    id: 'wu_3',
    faction: 'wu',
    stageNumber: 3,
    title: '赤壁連營破水門',
    subtitle: '東吳・第三關（吳線終戰）',
    briefing: '【實體水寨城門＋赤壁東風】！曹操鐵索連船築起堅固水寨外門！先以衝城車與赤壁東風火攻撞爆外門，再與曹操決戰內寨！',
    biome: 'map_chibi',
    terrainArchetype: 'fortress_gate',
    terrainLabel: '🏯 鐵索水寨城門・東風火攻破門',
    gimmick: 'chibi_east_wind',
    gimmickLabel: '🏯 撞破水寨巨門・借東風連環火海',
    mapCoord: { xPct: 63, yPct: 66 },
    enemyFactionName: '曹魏南征軍',
    enemyCampLabel: '赤壁曹營',
    granaryName: '赤壁渡倉',
    enemyCampHp: 5400,
    towerHp: 740,
    enemySupplyRate: 12.8,
    enemyHeroPool: ['enemy_xiahou', 'enemy_caocao'],
    meritReward: 280,
    tallyReward: 3,
  }),
];

export function buildUnificationFinaleStages(chosenFaction: FactionId): StageDefinition[] {
  const fInfo = getFactionInfo(chosenFaction);
  const rivals: FactionId[] = (['wei', 'shu', 'wu'] as FactionId[]).filter((f) => f !== chosenFaction);

  const rivalConfig: Record<
    FactionId,
    { name: string; campLabel: string; capital: string; biome: MapBiome; bosses: EnemyUnitKind[] }
  > = {
    wei: { name: '曹魏帝國', campLabel: '許昌魏都', capital: '許昌', biome: 'map_guandu', bosses: ['enemy_xiahou', 'enemy_caocao'] },
    shu: { name: '蜀漢帝國', campLabel: '成都蜀都', capital: '成都', biome: 'map_zhuojun', bosses: ['enemy_guanyu', 'enemy_lvbu'] },
    wu: { name: '東吳帝國', campLabel: '建業吳都', capital: '建業', biome: 'map_chibi', bosses: ['enemy_sunce', 'enemy_lvbu'] },
  };

  const r1 = rivalConfig[rivals[0]];
  const r2 = rivalConfig[rivals[1]];

  return [
    buildStage({
      id: `finale_1_${chosenFaction}`,
      faction: chosenFaction,
      stageNumber: 1,
      title: `一統之戰・三路破${r1.capital}`,
      subtitle: `終局一・${fInfo.name}伐${getFactionInfo(rivals[0]).shortName}`,
      briefing: `三分天下已定！三路河橋＋南北雙倉＋烽火台齊發，正面攻破${r1.name}防線！`,
      biome: r1.biome,
      terrainArchetype: 'three_lanes',
      terrainLabel: '🌊 三路皇城外圍・雙倉烽火決戰',
      gimmick: 'finale_imperial',
      gimmickLabel: '👑 三路雙倉＋東風火勢・終局大戰',
      mapCoord: { xPct: 45, yPct: 47 },
      enemyFactionName: r1.name,
      enemyCampLabel: r1.campLabel,
      granaryName: '帝都倉',
      enemyCampHp: 6000,
      towerHp: 820,
      enemySupplyRate: 13.6,
      enemyHeroPool: r1.bosses,
      meritReward: 360,
      tallyReward: 4,
      hasBeacon: true,
      isFinale: true,
      finaleIndex: 1,
    }),
    buildStage({
      id: `finale_2_${chosenFaction}`,
      faction: chosenFaction,
      stageNumber: 2,
      title: `天下歸一・破門決戰${r2.capital}`,
      subtitle: `最終決戰・${fInfo.name}一統天下`,
      briefing: `最終皇城破門決戰！撞破堅不可摧嘅皇城巨門、迎戰雙重神將反撲，成就【${fInfo.name}一統天下】千古帝業！`,
      biome: r2.biome,
      terrainArchetype: 'fortress_gate',
      terrainLabel: '🏯 皇城實體巨門・兩階段終極決戰',
      gimmick: 'finale_imperial',
      gimmickLabel: '👑 破皇城巨門・神將一騎討終局',
      mapCoord: { xPct: 54, yPct: 44 },
      enemyFactionName: r2.name,
      enemyCampLabel: r2.campLabel,
      granaryName: '皇城玉倉',
      enemyCampHp: 6800,
      towerHp: 920,
      enemySupplyRate: 14.5,
      enemyHeroPool: r2.bosses,
      meritReward: 520,
      tallyReward: 6,
      hasBeacon: true,
      isFinale: true,
      finaleIndex: 2,
    }),
  ];
}
