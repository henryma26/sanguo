import { z } from 'zod';

export const SkillDeliverySchema = z.enum(['melee_arc', 'projectile', 'chain_lightning', 'aoe_strike', 'arrow_rain']);
export type SkillDelivery = z.infer<typeof SkillDeliverySchema>;

export const VfxStyleSchema = z.object({
  type: z.enum([
    'slash_arc',
    'arrow_trail',
    'lightning_bolt',
    'meteor_burst',
    'dragon_wave',
    'arrow_rain',
    'giant_arrow',
    'storm_spear',
    'dragon_spear',
    'roar_wave',
    'imperial_swords',
    'shockwave',
  ]),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  size: z.number().positive().default(1),
  duration: z.number().positive().default(0.35),
  particleCount: z.number().int().min(0).max(60).default(10),
});
export type VfxStyleDef = z.infer<typeof VfxStyleSchema>;

export const SkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  icon: z.string().min(1),
  description: z.string().min(1),
  delivery: SkillDeliverySchema,
  damageMultiplier: z.number().positive().default(1),
  bossDamageMultiplier: z.number().positive().default(1),
  cooldown: z.number().min(0).default(0),
  aoeRadius: z.number().min(0).default(0),
  maxTargets: z.number().int().positive().default(1),
  projectileSpeed: z.number().positive().optional(),
  pierceCount: z.number().int().min(0).default(0),
  slowFactor: z.number().min(0).max(0.9).default(0),
  slowDuration: z.number().min(0).default(0),
  stunDuration: z.number().min(0).default(0),
  knockbackForce: z.number().min(0).default(0),
  armorBreak: z.number().min(0).max(0.8).default(0),
  sfx: z.string().default('clash'),
  vfx: VfxStyleSchema,
});
export type SkillDef = z.infer<typeof SkillSchema>;
