import { SPRITE_DATA_URLS, type SpriteKey } from '../assets/spriteData';
import { UNITS } from '../data/units';
import type { UnitKind } from '../types';

export interface SpriteMeta {
  /** Base drawn height in logical world units (1000 x 600 battlefield) */
  worldHeight: number;
  /** True if the raw sprite artwork faces LEFT; renderer auto-flips to match facingAngle */
  naturalFacingLeft?: boolean;
  /** Anchor Y fraction from top (e.g., 0.86 means feet sit at 86% down the sprite) */
  anchorY?: number;
}

export const SPRITE_META: Partial<Record<SpriteKey, SpriteMeta>> = {
  shu_camp: { worldHeight: 136, anchorY: 0.72 },
  enemy_camp: { worldHeight: 134, anchorY: 0.72 },
  granary: { worldHeight: 92, anchorY: 0.75 },
  shu_tower: { worldHeight: 78, anchorY: 0.82 },
  enemy_tower: { worldHeight: 78, anchorY: 0.82 },
  catapult: { worldHeight: 66, anchorY: 0.78 },
  outpost_barracks: { worldHeight: 82, anchorY: 0.78 },
  outpost_medic: { worldHeight: 72, anchorY: 0.8 },
  outpost_catapult: { worldHeight: 68, anchorY: 0.8 },
  build_pad: { worldHeight: 54, anchorY: 0.56 },
  ram: { worldHeight: 62, naturalFacingLeft: false, anchorY: 0.82 },
  siege_tower: { worldHeight: 80, naturalFacingLeft: false, anchorY: 0.84 },

  shield: { worldHeight: 38, naturalFacingLeft: false, anchorY: 0.86 },
  spear: { worldHeight: 40, naturalFacingLeft: false, anchorY: 0.86 },
  cavalry: { worldHeight: 48, naturalFacingLeft: false, anchorY: 0.84 },
  archer: { worldHeight: 39, naturalFacingLeft: false, anchorY: 0.86 },

  guanyu: { worldHeight: 64, naturalFacingLeft: false, anchorY: 0.86 },
  zhangfei: { worldHeight: 62, naturalFacingLeft: true, anchorY: 0.86 },
  zhaoyun: { worldHeight: 62, naturalFacingLeft: false, anchorY: 0.86 },
  caocao: { worldHeight: 62, naturalFacingLeft: false, anchorY: 0.86 },
  xiahou: { worldHeight: 64, naturalFacingLeft: false, anchorY: 0.86 },
  sunce: { worldHeight: 62, naturalFacingLeft: false, anchorY: 0.86 },
  zhouyu: { worldHeight: 62, naturalFacingLeft: false, anchorY: 0.86 },
  lvbu: { worldHeight: 70, naturalFacingLeft: true, anchorY: 0.86 },

  yellow_turban: { worldHeight: 38, naturalFacingLeft: true, anchorY: 0.86 },
  yellow_archer: { worldHeight: 39, naturalFacingLeft: true, anchorY: 0.86 },
  yellow_cavalry: { worldHeight: 48, naturalFacingLeft: true, anchorY: 0.84 },
  dengmao: { worldHeight: 62, naturalFacingLeft: true, anchorY: 0.86 },
  chengyuanzhi: { worldHeight: 68, naturalFacingLeft: true, anchorY: 0.86 },
};

export function resolveUnitSpriteKey(kind: UnitKind): SpriteKey {
  const def = UNITS[kind];
  if (def?.spriteKey && def.spriteKey in SPRITE_DATA_URLS) {
    return def.spriteKey as SpriteKey;
  }
  return kind as SpriteKey;
}

export class SpriteAtlas {
  private images = new Map<SpriteKey, HTMLImageElement>();
  private readySet = new Set<SpriteKey>();

  constructor() {
    for (const [key, url] of Object.entries(SPRITE_DATA_URLS) as Array<[SpriteKey, string]>) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.readySet.add(key);
      };
      img.src = url;
      this.images.set(key, img);
    }
  }

  public get(key: SpriteKey): HTMLImageElement | null {
    if (!this.readySet.has(key)) return null;
    const img = this.images.get(key);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }

  public getDataUrl(key: SpriteKey): string {
    return SPRITE_DATA_URLS[key];
  }
}
