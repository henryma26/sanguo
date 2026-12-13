import { buildUnificationFinaleStages, PHASE1_STAGES } from '../data/campaign';
import { FORMATIONS, PLAYABLE_HERO_LIST, TACTICS, TROOP_TECH, UNITS } from '../data/units';
import type {
  BattleLoadoutModifiers,
  CoreTroopKind,
  FactionId,
  FormationId,
  HeroKind,
  StageDefinition,
  TacticId,
} from '../types';

export interface SaveState {
  merit: number;
  tallies: number;
  activeFaction: FactionId;
  unificationFaction: FactionId | null;
  unifiedChampion: FactionId | null;
  clearedStages: Record<string, number>;
  claimedChestMilestones: number[];
  troopLevels: Record<CoreTroopKind, number>;
  troopElites: Record<CoreTroopKind, boolean>;
  unlockedFormations: FormationId[];
  selectedFormation: FormationId;
  unlockedTactics: TacticId[];
  equippedTactics: [TacticId, TacticId];
  ownedHeroes: Partial<Record<HeroKind, number>>;
  equippedHeroes: Record<FactionId, [HeroKind, HeroKind]>;
  pityCounter: number;
}

export interface GachaPullResult {
  heroKind: HeroKind;
  isNew: boolean;
  newStars: number;
  bonusMerit: number;
}

const STORAGE_KEY = 'three_kingdoms_offense_save_v2';

function createInitialSave(): SaveState {
  return {
    merit: 220, // Starter merit to immediately try Troop Upgrades, Formations, or Zhuge Liang / Guo Jia!
    tallies: 3,
    activeFaction: 'shu',
    unificationFaction: null,
    unifiedChampion: null,
    clearedStages: {},
    claimedChestMilestones: [],
    troopLevels: { shield: 1, spear: 1, cavalry: 1, archer: 1 },
    troopElites: { shield: false, spear: false, cavalry: false, archer: false },
    unlockedFormations: ['yulin'],
    selectedFormation: 'yulin',
    // Unlock Liu Bei (rally), Fire Attack (fire), and Pang Tong (chain) right from start so players can test Chain+Fire Combo immediately!
    unlockedTactics: ['rally', 'fire', 'chain'],
    equippedTactics: ['fire', 'chain'],
    ownedHeroes: {
      guanyu: 1,
      zhangfei: 1,
      caocao: 1,
      xiahou: 1,
      sunce: 1,
      zhouyu: 1,
    },
    equippedHeroes: {
      shu: ['guanyu', 'zhangfei'],
      wei: ['caocao', 'xiahou'],
      wu: ['sunce', 'zhouyu'],
    },
    pityCounter: 0,
  };
}

export class PlayerProgressStore {
  public state: SaveState;
  private listeners = new Set<() => void>();

  constructor() {
    this.state = this.load();
  }

  private load(): SaveState {
    const base = createInitialSave();
    try {
      const raw = window.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<SaveState>;
      return {
        ...base,
        ...parsed,
        troopLevels: { ...base.troopLevels, ...(parsed.troopLevels ?? {}) },
        troopElites: { ...base.troopElites, ...(parsed.troopElites ?? {}) },
        ownedHeroes: { ...base.ownedHeroes, ...(parsed.ownedHeroes ?? {}) },
        equippedHeroes: { ...base.equippedHeroes, ...(parsed.equippedHeroes ?? {}) },
      };
    } catch {
      return base;
    }
  }

  private save(): void {
    try {
      window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors in sandboxed iframes
    }
    this.listeners.forEach((fn) => fn());
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public setActiveFaction(faction: FactionId): void {
    this.state.activeFaction = faction;
    this.save();
  }

  public getPhase1ClearedCount(): number {
    return PHASE1_STAGES.filter((s) => (this.state.clearedStages[s.id] ?? 0) > 0).length;
  }

  public getFactionClearedCount(faction: FactionId): number {
    return PHASE1_STAGES.filter((s) => s.faction === faction && (this.state.clearedStages[s.id] ?? 0) > 0).length;
  }

  public isThreeKingdomsAchieved(): boolean {
    return this.getPhase1ClearedCount() >= PHASE1_STAGES.length;
  }

  public getTotalStars(): number {
    return Object.values(this.state.clearedStages).reduce((sum, s) => sum + s, 0);
  }

  public isStageUnlocked(stage: StageDefinition): boolean {
    if (stage.isFinale) {
      if (!this.isThreeKingdomsAchieved() || !this.state.unificationFaction) return false;
      if (stage.finaleIndex === 1) return true;
      const finale1 = buildUnificationFinaleStages(this.state.unificationFaction)[0];
      return (this.state.clearedStages[finale1.id] ?? 0) > 0;
    }
    if (stage.stageNumber === 1) return true;
    const prevId = `${stage.faction}_${stage.stageNumber - 1}`;
    return (this.state.clearedStages[prevId] ?? 0) > 0;
  }

  public chooseUnificationFaction(faction: FactionId): boolean {
    if (!this.isThreeKingdomsAchieved()) return false;
    this.state.unificationFaction = faction;
    this.save();
    return true;
  }

  public recordStageVictory(stage: StageDefinition, stars: number): { meritEarned: number; talliesEarned: number; firstClear: boolean } {
    const prevStars = this.state.clearedStages[stage.id] ?? 0;
    const firstClear = prevStars === 0;
    const bestStars = Math.max(prevStars, stars);
    this.state.clearedStages[stage.id] = bestStars;

    // Full reward on first clear, generous replay farming (55% merit + 1 tally on 3-star replay)
    const meritEarned = firstClear ? stage.meritReward : Math.round(stage.meritReward * 0.55);
    const talliesEarned = firstClear ? stage.tallyReward : stars >= 3 ? 1 : 0;
    this.state.merit += meritEarned;
    this.state.tallies += talliesEarned;

    if (stage.isFinale && stage.finaleIndex === 2 && this.state.unificationFaction) {
      this.state.unifiedChampion = this.state.unificationFaction;
    }

    this.save();
    return { meritEarned, talliesEarned, firstClear };
  }

  public upgradeTroop(kind: CoreTroopKind): boolean {
    const lv = this.state.troopLevels[kind];
    if (lv >= 5) return false;
    const cost = TROOP_TECH[kind].levelCosts[lv - 1];
    if (this.state.merit < cost) return false;
    this.state.merit -= cost;
    this.state.troopLevels[kind] = lv + 1;
    this.save();
    return true;
  }

  public unlockTroopElite(kind: CoreTroopKind): boolean {
    if (this.state.troopElites[kind]) return false;
    if (this.state.troopLevels[kind] < 2) return false;
    const cost = TROOP_TECH[kind].eliteCostMerit;
    if (this.state.merit < cost) return false;
    this.state.merit -= cost;
    this.state.troopElites[kind] = true;
    this.save();
    return true;
  }

  public unlockOrSelectFormation(id: FormationId): boolean {
    if (this.state.unlockedFormations.includes(id)) {
      this.state.selectedFormation = id;
      this.save();
      return true;
    }
    const cost = FORMATIONS[id].costMerit;
    if (this.state.merit < cost) return false;
    this.state.merit -= cost;
    this.state.unlockedFormations.push(id);
    this.state.selectedFormation = id;
    this.save();
    return true;
  }

  public equipHero(faction: FactionId, slot: 0 | 1, hero: HeroKind): boolean {
    if ((this.state.ownedHeroes[hero] ?? 0) <= 0) return false;
    const pair: [HeroKind, HeroKind] = [...this.state.equippedHeroes[faction]] as [HeroKind, HeroKind];
    const otherSlot = slot === 0 ? 1 : 0;
    if (pair[otherSlot] === hero) {
      // Swap positions if already equipped in the other slot
      pair[otherSlot] = pair[slot];
    }
    pair[slot] = hero;
    this.state.equippedHeroes[faction] = pair;
    this.save();
    return true;
  }

  /** Friendly Single-Player Gacha: Spend 1 or 5 Tiger Tallies to recruit & star-up Heroes (★1 -> ★5) */
  public pullGacha(count: 1 | 5): GachaPullResult[] | null {
    if (this.state.tallies < count) return null;
    this.state.tallies -= count;

    const results: GachaPullResult[] = [];
    for (let i = 0; i < count; i++) {
      this.state.pityCounter++;
      let picked: HeroKind;

      // Guaranteed SSR/UR (or unowned Zhao Yun / Lu Bu) on every 5th pull!
      const unowned = PLAYABLE_HERO_LIST.filter((h) => (this.state.ownedHeroes[h] ?? 0) === 0);
      if (this.state.pityCounter >= 5) {
        this.state.pityCounter = 0;
        if (unowned.length > 0) {
          picked = unowned[Math.floor(Math.random() * unowned.length)];
        } else {
          const rarePool: HeroKind[] = ['lvbu', 'zhaoyun', 'guanyu', 'caocao', 'sunce', 'zhouyu'];
          picked = rarePool[Math.floor(Math.random() * rarePool.length)];
        }
      } else {
        const roll = Math.random();
        if (roll < 0.14) {
          picked = 'lvbu';
        } else if (roll < 0.34) {
          picked = 'zhaoyun';
        } else {
          const pool: HeroKind[] = ['guanyu', 'zhangfei', 'caocao', 'xiahou', 'sunce', 'zhouyu'];
          picked = pool[Math.floor(Math.random() * pool.length)];
        }
      }

      const prevStars = this.state.ownedHeroes[picked] ?? 0;
      const isNew = prevStars === 0;
      let newStars = prevStars;
      let bonusMerit = 0;
      if (prevStars < 5) {
        newStars = prevStars + 1;
        this.state.ownedHeroes[picked] = newStars;
      } else {
        bonusMerit = UNITS[picked].rarity === 'UR' ? 160 : 90;
        this.state.merit += bonusMerit;
      }

      results.push({ heroKind: picked, isNew, newStars, bonusMerit });
    }

    this.save();
    return results;
  }

  public claimStarChest(milestoneStars: number, meritAmt: number, tallyAmt: number): boolean {
    if (this.state.claimedChestMilestones.includes(milestoneStars)) return false;
    if (this.getTotalStars() < milestoneStars) return false;
    this.state.claimedChestMilestones.push(milestoneStars);
    this.state.merit += meritAmt;
    this.state.tallies += tallyAmt;
    this.save();
    return true;
  }

  public unlockTactic(id: TacticId): boolean {
    if (this.state.unlockedTactics.includes(id)) return true;
    const cost = TACTICS[id].costMerit;
    if (this.state.merit < cost) return false;
    this.state.merit -= cost;
    this.state.unlockedTactics.push(id);
    this.save();
    return true;
  }

  public equipTactic(slot: 0 | 1, id: TacticId): boolean {
    if (!this.state.unlockedTactics.includes(id)) return false;
    const pair: [TacticId, TacticId] = [...this.state.equippedTactics] as [TacticId, TacticId];
    const other = slot === 0 ? 1 : 0;
    if (pair[other] === id) {
      pair[other] = pair[slot];
    }
    pair[slot] = id;
    this.state.equippedTactics = pair;
    this.save();
    return true;
  }

  public computeLoadoutModifiers(faction: FactionId): BattleLoadoutModifiers {
    return {
      faction,
      formation: this.state.selectedFormation,
      equippedHeroes: [...this.state.equippedHeroes[faction]] as [HeroKind, HeroKind],
      equippedTactics: [...this.state.equippedTactics] as [TacticId, TacticId],
      troopLevels: { ...this.state.troopLevels },
      troopElites: { ...this.state.troopElites },
      heroStars: { ...this.state.ownedHeroes },
    };
  }
}
