import { z } from 'zod';

export const Vec2Schema = z.object({
  x: z.number(),
  y: z.number(),
});
export type Vec2 = z.infer<typeof Vec2Schema>;

export const PedestalSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  hint: z.string().min(1),
  pos: Vec2Schema,
  elevation: z.number().int().min(0).max(2).optional(),
});
export type PedestalDef = z.infer<typeof PedestalSchema>;

export const EnemyArchetypeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  isBoss: z.boolean().default(false),
  hp: z.number().positive(),
  speed: z.number().positive(),
  armor: z.number().min(0).max(0.85).default(0),
  reward: z.number().int().positive(),
  leakDamage: z.number().int().positive().default(1),
  scale: z.number().positive().default(1),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  weapon: z.enum(['spear', 'shield', 'bow', 'cavalry', 'greataxe', 'staff', 'bomb', 'mace', 'ram', 'banner', 'halberd']),
  ability: z.enum(['healer', 'bomber', 'ironclad', 'ram', 'splitter', 'warlord']).optional(),
});
export type EnemyArchetypeDef = z.infer<typeof EnemyArchetypeSchema>;

export const WaveGroupSchema = z.object({
  enemyId: z.string().min(1),
  count: z.number().int().positive(),
  interval: z.number().positive(),
  startDelay: z.number().min(0).default(0),
  lane: z.number().int().min(0).optional(),
});

export const TrapSchema = z.object({
  id: z.string().min(1),
  pos: Vec2Schema,
  cost: z.number().int().min(0).default(45),
  damage: z.number().positive().default(260),
  radius: z.number().positive().default(135),
  cooldown: z.number().positive().default(25),
});
export type TrapDef = z.infer<typeof TrapSchema>;

export const WaveDefSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1),
  announcement: z.string().min(1),
  clearBonus: z.number().int().min(0),
  groups: z.array(WaveGroupSchema).min(1),
});
export type WaveDef = z.infer<typeof WaveDefSchema>;

export const StagePropSchema = z.object({
  type: z.enum(['pine_tree', 'yt_banner']),
  x: z.number(),
  y: z.number(),
  scale: z.number().default(1),
  flipX: z.boolean().optional(),
  phase: z.number().optional(),
});
export type StagePropDef = z.infer<typeof StagePropSchema>;

export const StageSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  route: z.enum(['shu', 'wei', 'wu']),
  worldWidth: z.number().positive(),
  worldHeight: z.number().positive(),
  startingGold: z.number().int().min(0),
  maxLives: z.number().int().positive(),
  mapTexturePath: z.string().min(1),
  bgmPath: z.string().min(1),
  spawnPos: Vec2Schema.optional(),
  gatePos: Vec2Schema.optional(),
  braziers: z.array(Vec2Schema).default([]),
  path: z.array(Vec2Schema).min(2),
  paths: z.array(z.array(Vec2Schema).min(2)).optional(),
  traps: z.array(TrapSchema).optional(),
  props: z.array(StagePropSchema).optional(),
  pedestals: z.array(PedestalSchema).min(1),
  allowedHeroIds: z.array(z.string().min(1)).min(1),
  waves: z.array(WaveDefSchema).min(1),
});
export type StageDef = z.infer<typeof StageSchema>;
