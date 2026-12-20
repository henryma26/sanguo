import type { ResourceManager } from '../../core/ResourceManager';
import type { ArchetypeDef, CharacterDef } from '../../schemas';
import type { ICharacterRenderer } from '../interfaces/ICharacterRenderer';
import { CutoutRigRenderer } from './CutoutRigRenderer';
import { SpineRenderer } from './SpineRenderer';
import { SpriteSheetRenderer } from './SpriteSheetRenderer';

export function createCharacterRenderer(
  characterDef: CharacterDef,
  archetypeDef: ArchetypeDef,
  resources: ResourceManager,
  backendOverride?: 'cutout' | 'spritesheet' | 'spine'
): ICharacterRenderer {
  const mode = backendOverride ?? characterDef.visual.renderer;
  switch (mode) {
    case 'spritesheet':
      return new SpriteSheetRenderer(characterDef, archetypeDef, resources);
    case 'spine':
      return new SpineRenderer(characterDef, archetypeDef, resources);
    case 'cutout':
    default:
      return new CutoutRigRenderer(characterDef, archetypeDef, resources);
  }
}
