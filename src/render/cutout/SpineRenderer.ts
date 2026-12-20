import { Container } from 'pixi.js';
import type { ResourceManager } from '../../core/ResourceManager';
import type { ArchetypeDef, CharacterDef } from '../../schemas';
import type { CharacterRenderState, ICharacterRenderer } from '../interfaces/ICharacterRenderer';
import { CutoutRigRenderer } from './CutoutRigRenderer';

/**
 * Reserved Spine Runtime Adapter Slot (ICharacterRenderer).
 *
 * When upgrading to `@esotericsoftware/spine-pixi-v8` in production,
 * swap the internals of this class to load `.skel`/`.json` + `.atlas` Spine assets
 * and drive `spine.state.setAnimation(...)` from `renderState.state` without
 * touching a single line inside `src/simulation/`.
 *
 * Until Spine assets are installed, gracefully falls back to `CutoutRigRenderer`.
 */
export class SpineRenderer implements ICharacterRenderer {
  public readonly backend = 'spine' as const;
  public readonly view = new Container();
  public readonly characterDef: CharacterDef;
  public readonly archetypeDef: ArchetypeDef;

  private readonly fallback: CutoutRigRenderer;

  constructor(characterDef: CharacterDef, archetypeDef: ArchetypeDef, resources: ResourceManager) {
    this.characterDef = characterDef;
    this.archetypeDef = archetypeDef;
    this.fallback = new CutoutRigRenderer(characterDef, archetypeDef, resources);
    this.view.addChild(this.fallback.view);
  }

  public async load(): Promise<void> {
    await this.fallback.load();
  }

  public sync(renderState: CharacterRenderState): void {
    this.fallback.sync(renderState);
  }

  public dispose(): void {
    this.fallback.dispose();
    this.view.destroy({ children: true });
  }
}
