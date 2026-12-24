import archerJson from './archetypes/archer.json';
import polearmJson from './archetypes/polearm.json';
import strategistJson from './archetypes/strategist.json';
import charactersManifest from './characters/manifest.json';
import skillsJson from './skills/skills.json';
import enemiesJson from './stages/enemies.json';
import stage1ShuJson from './stages/stage1_shu.json';
import stage2AltarJson from './stages/stage2_altar.json';
import stage3WheatJson from './stages/stage3_wheat.json';
import stage4ChibiJson from './stages/stage4_chibi.json';
import stage5ChangbanJson from './stages/stage5_changban.json';
import stage6HulaoJson from './stages/stage6_hulao_grand.json';
import {
  ArchetypeSchema,
  CharacterSchema,
  EnemyArchetypeSchema,
  SkillSchema,
  StageSchema,
  type ArchetypeDef,
  type CharacterDef,
  type EnemyArchetypeDef,
  type SkillDef,
  type StageDef,
} from '../schemas';
import type { SimulationDataRegistry } from '../simulation/TowerDefenseSimulation';

export interface GameDataBundle extends SimulationDataRegistry {
  stages: Map<string, StageDef>;
  defaultStage: StageDef;
}

let cachedBundle: GameDataBundle | null = null;

/**
 * Loads and Zod-validates all archetypes, characters, skills, enemies, and stages.
 * Guarantees fail-fast schema integrity before booting simulation or renderers.
 */
export function loadGameDataBundle(): GameDataBundle {
  if (cachedBundle) return cachedBundle;

  const archetypes = new Map<string, ArchetypeDef>();
  for (const raw of [polearmJson, archerJson, strategistJson]) {
    const parsed = ArchetypeSchema.parse(raw);
    archetypes.set(parsed.id, parsed);
  }

  const skills = new Map<string, SkillDef>();
  for (const raw of skillsJson) {
    const parsed = SkillSchema.parse(raw);
    skills.set(parsed.id, parsed);
  }

  const characters = new Map<string, CharacterDef>();
  for (const raw of charactersManifest) {
    const parsed = CharacterSchema.parse(raw);
    characters.set(parsed.id, parsed);
  }

  const enemies = new Map<string, EnemyArchetypeDef>();
  for (const raw of enemiesJson) {
    const parsed = EnemyArchetypeSchema.parse(raw);
    enemies.set(parsed.id, parsed);
  }

  const stages = new Map<string, StageDef>();
  const stage1 = StageSchema.parse(stage1ShuJson);
  const stage2 = StageSchema.parse(stage2AltarJson);
  const stage3 = StageSchema.parse(stage3WheatJson);
  const stage4 = StageSchema.parse(stage4ChibiJson);
  const stage5 = StageSchema.parse(stage5ChangbanJson);
  const stage6 = StageSchema.parse(stage6HulaoJson);
  stages.set(stage1.id, stage1);
  stages.set(stage2.id, stage2);
  stages.set(stage3.id, stage3);
  stages.set(stage4.id, stage4);
  stages.set(stage5.id, stage5);
  stages.set(stage6.id, stage6);

  cachedBundle = {
    archetypes,
    characters,
    skills,
    enemies,
    stages,
    defaultStage: stage1,
  };
  return cachedBundle;
}
