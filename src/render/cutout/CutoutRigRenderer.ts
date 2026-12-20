import { ColorMatrixFilter, Container, Graphics, Sprite } from 'pixi.js';
import type { LoadedCutoutAtlas, ResourceManager } from '../../core/ResourceManager';
import type { ArchetypeDef, BoneDef, CharacterDef, PartOverride } from '../../schemas';
import type { CharacterRenderState, ICharacterRenderer } from '../interfaces/ICharacterRenderer';
import { evaluateBoneClip } from './KeyframeEvaluator';

const DEG_TO_RAD = Math.PI / 180;

function parseHexColor(hex?: string): number {
  if (!hex) return 0xffffff;
  return parseInt(hex.replace('#', ''), 16);
}

interface BoneNode {
  def: BoneDef;
  container: Container;
  sprite: Sprite | null;
  override: PartOverride | null;
}

/**
 * Default Phase-1 Data-Driven Cutout Skeletal Renderer (PixiJS v8):
 * - Builds hierarchical bone containers from shared ArchetypeDef (polearm / archer / strategist)
 * - Maps character-specific transparent PNG atlas frames onto slots with per-part Tint, Pivot & Offset
 * - Strictly anchors foot center at local (0, 0)
 * - Supports tier weapon glow/tint progression (Lv.1 -> Lv.2 -> Lv.3), hit-flash white & Workbench debug overlay
 */
export class CutoutRigRenderer implements ICharacterRenderer {
  public readonly backend = 'cutout' as const;
  public readonly view = new Container();
  public readonly characterDef: CharacterDef;
  public readonly archetypeDef: ArchetypeDef;

  private readonly resources: ResourceManager;
  private readonly rigRoot = new Container();
  private readonly auraGfx = new Graphics();
  private readonly debugGfx = new Graphics();
  private readonly bones = new Map<string, BoneNode>();
  private readonly hitFilter = new ColorMatrixFilter();

  private atlas: LoadedCutoutAtlas | null = null;
  private loaded = false;
  private disposed = false;

  constructor(characterDef: CharacterDef, archetypeDef: ArchetypeDef, resources: ResourceManager) {
    this.characterDef = characterDef;
    this.archetypeDef = archetypeDef;
    this.resources = resources;

    this.hitFilter.brightness(2.8, false);

    this.view.sortableChildren = true;
    this.auraGfx.zIndex = -10;
    this.rigRoot.zIndex = 0;
    this.rigRoot.sortableChildren = true;
    this.debugGfx.zIndex = 999;

    this.view.addChild(this.auraGfx, this.rigRoot, this.debugGfx);
  }

  public async load(): Promise<void> {
    if (this.loaded || this.disposed) return;
    this.atlas = await this.resources.acquireCutoutAtlas(this.characterDef.visual.atlasPath);
    if (this.disposed) {
      this.resources.release(`cutout:${this.characterDef.visual.atlasPath}`);
      return;
    }
    this.buildHierarchy();
    this.loaded = true;
  }

  private buildHierarchy(): void {
    if (!this.atlas) return;
    this.rigRoot.removeChildren();
    this.bones.clear();

    const globalTint = parseHexColor(this.characterDef.visual.tint);

    // 1. Create containers & sprites for every bone in the Archetype
    for (const boneDef of this.archetypeDef.bones) {
      const container = new Container();
      container.sortableChildren = true;
      container.zIndex = boneDef.zIndex;
      container.position.set(boneDef.x, boneDef.y);
      container.rotation = boneDef.rotation * DEG_TO_RAD;
      container.scale.set(boneDef.scaleX, boneDef.scaleY);

      let sprite: Sprite | null = null;
      const slotName = boneDef.slot;
      const override = slotName ? this.characterDef.visual.parts[slotName] ?? null : null;
      const frameKey = override?.frame ?? slotName;

      if (frameKey && this.atlas.frames.has(frameKey)) {
        const tex = this.atlas.frames.get(frameKey)!;
        const atlasPivot = this.atlas.pivots.get(frameKey);
        sprite = new Sprite(tex);
        const px = override?.pivotX ?? atlasPivot?.x ?? boneDef.pivotX;
        const py = override?.pivotY ?? atlasPivot?.y ?? boneDef.pivotY;
        sprite.anchor.set(px, py);
        sprite.position.set(override?.offsetX ?? 0, override?.offsetY ?? 0);
        sprite.scale.set(override?.scaleX ?? 1, override?.scaleY ?? 1);
        sprite.tint = override?.tint ? parseHexColor(override.tint) : globalTint;
        container.addChild(sprite);
      }

      this.bones.set(boneDef.id, {
        def: boneDef,
        container,
        sprite,
        override: override ? { ...override } : null,
      });
    }

    // 2. Wire parent-child skeletal hierarchy
    for (const node of this.bones.values()) {
      if (node.def.parent && this.bones.has(node.def.parent)) {
        this.bones.get(node.def.parent)!.container.addChild(node.container);
      } else {
        this.rigRoot.addChild(node.container);
      }
    }
  }

  public applyPartOverride(slot: string, patch: Partial<PartOverride>): void {
    for (const node of this.bones.values()) {
      if (node.def.slot !== slot || !node.sprite) continue;
      const current: PartOverride = node.override ?? {
        frame: slot,
        offsetX: 0,
        offsetY: 0,
        scaleX: 1,
        scaleY: 1,
      };
      const merged: PartOverride = { ...current, ...patch };
      node.override = merged;
      node.sprite.position.set(merged.offsetX, merged.offsetY);
      node.sprite.scale.set(merged.scaleX, merged.scaleY);
      if (merged.pivotX !== undefined || merged.pivotY !== undefined) {
        node.sprite.anchor.set(
          merged.pivotX ?? node.sprite.anchor.x,
          merged.pivotY ?? node.sprite.anchor.y
        );
      }
      if (merged.tint) {
        node.sprite.tint = parseHexColor(merged.tint);
      }
    }
  }

  public sync(renderState: CharacterRenderState): void {
    if (!this.loaded || this.disposed) return;

    const clip = this.archetypeDef.clips[renderState.state];
    const baseScale = this.characterDef.visual.scale;
    this.rigRoot.scale.set(baseScale * renderState.facing, baseScale);

    // Hit flash white via Pixi ColorMatrixFilter
    if (renderState.hitFlash > 0.01) {
      if (!this.rigRoot.filters || this.rigRoot.filters.length === 0) {
        this.rigRoot.filters = [this.hitFilter];
      }
    } else if (this.rigRoot.filters && this.rigRoot.filters.length > 0) {
      this.rigRoot.filters = [];
    }

    // Evaluate all bone keyframes for the current normalized time
    const tierTints = this.characterDef.visual.tierWeaponTints;
    for (const node of this.bones.values()) {
      const pose = evaluateBoneClip(clip, node.def.id, renderState.normalizedTime);
      node.container.position.set(node.def.x + pose.x, node.def.y + pose.y);
      node.container.rotation = (node.def.rotation + pose.rotation) * DEG_TO_RAD;
      node.container.scale.set(node.def.scaleX * pose.scaleX, node.def.scaleY * pose.scaleY);
      node.container.alpha = pose.alpha;

      // Apply Lv.1 / Lv.2 / Lv.3 weapon aura tint without changing hero body size!
      if (node.def.slot === 'weapon' && node.sprite && tierTints) {
        const tintHex = tierTints[renderState.level - 1];
        if (tintHex) {
          node.sprite.tint = parseHexColor(tintHex);
        }
      }
    }

    // Ground contact shadow + tier aura + golden upgrade pillar (anchored at foot (0,0))
    this.auraGfx.clear();
    // Soft contact shadow directly under planted boots (0,0)
    this.auraGfx.ellipse(0, 2, 24 * baseScale, 8.5 * baseScale).fill({ color: 0x050308, alpha: 0.55 });

    const accentHex = parseHexColor(this.characterDef.visual.accentColor);
    if (renderState.level >= 2) {
      const pulse = 0.25 + 0.14 * Math.sin(renderState.normalizedTime * Math.PI * 2);
      const r = (renderState.level === 3 ? 31 : 25) * baseScale;
      this.auraGfx
        .ellipse(0, 1, r, r * 0.42)
        .stroke({ width: renderState.level === 3 ? 3 : 2, color: accentHex, alpha: 0.65 + pulse });
    }
    if (renderState.upgradeFlash > 0.01) {
      const u = renderState.upgradeFlash;
      this.auraGfx
        .rect(-20 * baseScale, -110 * baseScale, 40 * baseScale, 110 * baseScale)
        .fill({ color: 0xfef08a, alpha: u * 0.35 });
    }

    // Optional Workbench debug overlay showing (0,0) foot origin & bone pivots
    this.debugGfx.clear();
    if (renderState.showDebugBones) {
      this.debugGfx.moveTo(-14, 0).lineTo(14, 0).stroke({ width: 1.5, color: 0x22c55e, alpha: 0.95 });
      this.debugGfx.moveTo(0, -14).lineTo(0, 14).stroke({ width: 1.5, color: 0x22c55e, alpha: 0.95 });
      this.debugGfx.circle(0, 0, 3.5).fill({ color: 0x22c55e });

      for (const node of this.bones.values()) {
        const localPos = this.view.toLocal(node.container.getGlobalPosition());
        this.debugGfx.circle(localPos.x, localPos.y, 2.5).fill({ color: 0xfacc15, alpha: 0.9 });
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.loaded) {
      this.resources.release(`cutout:${this.characterDef.visual.atlasPath}`);
    }
    this.bones.clear();
    this.view.destroy({ children: true });
  }
}
