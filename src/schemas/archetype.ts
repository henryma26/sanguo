import { z } from 'zod';

export const AnimationStateSchema = z.enum(['idle', 'attack', 'ultimate', 'hit', 'death']);
export type AnimationState = z.infer<typeof AnimationStateSchema>;

export const EasingTypeSchema = z.enum(['linear', 'easeIn', 'easeOut', 'easeInOut', 'backOut']);
export type EasingType = z.infer<typeof EasingTypeSchema>;

export const BoneDefSchema = z.object({
  id: z.string().min(1),
  parent: z.string().nullable(),
  /** Local offset relative to parent bone (or character foot origin (0,0) when parent is null) */
  x: z.number(),
  y: z.number(),
  /** Default rest rotation in degrees */
  rotation: z.number().default(0),
  scaleX: z.number().default(1),
  scaleY: z.number().default(1),
  /** Rendering draw order (higher renders in front) */
  zIndex: z.number().default(0),
  /** 'back' renders the part behind the whole body while its transform still follows the skeletal parent */
  drawLayer: z.enum(['back']).optional(),
  /** Optional default sprite slot bound to this bone */
  slot: z.string().optional(),
  /** Normalized pivot [0..1] for the sprite on this bone */
  pivotX: z.number().min(0).max(1).default(0.5),
  pivotY: z.number().min(0).max(1).default(0.5),
});
export type BoneDef = z.infer<typeof BoneDefSchema>;

export const BoneTransformKeySchema = z.object({
  x: z.number().optional(),
  y: z.number().optional(),
  rotation: z.number().optional(),
  scaleX: z.number().optional(),
  scaleY: z.number().optional(),
  alpha: z.number().min(0).max(1).optional(),
});
export type BoneTransformKey = z.infer<typeof BoneTransformKeySchema>;

export const KeyframeSchema = z.object({
  /** Normalized time [0..1] inside the clip duration */
  time: z.number().min(0).max(1),
  easing: EasingTypeSchema.default('easeInOut'),
  bones: z.record(z.string(), BoneTransformKeySchema),
});
export type KeyframeDef = z.infer<typeof KeyframeSchema>;

export const AnimationClipSchema = z.object({
  duration: z.number().positive(),
  loop: z.boolean().default(false),
  /** Normalized hit frame [0..1] when simulation fires damage / projectile */
  hitFrame: z.number().min(0).max(1).optional(),
  keyframes: z.array(KeyframeSchema).min(2),
});
export type AnimationClipDef = z.infer<typeof AnimationClipSchema>;

export const ArchetypeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.enum(['melee', 'ranged', 'strategist']),
  /** Foot origin is strictly (0,0); positive Y goes down in Pixi/screen space */
  origin: z.object({ x: z.literal(0), y: z.literal(0) }),
  bones: z.array(BoneDefSchema).min(1),
  clips: z.object({
    idle: AnimationClipSchema,
    attack: AnimationClipSchema,
    ultimate: AnimationClipSchema,
    hit: AnimationClipSchema,
    death: AnimationClipSchema,
  }),
});
export type ArchetypeDef = z.infer<typeof ArchetypeSchema>;
