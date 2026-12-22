import { ColorMatrixFilter, Container, Graphics, Sprite } from 'pixi.js';
import type { LoadedSpritesheetAtlas, ResourceManager } from '../../core/ResourceManager';
import type { ArchetypeDef, CharacterDef } from '../../schemas';
import type { CharacterRenderState, ICharacterRenderer } from '../interfaces/ICharacterRenderer';

/**
 * Optional Frame-by-Frame Spritesheet Renderer implementing ICharacterRenderer.
 * Plays standard Texture Atlas PNG + JSON packages (e.g., guan_yu_atlas.json, huang_zhong_atlas.json, zhuge_liang_atlas.json)
 * while maintaining the exact (0, 0) foot origin contract.
 */
export class SpriteSheetRenderer implements ICharacterRenderer {
  public readonly backend = 'spritesheet' as const;
  public readonly view = new Container();
  public readonly characterDef: CharacterDef;
  public readonly archetypeDef: ArchetypeDef;

  private readonly resources: ResourceManager;
  private readonly atlasPath: string;
  private readonly sprite = new Sprite();
  private readonly shadowGfx = new Graphics();
  private readonly debugGfx = new Graphics();
  private readonly hitFilter = new ColorMatrixFilter();

  private atlas: LoadedSpritesheetAtlas | null = null;
  private loaded = false;
  private disposed = false;

  constructor(
    characterDef: CharacterDef,
    archetypeDef: ArchetypeDef,
    resources: ResourceManager,
    atlasPathOverride?: string
  ) {
    this.characterDef = characterDef;
    this.archetypeDef = archetypeDef;
    this.resources = resources;
    this.atlasPath = atlasPathOverride ?? characterDef.visual.spritesheetAtlasPath ?? characterDef.visual.atlasPath;

    this.hitFilter.resolution = 'inherit';
    this.hitFilter.brightness(2.8, false);
    this.view.sortableChildren = true;
    this.shadowGfx.zIndex = -10;
    this.sprite.zIndex = 0;
    this.debugGfx.zIndex = 999;
    this.view.addChild(this.shadowGfx, this.sprite, this.debugGfx);
  }

  public async load(): Promise<void> {
    if (this.loaded || this.disposed) return;
    this.atlas = await this.resources.acquireSpritesheetAtlas(this.atlasPath);
    if (this.disposed) {
      this.resources.release(`sheet:${this.atlasPath}`);
      return;
    }
    this.loaded = true;
  }

  public sync(renderState: CharacterRenderState): void {
    if (!this.loaded || !this.atlas || this.disposed) return;

    const animFrames =
      this.atlas.animations.get(renderState.state) ?? this.atlas.animations.get('idle');
    if (!animFrames || animFrames.length === 0) return;

    const idx = Math.min(animFrames.length - 1, Math.floor(renderState.normalizedTime * animFrames.length));
    const entry = animFrames[idx];
    this.sprite.texture = entry.texture;
    this.sprite.anchor.set(entry.pivot.x, entry.pivot.y);

    // Normalize padded spritesheet cell heights (220px vs 384px) so visible hero matches ~72px on 1000x600 pedestals
    const targetHeight = 148 * this.characterDef.visual.scale;
    const normScale = entry.texture.height > 0 ? targetHeight / entry.texture.height : 0.45;
    this.sprite.scale.set(normScale * renderState.facing, normScale);
    this.sprite.position.set(0, 6);

    if (renderState.hitFlash > 0.01) {
      if (!this.sprite.filters || this.sprite.filters.length === 0) {
        this.sprite.filters = [this.hitFilter];
      }
      this.sprite.tint = 0xffffff;
    } else {
      if (this.sprite.filters && this.sprite.filters.length > 0) {
        this.sprite.filters = [];
      }
      this.sprite.tint = renderState.envTint ?? 0xffffff;
    }

    const warmBounce = Math.max(0, Math.min(1, renderState.warmBounce ?? 0));
    this.shadowGfx.clear();
    if (warmBounce > 0.05) {
      this.shadowGfx.ellipse(0, 3, 30 * this.characterDef.visual.scale, 11 * this.characterDef.visual.scale).fill({
        color: 0xf59e0b,
        alpha: 0.14 * warmBounce,
      });
    }
    this.shadowGfx.ellipse(0, 2.5, 29 * this.characterDef.visual.scale, 10.5 * this.characterDef.visual.scale).fill({
      color: 0x050912,
      alpha: 0.42,
    });
    this.shadowGfx.ellipse(0, 2, 20 * this.characterDef.visual.scale, 7 * this.characterDef.visual.scale).fill({
      color: 0x03050a,
      alpha: 0.76,
    });

    this.debugGfx.clear();
    if (renderState.showDebugBones) {
      this.debugGfx.moveTo(-14, 0).lineTo(14, 0).stroke({ width: 1.5, color: 0x22c55e });
      this.debugGfx.moveTo(0, -14).lineTo(0, 14).stroke({ width: 1.5, color: 0x22c55e });
      this.debugGfx.circle(0, 0, 3.5).fill({ color: 0x22c55e });
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.loaded) {
      this.resources.release(`sheet:${this.atlasPath}`);
    }
    this.view.destroy({ children: true });
  }
}
