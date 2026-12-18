import { STYLISH_SPRITES, type StylishSpriteKey } from './stylishSprites';

export class StylishAtlas {
  private images = new Map<StylishSpriteKey, HTMLImageElement>();

  constructor() {
    for (const [k, url] of Object.entries(STYLISH_SPRITES)) {
      const img = new Image();
      img.src = url;
      this.images.set(k as StylishSpriteKey, img);
    }
  }

  public get(key: StylishSpriteKey): HTMLImageElement | null {
    const img = this.images.get(key);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }
}
