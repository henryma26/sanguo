import type { OutpostDefinition, OutpostKind, SiegeUnitKind } from '../types';

export const OUTPOST_LIST: OutpostKind[] = [
  'arrow_tower',
  'outpost_barracks',
  'catapult',
  'outpost_medic',
];

export const SIEGE_LIST: SiegeUnitKind[] = ['ram', 'siege_tower'];

export const OUTPOST_DEFS: Record<OutpostKind, OutpostDefinition> = {
  arrow_tower: {
    kind: 'arrow_tower',
    name: '連弩箭樓',
    icon: '🏹',
    cost: 75,
    upgradeCost: 85,
    maxHp: 560,
    upgradeHp: 880,
    desc: '高速連射箭矢，有效攔截敵方側翼輕騎與步兵。',
    lv2Desc: '升級【火矢雙連弩】：攻速提升並一次齊發 2 支火箭！',
    color: '#22c55e',
  },
  outpost_barracks: {
    kind: 'outpost_barracks',
    name: '前線兵營',
    icon: '⛺',
    cost: 95,
    upgradeCost: 95,
    maxHp: 640,
    upgradeHp: 960,
    desc: '每 13 秒免費訓練 2 名盾兵／槍兵就地出擊推進！',
    lv2Desc: '升級【精銳大營】：每 11 秒自動派出 3 名精銳步兵！',
    color: '#38bdf8',
  },
  catapult: {
    kind: 'catapult',
    name: '攻城投石台',
    icon: '🪨',
    cost: 115,
    upgradeCost: 110,
    maxHp: 500,
    upgradeHp: 780,
    desc: '超遠程（350射程）投擲火石，對敵方箭樓、拒馬與大營造成重創！',
    lv2Desc: '升級【霹靂車】：更大爆炸半徑與 1.5× 破城威力！',
    color: '#f97316',
  },
  outpost_medic: {
    kind: 'outpost_medic',
    name: '軍醫大帳',
    icon: '💚',
    cost: 80,
    upgradeCost: 80,
    maxHp: 540,
    upgradeHp: 820,
    desc: '持續治療周圍我方士兵、武將與攻城車，並清除灼燒狀態。',
    lv2Desc: '升級【華佗醫營】：治療量倍增並賦予我軍短暫加速光環！',
    color: '#4ade80',
  },
};
