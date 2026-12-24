import { z } from 'zod';

export const FactionSchema = z.enum(['shu', 'wei', 'wu', 'yellow_turban', 'neutral']);
export type Faction = z.infer<typeof FactionSchema>;

export const CharacterRaritySchema = z.enum(['R', 'SR', 'SSR', 'UR']);
export type CharacterRarity = z.infer<typeof CharacterRaritySchema>;

export const CharacterStatsSchema = z.object({
  maxHp: z.number().positive().default(1000),
  attack: z.number().positive(),
  attackSpeed: z.number().positive(), // attacks per second
  range: z.number().positive(),
  critChance: z.number().min(0).max(1).default(0.1),
  critMultiplier: z.number().min(1).default(1.6),
  armorPen: z.number().min(0).max(1).default(0),
  deployCost: z.number().min(0),
  upgradeCosts: z.tuple([z.number().positive(), z.number().positive()]),
});
export type CharacterStats = z.infer<typeof CharacterStatsSchema>;

export const PartOverrideSchema = z.object({
  frame: z.string().min(1),
  tint: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  offsetX: z.number().default(0),
  offsetY: z.number().default(0),
  pivotX: z.number().min(0).max(1).optional(),
  pivotY: z.number().min(0).max(1).optional(),
  scaleX: z.number().default(1),
  scaleY: z.number().default(1),
  rotation: z.number().optional(),
});
export type PartOverride = z.infer<typeof PartOverrideSchema>;

export const CharacterVisualSchema = z.object({
  renderer: z.enum(['cutout', 'spritesheet', 'spine']).default('cutout'),
  /** Path under public/ (e.g. assets/characters/guan_yu_cutout.json) */
  atlasPath: z.string().min(1),
  /** Optional alternate spritesheet atlas for comparing or switching backends */
  spritesheetAtlasPath: z.string().optional(),
  /** Optional painted portrait path for deploy cards & hero skill dock */
  portraitPath: z.string().optional(),
  /** Uniform display scale anchored at foot origin (0, 0) */
  scale: z.number().positive().default(1),
  /** Global optional tint */
  tint: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  /** Accent glow color for HUD & tier rings */
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  /** Slot-to-atlas-frame mapping + per-slot tint/pivot/offset overrides */
  parts: z.record(z.string(), PartOverrideSchema).default({}),
  /** Optional weapon tint progression across Lv.1 / Lv.2 / Lv.3 without changing hero size */
  tierWeaponTints: z.tuple([z.string(), z.string(), z.string()]).optional(),
});
export type CharacterVisual = z.infer<typeof CharacterVisualSchema>;

export const CharacterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  faction: FactionSchema,
  rarity: CharacterRaritySchema.default('SSR'),
  archetypeId: z.string().min(1),
  roleTag: z.string().min(1),
  styleTag: z.string().min(1),
  basicSkillId: z.string().min(1),
  ultimateSkillId: z.string().min(1),
  stats: CharacterStatsSchema,
  visual: CharacterVisualSchema,
  audio: z.object({
    attackSfx: z.string().default('clash'),
    ultimateSfx: z.string().default('horn'),
    deploySfx: z.string().default('horn'),
  }),
});
export type CharacterDef = z.infer<typeof CharacterSchema>;
