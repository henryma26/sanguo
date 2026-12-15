import { buildUnificationFinaleStages, PHASE1_STAGES } from '../data/campaign';
import { DIFFICULTIES, FORMATIONS, PLAYABLE_HERO_LIST, TACTICS, TROOP_TECH, UNITS } from '../data/units';
import type {
  BattleLoadoutModifiers,
  CoreTroopKind,
  DifficultyId,
  FactionId,
  FormationId,
  HeroKind,
  StageDefinition,
  TacticId,
  TroopBranchId,
} from '../types';

export interface SaveState {
  merit: number;
  tallies: number;
  activeFaction: FactionId;
  selectedDifficulty: DifficultyId;
  unificationFaction: FactionId | null;
  unifiedChampion: FactionId | null;
  clearedStages: Record<string, number>;
  shuraClearedStages: Record<string, boolean>;
  claimedChestMilestones: number[];
  troopLevels: Record<CoreTroopKind, number>;
  troopElites: Record<CoreTroopKind, boolean>;
  troopBranches: Partial<Record<CoreTroopKind, TroopBranchId>>;
  unlockedBranches: Record<CoreTroopKind, TroopBranchId[]>;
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

const STORAGE_KEY = 'three_kingdoms_offense_save_v4';

function createInitialSave(): SaveState {
  return {
    merit: 260, // Starter merit to try Troop Upgrades, Dual Branches, Formations, or Strategists!
    tallies: 3,
    activeFaction: 'shu',
    selectedDifficulty: 'normal',
    unificationFaction: null,
    unifiedChampion: null,
    clearedStages: {},
    shuraClearedStages: {},
    claimedChestMilestones: [],
    troopLevels: { shield: 1, spear: 1, cavalry: 1, archer: 1 },
    troopElites: { shield: false, spear: false, cavalry: false, archer: false },
    troopBranches: {},
    unlockedBranches: { shield: [], spear: [], cavalry: [], archer: [] },
    unlockedFormations: ['yulin'],
    selectedFormation: 'yulin',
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
      const raw =
        window.localStorage?.getItem(STORAGE_KEY) ??
        window.localStorage?.getItem('three_kingdoms_offense_save_v2');
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<SaveState>;
      const mergedElites = { ...base.troopElites, ...(parsed.troopElites ?? {}) };
      const mergedBranches: Partial<Record<CoreTroopKind, TroopBranchId>> = { ...(parsed.troopBranches ?? {}) };
      const mergedUnlocked: Record<CoreTroopKind, TroopBranchId[]> = {
        shield: [...(parsed.unlockedBranches?.shield ?? [])],
        spear: [...(parsed.unlockedBranches?.spear ?? [])],
        cavalry: [...(parsed.unlockedBranches?.cavalry ?? [])],
        archer: [...(parsed.unlockedBranches?.archer ?? [])],
      };
      // Migrate legacy v2/v3 troopElites into Branch A cleanly
      for (const k of ['shield', 'spear', 'cavalry', 'archer'] as CoreTroopKind[]) {
        if (mergedElites[k] && !mergedUnlocked[k].includes('a')) {
          mergedUnlocked[k].push('a');
          if (!mergedBranches[k]) mergedBranches[k] = 'a';
        }
      }
      return {
        ...base,
        ...parsed,
        selectedDifficulty: parsed.selectedDifficulty ?? 'normal',
        shuraClearedStages: { ...(parsed.shuraClearedStages ?? {}) },
        troopLevels: { ...base.troopLevels, ...(parsed.troopLevels ?? {}) },
        troopElites: mergedElites,
        troopBranches: mergedBranches,
        unlockedBranches: mergedUnlocked,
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

  public setDifficulty(diff: DifficultyId): void {
    this.state.selectedDifficulty = diff;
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

  public recordStageVictory(
    stage: StageDefinition,
    stars: number,
    difficulty: DifficultyId = this.state.selectedDifficulty
  ): { meritEarned: number; talliesEarned: number; firstClear: boolean } {
    const prevStars = this.state.clearedStages[stage.id] ?? 0;
    const firstClear = prevStars === 0;
    const bestStars = Math.max(prevStars, stars);
    this.state.clearedStages[stage.id] = bestStars;
    if (difficulty === 'shura') {
      this.state.shuraClearedStages[stage.id] = true;
    }

    const diffCfg = DIFFICULTIES[difficulty];
    const baseMerit = firstClear ? stage.meritReward : Math.round(stage.meritReward * 0.55);
    const meritEarned = Math.round(baseMerit * diffCfg.meritMult);
    const talliesEarned = (firstClear ? stage.tallyReward : stars >= 3 ? 1 : 0) + diffCfg.bonusTally;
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
    return this.unlockOrSelectTroopBranch(kind, 'a');
  }

  public unlockOrSelectTroopBranch(kind: CoreTroopKind, branch: TroopBranchId): boolean {
    const unlocked = this.state.unlockedBranches[kind] ?? [];
    if (unlocked.includes(branch)) {
      this.state.troopBranches[kind] = branch;
      this.state.troopElites[kind] = true;
      this.save();
      return true;
    }
    if (this.state.troopLevels[kind] < 2) return false;
    const cost = TROOP_TECH[kind].branches[branch].costMerit;
    if (this.state.merit < cost) return false;
    this.state.merit -= cost;
    this.state.unlockedBranches[kind] = [...unlocked, branch];
    this.state.troopBranches[kind] = branch;
    this.state.troopElites[kind] = true;
    this.save();
    return true;
  }

  public getTroopDisplayName(kind: CoreTroopKind): string {
    const b = this.state.troopBranches[kind];
    if (b) return TROOP_TECH[kind].branches[b].name;
    return TROOP_TECH[kind].name;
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
      difficulty: this.state.selectedDifficulty,
      formation: this.state.selectedFormation,
      equippedHeroes: [...this.state.equippedHeroes[faction]] as [HeroKind, HeroKind],
      equippedTactics: [...this.state.equippedTactics] as [TacticId, TacticId],
      troopLevels: { ...this.state.troopLevels },
      troopElites: { ...this.state.troopElites },
      troopBranches: { ...this.state.troopBranches },
      heroStars: { ...this.state.ownedHeroes },
    };
  }
}
