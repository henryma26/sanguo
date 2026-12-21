import type { Container } from 'pixi.js';
import type { AnimationState, ArchetypeDef, CharacterDef, PartOverride } from '../../schemas';

export interface CharacterRenderState {
  state: AnimationState;
  /** Normalized progress [0..1] inside the active clip */
  normalizedTime: number;
  facing: 1 | -1;
  level: 1 | 2 | 3;
  /** > 0 triggers white hit flash */
  hitFlash: number;
  /** > 0 triggers golden ascension glow */
  upgradeFlash: number;
  /** Optional stage environmental tint (hardware multiply, zero extra filter cost) */
  envTint?: number;
  /** Optional [0..1] warm torchlight proximity for ground rim-bounce lighting */
  warmBounce?: number;
  /** Optional debug overlay: show foot origin (0,0) and bone pivots */
  showDebugBones?: boolean;
}

/**
 * Abstract Character Renderer contract decoupling simulation & scene views
 * from concrete animation runtimes (CutoutRigRenderer, SpriteSheetRenderer, SpineRenderer).
 *
 * All implementations MUST anchor the character's logical origin strictly at
 * foot center (0, 0) inside `view`.
 */
export interface ICharacterRenderer {
  readonly backend: 'cutout' | 'spritesheet' | 'spine';
  /** Root Pixi Container whose local (0, 0) is strictly the character's ground foot center */
  readonly view: Container;
  readonly characterDef: CharacterDef;
  readonly archetypeDef: ArchetypeDef;

  /** Lazy-load textures/atlases via ResourceManager */
  load(): Promise<void>;

  /** Sync pose, facing, hit-flash, and tier visuals for the current frame */
  sync(renderState: CharacterRenderState): void;

  /** Live Workbench tweak support: override part offset/pivot/scale/tint without reloading */
  applyPartOverride?(slot: string, override: Partial<PartOverride>): void;

  /** Release textures (decrements ref-count) and destroy Pixi display objects */
  dispose(): void;
}
