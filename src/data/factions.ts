import type { FactionId } from '../types';

export interface FactionInfo {
  id: FactionId;
  name: string;
  shortName: string;
  title: string;
  color: string;
  accentColor: string;
  playable: boolean;
  campLabel: string;
  starterHeroes: [string, string];
}

export const FACTIONS: FactionInfo[] = [
  {
    id: 'shu',
    name: '蜀漢',
    shortName: '蜀',
    title: '興復漢室・仁義之師',
    color: '#15803d',
    accentColor: '#4ade80',
    playable: true,
    campLabel: '蜀軍大營',
    starterHeroes: ['關羽', '張飛'],
  },
  {
    id: 'wei',
    name: '曹魏',
    shortName: '魏',
    title: '挾天子令・虎豹雄師',
    color: '#1d4ed8',
    accentColor: '#93c5fd',
    playable: true,
    campLabel: '魏軍大營',
    starterHeroes: ['曹操', '夏侯惇'],
  },
  {
    id: 'wu',
    name: '東吳',
    shortName: '吳',
    title: '據守江東・水陸奇兵',
    color: '#b91c1c',
    accentColor: '#fca5a5',
    playable: true,
    campLabel: '吳軍大營',
    starterHeroes: ['孫策', '周瑜'],
  },
];

export function getFactionInfo(id: FactionId): FactionInfo {
  return FACTIONS.find((f) => f.id === id) ?? FACTIONS[0];
}
