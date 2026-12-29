import { ColorMatrixFilter, Container, Graphics, Matrix, Sprite, Texture } from 'pixi.js';
import type { LoadedCutoutAtlas, ResourceManager } from '../../core/ResourceManager';
import type { ArchetypeDef, BoneDef, CharacterDef, PartOverride } from '../../schemas';
import type { CharacterRenderState, ICharacterRenderer } from '../interfaces/ICharacterRenderer';
import { evaluateBoneClip } from './KeyframeEvaluator';

const DEG_TO_RAD = Math.PI / 180;

/**
 * Arm placement is solved from two painted joints, not from a copied atlas pivot.
 * Shoulder = centroid of the top 22% of opaque pixels. Hand = centroid of the
 * bottom 28%. Archer and strategist keep the reference hero's rendered joints.
 * Polearm fists are solved each frame onto that hero's painted shaft, because
 * the shared hand sockets sit beside the haft on every polearm atlas.
 */
interface ArmSocket {
  shoulder: { x: number; y: number };
  hand: { x: number; y: number };
  offsetX: number;
  offsetY: number;
}

const ARM_SOCKETS: Record<string, Record<string, ArmSocket>> = {
  polearm: {
    front_arm: { shoulder: { x: 4.31, y: -7.28 }, hand: { x: 0.51, y: 40.55 }, offsetX: 0, offsetY: -4 },
    back_arm: { shoulder: { x: -2.01, y: -3.19 }, hand: { x: 5.49, y: 41.43 }, offsetX: 0, offsetY: 0 },
  },
  archer: {
    front_arm: { shoulder: { x: 4.19, y: -2.31 }, hand: { x: -2.43, y: 44.63 }, offsetX: 0, offsetY: 0 },
    back_arm: { shoulder: { x: -3.37, y: -2.53 }, hand: { x: 9.52, y: 43.83 }, offsetX: 0, offsetY: 0 },
  },
  strategist: {
    front_arm: { shoulder: { x: 8.0, y: -7.8 }, hand: { x: -3.18, y: 40.29 }, offsetX: 0, offsetY: -4 },
    back_arm: { shoulder: { x: -5.42, y: -3.68 }, hand: { x: 1.32, y: 41.33 }, offsetX: 0, offsetY: 0 },
  },
};

interface ArmJoints {
  shoulder: { x: number; y: number };
  hand: { x: number; y: number };
  fist: { x: number; y: number };
  fistTop: number;
  width: number;
  height: number;
}

interface ArmSeat {
  anchorX: number;
  anchorY: number;
  baseX: number;
  baseY: number;
  rotation: number;
  scale: number;
  refOffsetX: number;
  refOffsetY: number;
}

const armJointCache = new Map<string, ArmJoints | null>();

function readFramePixels(tex: Texture): { data: Uint8ClampedArray; w: number; h: number } | null {
  const frame = tex.frame;
  const w = Math.max(1, Math.round(frame.width));
  const h = Math.max(1, Math.round(frame.height));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const resource = tex.source?.resource as CanvasImageSource | undefined;
  if (!ctx || !resource) return null;
  try {
    ctx.drawImage(resource, frame.x, frame.y, frame.width, frame.height, 0, 0, w, h);
    return { data: ctx.getImageData(0, 0, w, h).data, w, h };
  } catch {
    return null;
  }
}

function measureArmJoints(tex: Texture, cacheKey: string): ArmJoints | null {
  if (armJointCache.has(cacheKey)) return armJointCache.get(cacheKey) ?? null;
  const pixels = readFramePixels(tex);
  if (!pixels) {
    armJointCache.set(cacheKey, null);
    return null;
  }
  const { data, w, h } = pixels;
  const shoulderBottom = Math.max(1, Math.floor(h * 0.22));
  const handTop = Math.floor(h * 0.72);
  let shx = 0;
  let shy = 0;
  let shn = 0;
  let hx = 0;
  let hy = 0;
  let hn = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] <= 24) continue;
      if (y < shoulderBottom) {
        shx += x + 0.5;
        shy += y + 0.5;
        shn++;
      }
      if (y >= handTop) {
        hx += x + 0.5;
        hy += y + 0.5;
        hn++;
      }
    }
  }
  let lowest = -1;
  for (let y = h - 1; y >= 0; y--) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 24) {
        lowest = y;
        break;
      }
    }
    if (lowest >= 0) break;
  }
  const fistTop = Math.max(0, lowest - 16);
  let fx = 0;
  let fy = 0;
  let fn = 0;
  if (lowest >= 0) {
    for (let y = fistTop; y <= lowest; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] <= 24) continue;
        fx += x + 0.5;
        fy += y + 0.5;
        fn++;
      }
    }
  }
  const joints = shn >= 4 && hn >= 6 && fn >= 6
    ? {
        shoulder: { x: shx / shn, y: shy / shn },
        hand: { x: hx / hn, y: hy / hn },
        fist: { x: fx / fn, y: fy / fn },
        fistTop,
        width: w,
        height: h,
      }
    : null;
  armJointCache.set(cacheKey, joints);
  return joints;
}

function seatArm(archetypeId: string, slot: string | undefined, tex: Texture, cacheKey: string): ArmSeat | null {
  if (!slot) return null;
  const socket = ARM_SOCKETS[archetypeId]?.[slot];
  if (!socket) return null;
  const joints = measureArmJoints(tex, cacheKey);
  if (!joints) return null;

  const currentX = joints.hand.x - joints.shoulder.x;
  const currentY = joints.hand.y - joints.shoulder.y;
  const targetX = socket.hand.x - socket.shoulder.x;
  const targetY = socket.hand.y - socket.shoulder.y;
  const currentLen = Math.hypot(currentX, currentY);
  const targetLen = Math.hypot(targetX, targetY);
  if (currentLen < 4 || targetLen < 4) return null;

  let rotation = Math.atan2(targetY, targetX) - Math.atan2(currentY, currentX);
  if (rotation > Math.PI) rotation -= Math.PI * 2;
  if (rotation < -Math.PI) rotation += Math.PI * 2;
  // A large twist means the painted arm does not match this slot. Keep the
  // authored orientation and only slide the hand onto the socket.
  if (Math.abs(rotation) > 0.42) rotation = 0;

  const scale = Math.max(0.9, Math.min(1.1, targetLen / currentLen));
  return {
    anchorX: joints.shoulder.x / joints.width,
    anchorY: joints.shoulder.y / joints.height,
    baseX: socket.shoulder.x,
    baseY: socket.shoulder.y,
    rotation,
    scale,
    refOffsetX: socket.offsetX,
    refOffsetY: socket.offsetY,
  };
}

function parseHexColor(hex?: string): number {
  if (!hex) return 0xffffff;
  return parseInt(hex.replace('#', ''), 16);
}

/**
 * The haft draws above both arms, so an opaque shaft covers the fists and the
 * grip reads as a severed hand. Redraw just the painted fist in front of it.
 */
const preparedHandCache = new Map<string, Texture>();

function writeCanvasTexture(data: Uint8ClampedArray, w: number, h: number): Texture | null {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
  return Texture.from(canvas);
}

function prepareHandTexture(tex: Texture, joints: ArmJoints, cacheKey: string): Texture | null {
  const hit = preparedHandCache.get(cacheKey);
  if (hit) return hit;
  const pixels = readFramePixels(tex);
  if (!pixels) return null;
  const { data, w, h } = pixels;
  const hand = new Uint8ClampedArray(data.length);
  const top = Math.max(0, joints.fistTop - 2);
  for (let y = top; y < h; y++) {
    hand.set(data.subarray(y * w * 4, (y + 1) * w * 4), y * w * 4);
  }
  const handTex = writeCanvasTexture(hand, w, h);
  if (!handTex) return null;
  preparedHandCache.set(cacheKey, handTex);
  return handTex;
}

interface ShaftSample {
  x: number;
  y: number;
}

interface PolearmShaft {
  mode: 'two_hand' | 'single_hilt';
  samples: ShaftSample[];
}

const shaftCache = new Map<string, PolearmShaft | null>();

/**
 * Painted haft / hilt centerline, in weapon-texture pixels.
 * - Short-hilt swords (e.g. Liu Bei's straight sword) return `single_hilt` strictly below the crossguard
 *   so the off-hand stays free in martial guard instead of grabbing the steel blade.
 * - Long polearms scan contiguous opaque runs near the bottom shaft centerline so hanging tassels
 *   (e.g. Guan Yu's Green Dragon Crescent Blade) do not break shaft detection.
 */
function measurePolearmShaft(tex: Texture, pivotX: number, cacheKey: string): PolearmShaft | null {
  if (shaftCache.has(cacheKey)) return shaftCache.get(cacheKey) ?? null;
  const pixels = readFramePixels(tex);
  if (!pixels) {
    shaftCache.set(cacheKey, null);
    return null;
  }
  const { data, w, h } = pixels;

  // Short-hilt straight sword detection (narrow weapon, shorter overall length)
  if (w <= 30 && h <= 155) {
    const hiltSamples: ShaftSample[] = [];
    const y0 = Math.floor(h * 0.70);
    const y1 = Math.floor(h * 0.86);
    for (let y = y0; y < y1; y++) {
      let minX = w;
      let maxX = -1;
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] <= 24) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
      if (maxX >= 0) {
        hiltSamples.push({ x: (minX + maxX + 1) / 2, y: y + 0.5 });
      }
    }
    if (hiltSamples.length >= 6) {
      const swordShaft: PolearmShaft = { mode: 'single_hilt', samples: hiltSamples };
      shaftCache.set(cacheKey, swordShaft);
      return swordShaft;
    }
  }

  const findRowRuns = (y: number): Array<[number, number]> => {
    const runs: Array<[number, number]> = [];
    let inRun = false;
    let start = 0;
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 24) {
        if (!inRun) {
          inRun = true;
          start = x;
        }
      } else if (inRun) {
        runs.push([start, x - 1]);
        inRun = false;
      }
    }
    if (inRun) runs.push([start, w - 1]);
    return runs;
  };

  // Estimate vertical shaft X from narrow opaque runs near the bottom of the haft
  const anchorTargetX = pivotX * w;
  let bottomSum = 0;
  let bottomCount = 0;
  for (let y = Math.floor(h * 0.88); y < Math.floor(h * 0.98); y++) {
    const narrow = findRowRuns(y).filter(([a, b]) => {
      const rw = b - a + 1;
      return rw >= 3 && rw <= 16;
    });
    if (narrow.length === 0) continue;
    let best = narrow[0];
    let bestDelta = Math.abs((best[0] + best[1]) * 0.5 - anchorTargetX);
    for (let i = 1; i < narrow.length; i++) {
      const delta = Math.abs((narrow[i][0] + narrow[i][1]) * 0.5 - anchorTargetX);
      if (delta < bestDelta) {
        best = narrow[i];
        bestDelta = delta;
      }
    }
    bottomSum += (best[0] + best[1] + 1) / 2;
    bottomCount++;
  }
  const shaftX = bottomCount > 0 ? bottomSum / bottomCount : anchorTargetX;
  const shaftXi = Math.max(0, Math.min(w - 1, Math.floor(shaftX)));

  const samples: ShaftSample[] = [];
  const y0 = Math.floor(h * 0.52);
  const y1 = Math.floor(h * 0.97);
  const tasselFallbackY = Math.floor(h * 0.65);
  for (let y = y0; y < y1; y++) {
    const runs = findRowRuns(y).filter(([a, b]) => shaftX >= a - 6 && shaftX <= b + 6);
    if (runs.length === 0) continue;
    let best = runs[0];
    let bestDelta = Math.abs((best[0] + best[1]) * 0.5 - shaftX);
    for (let i = 1; i < runs.length; i++) {
      const delta = Math.abs((runs[i][0] + runs[i][1]) * 0.5 - shaftX);
      if (delta < bestDelta) {
        best = runs[i];
        bestDelta = delta;
      }
    }
    const rw = best[1] - best[0] + 1;
    if (rw >= 3 && rw <= 18) {
      samples.push({ x: (best[0] + best[1] + 1) / 2, y: y + 0.5 });
    } else if (y >= tasselFallbackY && rw <= 42 && data[(y * w + shaftXi) * 4 + 3] > 24) {
      // Tassel / collar merges with shaft on one side; follow the verified wooden shaft X
      samples.push({ x: shaftX, y: y + 0.5 });
    }
  }
  const shaft: PolearmShaft | null = samples.length >= 8 ? { mode: 'two_hand', samples } : null;
  shaftCache.set(cacheKey, shaft);
  return shaft;
}

interface HandOverlay {
  source: Sprite;
  overlay: Sprite;
}

interface BoneNode {
  def: BoneDef;
  container: Container;
  sprite: Sprite | null;
  override: PartOverride | null;
  seat: ArmSeat | null;
  joints: ArmJoints | null;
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
  private readonly gripLayer = new Container();
  private readonly handOverlays: HandOverlay[] = [];
  private readonly hitFilter = new ColorMatrixFilter();
  private readonly parentMatrix = new Matrix();
  private readonly sourceMatrix = new Matrix();
  private readonly relativeMatrix = new Matrix();
  private readonly idlePhase = Math.random() * Math.PI * 2;
  private polearmShaft: PolearmShaft | null = null;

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
    this.gripLayer.zIndex = 80;
    this.gripLayer.sortableChildren = true;
    this.debugGfx.zIndex = 999;

    this.view.addChild(this.auraGfx, this.rigRoot, this.gripLayer, this.debugGfx);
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
    this.gripLayer.removeChildren();
    this.handOverlays.length = 0;
    this.polearmShaft = null;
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
        const manualPivot = override?.pivotX !== undefined || override?.pivotY !== undefined;
        const jointKey = `${this.characterDef.visual.atlasPath}:${frameKey}`;
        const joints = slotName === 'front_arm' || slotName === 'back_arm'
          ? measureArmJoints(tex, jointKey)
          : null;
        const seat = manualPivot
          ? null
          : seatArm(
              this.archetypeDef.id,
              slotName,
              tex,
              jointKey
            );
        if (slotName === 'weapon' && this.archetypeDef.id === 'polearm') {
          const wPivotX = override?.pivotX ?? atlasPivot?.x ?? boneDef.pivotX;
          this.polearmShaft = measurePolearmShaft(tex, wPivotX, `${jointKey}:shaft_v2`);
        }
        const handTex = this.archetypeDef.id === 'polearm' && joints && !manualPivot
          ? prepareHandTexture(tex, joints, `${jointKey}:hand`)
          : null;
        const px = override?.pivotX ?? seat?.anchorX ?? atlasPivot?.x ?? boneDef.pivotX;
        const py = override?.pivotY ?? seat?.anchorY ?? atlasPivot?.y ?? boneDef.pivotY;
        sprite.anchor.set(px, py);
        if (seat) {
          const dx = (override?.offsetX ?? 0) - seat.refOffsetX;
          const dy = (override?.offsetY ?? 0) - seat.refOffsetY;
          sprite.position.set(seat.baseX + dx, seat.baseY + dy);
          sprite.rotation = seat.rotation;
          sprite.scale.set(seat.scale * (override?.scaleX ?? 1), seat.scale * (override?.scaleY ?? 1));
        } else {
          sprite.position.set(override?.offsetX ?? 0, override?.offsetY ?? 0);
          sprite.scale.set(override?.scaleX ?? 1, override?.scaleY ?? 1);
        }
        sprite.tint = override?.tint ? parseHexColor(override.tint) : globalTint;
        container.addChild(sprite);
        if (handTex && sprite) {
          const overlay = new Sprite(handTex);
          overlay.anchor.set(sprite.anchor.x, sprite.anchor.y);
          overlay.zIndex = slotName === 'front_arm' ? 2 : 1;
          this.gripLayer.addChild(overlay);
          this.handOverlays.push({ source: sprite, overlay });
        }
        this.bones.set(boneDef.id, {
          def: boneDef,
          container,
          sprite,
          override: override ? { ...override } : null,
          seat,
          joints,
        });
        continue;
      }

      this.bones.set(boneDef.id, {
        def: boneDef,
        container,
        sprite,
        override: override ? { ...override } : null,
        seat: null,
        joints: null,
      });
    }

    // For single-hilt straight swords (e.g. Liu Bei), keep the off-hand behind the weapon without a grip overlay
    if (this.polearmShaft?.mode === 'single_hilt') {
      const backSprite = this.bones.get('back_arm')?.sprite;
      if (backSprite) {
        for (let i = this.handOverlays.length - 1; i >= 0; i--) {
          if (this.handOverlays[i].source === backSprite) {
            this.gripLayer.removeChild(this.handOverlays[i].overlay);
            this.handOverlays[i].overlay.destroy();
            this.handOverlays.splice(i, 1);
          }
        }
      }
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
      const manualPivot = merged.pivotX !== undefined || merged.pivotY !== undefined;
      if (manualPivot) node.seat = null;
      if (node.seat) {
        node.sprite.anchor.set(node.seat.anchorX, node.seat.anchorY);
        node.sprite.position.set(
          node.seat.baseX + (merged.offsetX - node.seat.refOffsetX),
          node.seat.baseY + (merged.offsetY - node.seat.refOffsetY)
        );
        node.sprite.rotation = node.seat.rotation;
        node.sprite.scale.set(node.seat.scale * merged.scaleX, node.seat.scale * merged.scaleY);
      } else {
        node.sprite.position.set(merged.offsetX, merged.offsetY);
        node.sprite.scale.set(merged.scaleX, merged.scaleY);
        if (manualPivot) {
          node.sprite.rotation = 0;
          node.sprite.anchor.set(
            merged.pivotX ?? node.sprite.anchor.x,
            merged.pivotY ?? node.sprite.anchor.y
          );
        }
      }
      if (merged.tint) {
        node.sprite.tint = parseHexColor(merged.tint);
      }
      const overlay = this.handOverlays.find((item) => item.source === node.sprite);
      if (overlay) overlay.overlay.anchor.set(node.sprite.anchor.x, node.sprite.anchor.y);
    }
  }

  private syncHandOverlays(): void {
    if (this.handOverlays.length === 0) return;
    const parentGlobal = this.gripLayer.getGlobalTransform(this.parentMatrix);
    this.parentMatrix.copyFrom(parentGlobal).invert();
    for (const item of this.handOverlays) {
      item.source.getGlobalTransform(this.sourceMatrix);
      this.relativeMatrix.copyFrom(this.parentMatrix).append(this.sourceMatrix);
      item.overlay.anchor.set(item.source.anchor.x, item.source.anchor.y);
      item.overlay.setFromMatrix(this.relativeMatrix);
      item.overlay.tint = item.source.tint;
      let alpha = item.source.alpha;
      let visible = item.source.visible;
      let parent = item.source.parent;
      while (parent && parent !== this.rigRoot) {
        alpha *= parent.alpha;
        visible = visible && parent.visible;
        parent = parent.parent;
      }
      item.overlay.alpha = alpha;
      item.overlay.visible = visible;
    }
  }

  /**
   * Point each polearm fist at the painted shaft. Shared sockets were measured
   * from one pose and sit beside the haft once the weapon pivot and the painted
   * shaft disagree, which is every polearm atlas.
   */
  private solvePolearmGrips(): void {
    if (this.archetypeDef.id !== 'polearm' || !this.polearmShaft) return;
    const weapon = this.bones.get('weapon')?.sprite;
    if (!weapon) return;
    const samples = this.polearmShaft.samples;
    if (this.polearmShaft.mode === 'single_hilt') {
      // Sword hero: near hand grips center of hilt; off-hand stays free in natural martial sword-guard
      const hiltMid = Math.floor(samples.length * 0.5);
      this.aimPolearmArm('front_arm', weapon, samples[hiltMid]);
      return;
    }
    const frontFrom = Math.floor(samples.length * 0.55);
    const frontIndex = this.pickShaftGrip('front_arm', weapon, frontFrom, samples.length - 1, 0.72);
    const backFrom = Math.floor(samples.length * 0.08);
    const backLimit = Math.max(backFrom, frontIndex - 12);
    const backIndex = this.pickShaftGrip('back_arm', weapon, backFrom, backLimit, 0.25);
    this.aimPolearmArm('front_arm', weapon, samples[frontIndex]);
    this.aimPolearmArm('back_arm', weapon, samples[backIndex]);
  }

  private shaftLocal(weapon: Sprite, sample: ShaftSample): { x: number; y: number } {
    const frame = weapon.texture.frame;
    return {
      x: sample.x - weapon.anchor.x * frame.width,
      y: sample.y - weapon.anchor.y * frame.height,
    };
  }

  private pickShaftGrip(slot: string, weapon: Sprite, from: number, to: number, preferredFrac: number): number {
    const node = this.bones.get(slot);
    const socket = ARM_SOCKETS.polearm?.[slot];
    const samples = this.polearmShaft?.samples;
    if (!node?.joints || !socket || !samples || to < from) return Math.max(0, from);
    const dx = (node.override?.offsetX ?? 0) - (node.seat?.refOffsetX ?? 0);
    const dy = (node.override?.offsetY ?? 0) - (node.seat?.refOffsetY ?? 0);
    const shoulder = { x: socket.shoulder.x + dx, y: socket.shoulder.y + dy };
    const natural = Math.hypot(
      node.joints.fist.x - node.joints.shoulder.x,
      node.joints.fist.y - node.joints.shoulder.y
    );
    const preferred = Math.floor(samples.length * preferredFrac);
    let best = Math.max(from, Math.min(to, preferred));
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = from; i <= to; i++) {
      const grip = node.container.toLocal(weapon.toGlobal(this.shaftLocal(weapon, samples[i])));
      const reach = Math.hypot(grip.x - shoulder.x, grip.y - shoulder.y);
      const stretch = Math.abs(reach - natural);
      const score = stretch + Math.abs(i - preferred) * 0.25;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  private aimPolearmArm(slot: string, weapon: Sprite, sample: ShaftSample): void {
    const node = this.bones.get(slot);
    const socket = ARM_SOCKETS.polearm?.[slot];
    if (!node?.sprite || !node.joints || !socket || !node.seat) return;

    const grip = node.container.toLocal(weapon.toGlobal(this.shaftLocal(weapon, sample)));
    const dx = (node.override?.offsetX ?? 0) - node.seat.refOffsetX;
    const dy = (node.override?.offsetY ?? 0) - node.seat.refOffsetY;
    const shoulderX = socket.shoulder.x + dx;
    const shoulderY = socket.shoulder.y + dy;

    const currentX = node.joints.fist.x - node.joints.shoulder.x;
    const currentY = node.joints.fist.y - node.joints.shoulder.y;
    const targetX = grip.x - shoulderX;
    const targetY = grip.y - shoulderY;
    const currentLen = Math.hypot(currentX, currentY);
    const targetLen = Math.hypot(targetX, targetY);
    if (currentLen < 4 || targetLen < 4) return;

    let rotation = Math.atan2(targetY, targetX) - Math.atan2(currentY, currentX);
    if (rotation > Math.PI) rotation -= Math.PI * 2;
    if (rotation < -Math.PI) rotation += Math.PI * 2;
    rotation = Math.max(-1.35, Math.min(1.35, rotation));

    const scale = Math.max(0.86, Math.min(1.18, targetLen / currentLen));
    node.sprite.anchor.set(node.joints.shoulder.x / node.joints.width, node.joints.shoulder.y / node.joints.height);
    node.sprite.position.set(shoulderX, shoulderY);
    node.sprite.rotation = rotation;
    node.sprite.scale.set(
      scale * (node.override?.scaleX ?? 1),
      scale * (node.override?.scaleY ?? 1)
    );
  }

  /**
   * Subtle continuous per-hero secondary motion during idle so heroes breathe,
   * sway weight, billow capes in the wind, and animate weapons/fans organically
   * rather than standing stiff or bobbing in robotic unison.
   */
  private getIdleSecondaryOffset(
    boneId: string,
    isIdle: boolean,
    nowT: number
  ): { x: number; y: number; rot: number; sx: number; sy: number } {
    if (!isIdle) return { x: 0, y: 0, rot: 0, sx: 1, sy: 1 };
    const t = nowT + this.idlePhase;
    const breath = Math.sin(t * 2.15);
    const sway = Math.sin(t * 1.12 + 0.7);
    const archId = this.archetypeDef.id;

    switch (boneId) {
      case 'waist':
        return { x: sway * 1.1, y: -breath * 2.0, rot: sway * 1.4, sx: 1, sy: 1 };
      case 'torso':
        return { x: 0, y: 0, rot: breath * 0.8, sx: 1 - breath * 0.012, sy: 1 + breath * 0.022 };
      case 'legs':
        return { x: 0, y: 0, rot: 0, sx: 1 + breath * 0.008, sy: 1 - breath * 0.014 };
      case 'head':
        return {
          x: 0,
          y: 0,
          rot: Math.sin(t * 1.45 - 0.5) * 2.4 + Math.sin(t * 0.68) * 1.4,
          sx: 1,
          sy: 1,
        };
      case 'cape':
        return {
          x: 0,
          y: 0,
          rot: Math.sin(t * 2.35 - 0.9) * 5.2 + Math.sin(t * 4.8 + 0.3) * 2.1,
          sx: 1 + Math.sin(t * 2.35 - 0.4) * 0.035,
          sy: 1,
        };
      case 'front_arm':
        if (archId === 'strategist') {
          return { x: 0, y: 0, rot: Math.sin(t * 2.6) * 4.2, sx: 1, sy: 1 };
        }
        if (archId === 'archer') {
          return { x: 0, y: 0, rot: Math.sin(t * 2.15 + 0.4) * 3.2, sx: 1, sy: 1 };
        }
        return { x: 0, y: 0, rot: Math.sin(t * 2.15 - 0.3) * 3.4 + sway * 1.6, sx: 1, sy: 1 };
      case 'back_arm':
        if (archId === 'archer') {
          return { x: 0, y: 0, rot: Math.sin(t * 1.35) * 2.4, sx: 1, sy: 1 };
        }
        return { x: 0, y: 0, rot: Math.sin(t * 2.15 + 0.5) * 2.8, sx: 1, sy: 1 };
      case 'weapon':
        if (archId === 'strategist') {
          // Graceful continuous scholarly feather-fan wave
          return { x: 0, y: 0, rot: Math.sin(t * 2.6 - 0.35) * 9.5, sx: 1, sy: 1 };
        }
        if (archId === 'archer') {
          return { x: 0, y: 0, rot: Math.sin(t * 1.35 - 0.2) * 1.8, sx: 1, sy: 1 };
        }
        return { x: 0, y: 0, rot: Math.sin(t * 2.15 - 0.55) * 2.8, sx: 1, sy: 1 };
      default:
        return { x: 0, y: 0, rot: 0, sx: 1, sy: 1 };
    }
  }

  public sync(renderState: CharacterRenderState): void {
    if (!this.loaded || this.disposed) return;

    const nowT = performance.now() * 0.001;
    const isIdle = renderState.state === 'idle';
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
    this.gripLayer.filters = this.rigRoot.filters ? [...this.rigRoot.filters] : [];

    // Evaluate all bone keyframes + living idle secondary motion + stage environmental tinting
    const globalTint = parseHexColor(this.characterDef.visual.tint);
    const envTint = renderState.envTint ?? 0xffffff;
    const tierTints = this.characterDef.visual.tierWeaponTints;
    for (const node of this.bones.values()) {
      const pose = evaluateBoneClip(clip, node.def.id, renderState.normalizedTime);
      const sec = this.getIdleSecondaryOffset(node.def.id, isIdle, nowT);
      node.container.position.set(node.def.x + pose.x + sec.x, node.def.y + pose.y + sec.y);
      node.container.rotation = (node.def.rotation + (node.override?.rotation ?? 0) + pose.rotation + sec.rot) * DEG_TO_RAD;
      node.container.scale.set(node.def.scaleX * pose.scaleX * sec.sx, node.def.scaleY * pose.scaleY * sec.sy);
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
      const sec = this.getIdleSecondaryOffset(node.def.id, isIdle, nowT);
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
      const lx = node.def.x + pose.x + sec.x;
      const ly = node.def.y + pose.y + sec.y;
      const cosR = Math.cos(wrot);
      const sinR = Math.sin(wrot);
      node.container.position.set(
        wx + lx * wsx * cosR - ly * wsy * sinR,
        wy + lx * wsx * sinR + ly * wsy * cosR
      );
      node.container.rotation = wrot + (node.def.rotation + pose.rotation + sec.rot) * DEG_TO_RAD;
      node.container.scale.set(
        wsx * node.def.scaleX * pose.scaleX * sec.sx,
        wsy * node.def.scaleY * pose.scaleY * sec.sy
      );
      node.container.alpha = pose.alpha;
    }

    this.solvePolearmGrips();
    this.syncHandOverlays();

    // Ground contact shadow + subtle warm torchlight bounce + refined UR aura (anchored at foot (0,0))
    this.auraGfx.clear();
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
    this.handOverlays.length = 0;
    this.view.destroy({ children: true });
  }
}
