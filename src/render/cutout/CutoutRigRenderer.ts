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
function multiplyTint(a: number, b: number): number {
  if (a === 0xffffff) return b;
  if (b === 0xffffff) return a;
  const r = Math.round((((a >> 16) & 0xff) * ((b >> 16) & 0xff)) / 255);
  const g = Math.round((((a >> 8) & 0xff) * ((b >> 8) & 0xff)) / 255);
  const bl = Math.round(((a & 0xff) * (b & 0xff)) / 255);
  return (r << 16) | (g << 8) | bl;
}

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

    this.hitFilter.resolution = 'inherit';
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
      container.rotation = (boneDef.rotation + (override?.rotation ?? 0)) * DEG_TO_RAD;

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

    // 2. Wire parent-child skeletal hierarchy.
    // 'back' drawLayer bones keep their skeletal parent for transforms (composed manually in sync)
    // but mount directly under rigRoot behind the whole body (e.g. capes trailing behind the legs).
    for (const node of this.bones.values()) {
      if (node.def.drawLayer === 'back') {
        node.container.zIndex = -10;
        this.rigRoot.addChild(node.container);
      } else if (node.def.parent && this.bones.has(node.def.parent)) {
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

    // Evaluate all bone keyframes + stage environmental tinting (zero extra filters!)
    const globalTint = parseHexColor(this.characterDef.visual.tint);
    const envTint = renderState.envTint ?? 0xffffff;
    const tierTints = this.characterDef.visual.tierWeaponTints;
    for (const node of this.bones.values()) {
      const pose = evaluateBoneClip(clip, node.def.id, renderState.normalizedTime);
      node.container.position.set(node.def.x + pose.x, node.def.y + pose.y);
      node.container.rotation = (node.def.rotation + (node.override?.rotation ?? 0) + pose.rotation) * DEG_TO_RAD;
      node.container.scale.set(node.def.scaleX * pose.scaleX, node.def.scaleY * pose.scaleY);
      node.container.alpha = pose.alpha;

      if (node.sprite) {
        let basePartTint = node.override?.tint ? parseHexColor(node.override.tint) : globalTint;
        // Apply Lv.1 / Lv.2 / Lv.3 weapon aura tint without changing hero body size!
        if (node.def.slot === 'weapon' && tierTints) {
          const tintHex = tierTints[renderState.level - 1];
          if (tintHex) {
            basePartTint = parseHexColor(tintHex);
          }
        }
        node.sprite.tint = renderState.hitFlash > 0.01 ? 0xffffff : multiplyTint(basePartTint, envTint);
      }
    }

    // Second pass: 'back' drawLayer bones live outside the skeletal subtree, so compose their
    // world transform using exact 2D forward kinematics from parent -> child (excluding rigRoot).
    for (const node of this.bones.values()) {
      if (node.def.drawLayer !== 'back') continue;
      const pose = evaluateBoneClip(clip, node.def.id, renderState.normalizedTime);
      const chain: Container[] = [];
      let p: Container | null = node.def.parent ? (this.bones.get(node.def.parent)?.container ?? null) : null;
      while (p && p !== this.rigRoot) {
        chain.unshift(p);
        p = p.parent;
      }
      let wx = 0;
      let wy = 0;
      let wrot = 0;
      let wsx = 1;
      let wsy = 1;
      for (const c of chain) {
        const cosR = Math.cos(wrot);
        const sinR = Math.sin(wrot);
        wx += c.x * wsx * cosR - c.y * wsy * sinR;
        wy += c.x * wsx * sinR + c.y * wsy * cosR;
        wrot += c.rotation;
        wsx *= c.scale.x;
        wsy *= c.scale.y;
      }
      const lx = node.def.x + pose.x;
      const ly = node.def.y + pose.y;
      const cosR = Math.cos(wrot);
      const sinR = Math.sin(wrot);
      node.container.position.set(
        wx + lx * wsx * cosR - ly * wsy * sinR,
        wy + lx * wsx * sinR + ly * wsy * cosR
      );
      node.container.rotation = wrot + (node.def.rotation + pose.rotation) * DEG_TO_RAD;
      node.container.scale.set(wsx * node.def.scaleX * pose.scaleX, wsy * node.def.scaleY * pose.scaleY);
      node.container.alpha = pose.alpha;
    }

    // Ground contact shadow + subtle warm torchlight bounce + refined UR aura (anchored at foot (0,0))
    this.auraGfx.clear();
    const nowT = performance.now() * 0.001;
    const accentHex = parseInt(this.characterDef.visual.accentColor.replace('#', ''), 16);
    const tierBoost = renderState.level; // 1, 2, or 3
    const warmBounce = Math.max(0, Math.min(1, renderState.warmBounce ?? 0));

    // Warm brazier bounce light hugging the stone floor under the boots
    if (warmBounce > 0.05) {
      const bounceFlicker = 0.88 + 0.12 * Math.sin(nowT * 8.5);
      this.auraGfx
        .ellipse(0, 3.5, 34, 12.5)
        .fill({ color: 0xf59e0b, alpha: 0.14 * warmBounce * bounceFlicker });
    }

    // Deep grounded double-layer Contact Shadow (cool twilight indigo-charcoal) directly under planted boots
    this.auraGfx.ellipse(0, 3, 31, 11.5).fill({ color: 0x050912, alpha: 0.42 });
    this.auraGfx.ellipse(0, 2, 21.5, 7.6).fill({ color: 0x03050a, alpha: 0.78 });
    this.auraGfx.ellipse(-6, 1.5, 7, 3).fill({ color: 0x020308, alpha: 0.55 });
    this.auraGfx.ellipse(6, 1.5, 7, 3).fill({ color: 0x020308, alpha: 0.55 });

    // Ambient hero-class UR prestige aura (restrained alpha so hero integrates cleanly into dusk valley)
    const archId = this.archetypeDef.id;
    if (archId === 'strategist') {
      // Subtle mystical Bagua array behind Zhuge Liang
      const rad = 26 + tierBoost * 3.5;
      const cy = -38;
      this.auraGfx.circle(0, cy, rad).stroke({ width: 1.2, color: 0x7dd3fc, alpha: 0.16 + tierBoost * 0.06 });
      this.auraGfx.circle(0, cy, rad * 0.72).stroke({ width: 0.9, color: 0xcffafe, alpha: 0.14 + tierBoost * 0.05 });
      for (let i = 0; i < 8; i++) {
        const ang = nowT * 0.8 + (i * Math.PI) / 4;
        const x1 = Math.cos(ang) * (rad * 0.75);
        const y1 = cy + Math.sin(ang) * (rad * 0.75);
        const x2 = Math.cos(ang) * (rad * 1.04);
        const y2 = cy + Math.sin(ang) * (rad * 1.04);
        this.auraGfx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 1.5, color: 0x7dd3fc, alpha: 0.24 + tierBoost * 0.08 });
      }
      for (let k = 0; k < 2; k++) {
        const oa = nowT * 2.0 + k * Math.PI;
        this.auraGfx.circle(Math.cos(oa) * (rad + 3), cy + Math.sin(oa) * (rad * 0.52), 2.2 + tierBoost * 0.4).fill({
          color: 0xe0f2fe,
          alpha: 0.62,
        });
      }
    } else if (archId === 'polearm') {
      // Rising Emerald Dragon Spirit Wisps around Guan Yu
      for (let i = 0; i < 2 + tierBoost; i++) {
        const u = (nowT * 0.72 + i * 0.29) % 1;
        const wx = Math.sin(u * Math.PI * 3 + i * 1.8) * (17 + tierBoost * 3);
        const wy = -6 - u * (68 + tierBoost * 8);
        const a = Math.sin(u * Math.PI) * (0.3 + tierBoost * 0.09);
        this.auraGfx.circle(wx, wy, 2.8 + (1 - u) * 2.2).fill({ color: 0x34d399, alpha: a });
        this.auraGfx.circle(wx, wy, 1.3).fill({ color: 0xfef08a, alpha: a });
      }
    } else if (archId === 'archer') {
      // Subtle Golden Phoenix Embers around Huang Zhong
      for (let i = 0; i < 2 + tierBoost; i++) {
        const u = (nowT * 0.85 + i * 0.27) % 1;
        const wx = Math.cos(u * Math.PI * 2.6 + i * 2.1) * (18 + tierBoost * 3);
        const wy = -8 - u * (64 + tierBoost * 7);
        const a = Math.sin(u * Math.PI) * (0.32 + tierBoost * 0.09);
        this.auraGfx.circle(wx, wy, 2.4 + (1 - u) * 1.8).fill({ color: 0xfbbf24, alpha: a });
      }
    }

    // Tier evolution pedestal halo ring (Lv.2 / Lv.3)
    if (renderState.level >= 2) {
      const pulse = 0.16 + 0.12 * Math.sin(nowT * 4.2);
      const r = renderState.level === 3 ? 31 : 26;
      this.auraGfx
        .ellipse(0, 1.5, r, r * 0.4)
        .stroke({ width: renderState.level === 3 ? 2.4 : 1.5, color: accentHex, alpha: 0.5 + pulse });
    }
    if (renderState.upgradeFlash > 0.01) {
      const u = renderState.upgradeFlash;
      this.auraGfx.rect(-22, -114, 44, 114).fill({ color: 0xfef08a, alpha: u * 0.35 });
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
