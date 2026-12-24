import { Assets, Rectangle, Texture } from 'pixi.js';

export interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CutoutAtlasJson {
  meta: {
    image: string;
    size: { w: number; h: number };
    scale?: number;
  };
  frames: Record<
    string,
    {
      frame: AtlasFrameRect;
      pivot?: { x: number; y: number };
    }
  >;
}

export interface SpritesheetAtlasJson {
  meta: {
    image: string;
    size: { w: number; h: number };
    cellSize?: { w: number; h: number };
    frameSize?: { w: number; h: number };
  };
  animations: Record<
    string,
    Array<{
      frame: AtlasFrameRect;
      pivot?: { x: number; y: number };
    }>
  >;
}

export interface LoadedCutoutAtlas {
  id: string;
  baseTexture: Texture;
  frames: Map<string, Texture>;
  pivots: Map<string, { x: number; y: number }>;
  json: CutoutAtlasJson;
}

export interface LoadedSpritesheetAtlas {
  id: string;
  baseTexture: Texture;
  animations: Map<string, Array<{ texture: Texture; pivot: { x: number; y: number } }>>;
  json: SpritesheetAtlasJson;
}

interface RefEntry<T> {
  value: T;
  refs: number;
  destroy: () => void;
}

/**
 * Lazy-loading ResourceManager with reference counting (acquire / release).
 * Only loads character atlases, maps, and audio required by the active stage or preview workbench.
 */
export class ResourceManager {
  private entries = new Map<string, RefEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();

  private resolveAssetUrl(path: string): string {
    if (/^(https?:|data:|blob:)/.test(path)) return path;
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
    const cleanBase = base.endsWith('/') ? base : `${base}/`;
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    const sep = cleanPath.includes('?') ? '&' : '?';
    return `${cleanBase}${cleanPath}${sep}v=5.15.0`;
  }

  public async acquireTexture(path: string): Promise<Texture> {
    const key = `tex:${path}`;
    const existing = this.entries.get(key);
    if (existing) {
      existing.refs++;
      return existing.value as Texture;
    }

    const pending = this.inflight.get(key);
    if (pending) {
      const value = (await pending) as Texture;
      const entry = this.entries.get(key);
      if (entry) entry.refs++;
      return value;
    }

    const url = this.resolveAssetUrl(path);
    const loadPromise = (async () => {
      const tex = await Assets.load<Texture>(url);
      this.entries.set(key, {
        value: tex,
        refs: 1,
        destroy: () => {
          Assets.unload(url).catch(() => {});
        },
      });
      return tex;
    })();

    this.inflight.set(key, loadPromise);
    try {
      return await loadPromise;
    } finally {
      this.inflight.delete(key);
    }
  }

  public async acquireCutoutAtlas(jsonPath: string): Promise<LoadedCutoutAtlas> {
    const key = `cutout:${jsonPath}`;
    const existing = this.entries.get(key);
    if (existing) {
      existing.refs++;
      return existing.value as LoadedCutoutAtlas;
    }

    const pending = this.inflight.get(key);
    if (pending) {
      const value = (await pending) as LoadedCutoutAtlas;
      const entry = this.entries.get(key);
      if (entry) entry.refs++;
      return value;
    }

    const loadPromise = (async () => {
      const jsonUrl = this.resolveAssetUrl(jsonPath);
      const res = await fetch(jsonUrl);
      if (!res.ok) {
        throw new Error(`Failed to fetch cutout atlas JSON: ${jsonUrl} (${res.status})`);
      }
      const json = (await res.json()) as CutoutAtlasJson;

      const dir = jsonPath.includes('/') ? jsonPath.slice(0, jsonPath.lastIndexOf('/') + 1) : '';
      const imgPath = json.meta.image.includes('/') ? json.meta.image : `${dir}${json.meta.image}`;
      const baseTexture = await this.acquireTexture(imgPath);

      const frames = new Map<string, Texture>();
      const pivots = new Map<string, { x: number; y: number }>();

      for (const [frameName, def] of Object.entries(json.frames)) {
        const { x, y, w, h } = def.frame;
        const sub = new Texture({
          source: baseTexture.source,
          frame: new Rectangle(x, y, w, h),
        });
        frames.set(frameName, sub);
        pivots.set(frameName, def.pivot ?? { x: 0.5, y: 0.5 });
      }

      const atlas: LoadedCutoutAtlas = {
        id: jsonPath,
        baseTexture,
        frames,
        pivots,
        json,
      };

      this.entries.set(key, {
        value: atlas,
        refs: 1,
        destroy: () => {
          for (const sub of frames.values()) {
            sub.destroy(false);
          }
          frames.clear();
          this.release(`tex:${imgPath}`);
        },
      });
      return atlas;
    })();

    this.inflight.set(key, loadPromise);
    try {
      return await loadPromise;
    } finally {
      this.inflight.delete(key);
    }
  }

  public async acquireSpritesheetAtlas(jsonPath: string): Promise<LoadedSpritesheetAtlas> {
    const key = `sheet:${jsonPath}`;
    const existing = this.entries.get(key);
    if (existing) {
      existing.refs++;
      return existing.value as LoadedSpritesheetAtlas;
    }

    const pending = this.inflight.get(key);
    if (pending) {
      const value = (await pending) as LoadedSpritesheetAtlas;
      const entry = this.entries.get(key);
      if (entry) entry.refs++;
      return value;
    }

    const loadPromise = (async () => {
      const jsonUrl = this.resolveAssetUrl(jsonPath);
      const res = await fetch(jsonUrl);
      if (!res.ok) {
        throw new Error(`Failed to fetch spritesheet atlas JSON: ${jsonUrl} (${res.status})`);
      }
      const json = (await res.json()) as SpritesheetAtlasJson;

      const dir = jsonPath.includes('/') ? jsonPath.slice(0, jsonPath.lastIndexOf('/') + 1) : '';
      const imgPath = json.meta.image.includes('/') ? json.meta.image : `${dir}${json.meta.image}`;
      const baseTexture = await this.acquireTexture(imgPath);

      const animations = new Map<string, Array<{ texture: Texture; pivot: { x: number; y: number } }>>();
      for (const [animName, list] of Object.entries(json.animations)) {
        const frames = list.map((item) => {
          const { x, y, w, h } = item.frame;
          const sub = new Texture({
            source: baseTexture.source,
            frame: new Rectangle(x, y, w, h),
          });
          return {
            texture: sub,
            pivot: item.pivot ?? { x: 0.5, y: 0.85 },
          };
        });
        animations.set(animName, frames);
      }

      const atlas: LoadedSpritesheetAtlas = {
        id: jsonPath,
        baseTexture,
        animations,
        json,
      };

      this.entries.set(key, {
        value: atlas,
        refs: 1,
        destroy: () => {
          for (const frames of animations.values()) {
            for (const f of frames) f.texture.destroy(false);
          }
          animations.clear();
          this.release(`tex:${imgPath}`);
        },
      });
      return atlas;
    })();

    this.inflight.set(key, loadPromise);
    try {
      return await loadPromise;
    } finally {
      this.inflight.delete(key);
    }
  }

  public release(keyOrPath: string): void {
    const candidates = [keyOrPath, `tex:${keyOrPath}`, `cutout:${keyOrPath}`, `sheet:${keyOrPath}`];
    for (const k of candidates) {
      const entry = this.entries.get(k);
      if (!entry) continue;
      entry.refs--;
      if (entry.refs <= 0) {
        entry.destroy();
        this.entries.delete(k);
      }
      return;
    }
  }

  public getStats(): { cachedResources: number; totalRefs: number; keys: string[] } {
    let totalRefs = 0;
    const keys: string[] = [];
    for (const [k, v] of this.entries) {
      totalRefs += v.refs;
      keys.push(`${k} (refs=${v.refs})`);
    }
    return { cachedResources: this.entries.size, totalRefs, keys };
  }

  public disposeAll(): void {
    for (const entry of this.entries.values()) {
      entry.destroy();
    }
    this.entries.clear();
  }
}
