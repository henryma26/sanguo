import { Application, Container, Graphics, Sprite, Text } from 'pixi.js';
import type { ResourceManager } from '../core/ResourceManager';
import type { StageDef, Vec2 } from '../schemas';
import type { TowerDefenseSimulation } from '../simulation/TowerDefenseSimulation';
import { createCharacterRenderer } from './cutout/createCharacterRenderer';
import { EnemyPixiView } from './EnemyPixiView';
import type { ICharacterRenderer } from './interfaces/ICharacterRenderer';
import { VfxSystem } from './vfx/VfxSystem';

/**
 * PixiJS v8 WebGL/WebGPU Battle Stage Renderer.
 * Subscribes to TowerDefenseSimulation EventBus and renders:
 * - Stylized dusk canyon map loaded lazily via ResourceManager
 * - 6 interactive glowing carved Hero Pedestals + range ring
 * - Y-sorted Characters (via ICharacterRenderer) and Enemies (EnemyPixiView)
 * - Pooled Projectiles + VfxSystem
 */
export class BattleStageView {
  private readonly hostEl: HTMLElement;
  private readonly sim: TowerDefenseSimulation;
  private readonly resources: ResourceManager;
  private readonly app = new Application();

  private readonly worldContainer = new Container();
  private readonly mapLayer = new Container();
  private readonly pedestalLayer = new Container();
  private readonly overlayGfx = new Graphics();
  private readonly actorLayer = new Container();
  private readonly projectileGfx = new Graphics();
  private readonly vfx = new VfxSystem();

  private readonly heroViews = new Map<string, ICharacterRenderer>();
  private readonly enemyViews = new Map<number, EnemyPixiView>();
  private readonly pedestalGfx = new Graphics();
  private readonly pedestalLabels: Text[] = [];
  private readonly unsubs: Array<() => void> = [];
  private readonly preloadedKeys: string[] = [];

  private worldScale = 1;
  private worldOffsetX = 0;
  private worldOffsetY = 0;
  private hoveredPedestalId: string | null = null;
  private rendererOverride: 'cutout' | 'spritesheet' | 'spine' | undefined = undefined;
  private disposed = false;

  constructor(hostEl: HTMLElement, sim: TowerDefenseSimulation, resources: ResourceManager) {
    this.hostEl = hostEl;
    this.sim = sim;
    this.resources = resources;
  }

  public async init(): Promise<void> {
    await this.app.init({
      resizeTo: this.hostEl,
      backgroundColor: 0x0b0a0e,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    if (this.disposed) return;

    this.hostEl.appendChild(this.app.canvas);
    this.app.canvas.style.display = 'block';
    this.app.canvas.style.width = '100%';
    this.app.canvas.style.height = '100%';
    this.app.canvas.style.touchAction = 'none';

    this.actorLayer.sortableChildren = true;
    this.worldContainer.addChild(
      this.mapLayer,
      this.pedestalLayer,
      this.overlayGfx,
      this.actorLayer,
      this.projectileGfx,
      this.vfx.view
    );
    this.pedestalLayer.addChild(this.pedestalGfx);
    this.app.stage.addChild(this.worldContainer);

    // Stage-scoped Lazy Loading: acquire only this stage's map + allowed heroes' cutout atlases
    const mapPromise = this.resources.acquireTexture(this.sim.stage.mapTexturePath);
    const heroPreloads = this.sim.stage.allowedHeroIds.map(async (cid) => {
      const def = this.sim.registry.characters.get(cid);
      if (!def) return;
      await this.resources.acquireCutoutAtlas(def.visual.atlasPath);
      this.preloadedKeys.push(`cutout:${def.visual.atlasPath}`);
    });
    const [mapTex] = await Promise.all([mapPromise, ...heroPreloads]);
    if (this.disposed) return;
    const mapSprite = new Sprite(mapTex);
    mapSprite.width = this.sim.stage.worldWidth;
    mapSprite.height = this.sim.stage.worldHeight;
    this.mapLayer.addChild(mapSprite);

    this.buildPedestalLabels(this.sim.stage);
    this.bindSimulationEvents();
    this.bindPointerEvents();
    this.updateViewportTransform();

    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    this.updateViewportTransform();
  };

  private buildPedestalLabels(stage: StageDef): void {
    for (const ped of stage.pedestals) {
      const label = new Text({
        text: ped.name,
        style: {
          fontFamily: 'system-ui, -apple-system, "PingFang HK", sans-serif',
          fontSize: 11,
          fontWeight: '800',
          fill: 0xfef3c7,
          stroke: { color: 0x0c0910, width: 3.5 },
        },
      });
      label.anchor.set(0.5, 0);
      label.position.set(ped.pos.x, ped.pos.y + 20);
      this.pedestalLayer.addChild(label);
      this.pedestalLabels.push(label);
    }
  }

  private bindSimulationEvents(): void {
    this.unsubs.push(
      this.sim.events.on('heroDeployed', ({ hero }) => {
        this.mountHeroRenderer(hero.pedestalId).catch((e) => console.error(e));
        this.vfx.spawnBurst(hero.pos, hero.def.visual.accentColor, 16);
      }),
      this.sim.events.on('heroUpgraded', ({ hero }) => {
        this.vfx.spawnBurst({ x: hero.pos.x, y: hero.pos.y - 24 }, '#fef08a', 22);
      }),
      this.sim.events.on('heroRecalled', ({ pedestalId }) => {
        this.unmountHeroRenderer(pedestalId);
      }),
      this.sim.events.on('skillVfx', ({ skill, from, to, chainPoints, facing }) => {
        this.vfx.spawnSkillVfx(skill, from, to, facing, chainPoints);
      }),
      this.sim.events.on('damageDealt', ({ pos, amount, isCrit, color }) => {
        this.vfx.spawnDamageNumber(pos, amount, isCrit, color);
      }),
      this.sim.events.on('enemyDied', ({ enemy }) => {
        this.vfx.spawnBurst({ x: enemy.pos.x, y: enemy.pos.y - 16 }, '#f59e0b', 12);
      })
    );
  }

  private bindPointerEvents(): void {
    const canvas = this.app.canvas;
    canvas.addEventListener('pointermove', (ev) => {
      const wp = this.screenToWorld(ev.clientX, ev.clientY);
      let found: string | null = null;
      for (const ped of this.sim.stage.pedestals) {
        if (Math.hypot(wp.x - ped.pos.x, wp.y - ped.pos.y) <= 44) {
          found = ped.id;
          break;
        }
      }
      this.hoveredPedestalId = found;
      canvas.style.cursor = found ? 'pointer' : 'default';
    });

    canvas.addEventListener('pointerdown', (ev) => {
      const wp = this.screenToWorld(ev.clientX, ev.clientY);
      for (const ped of this.sim.stage.pedestals) {
        if (Math.hypot(wp.x - ped.pos.x, wp.y - ped.pos.y) <= 46) {
          const next = this.sim.selectedPedestalId === ped.id ? null : ped.id;
          this.sim.selectPedestal(next);
          return;
        }
      }
      this.sim.selectPedestal(null);
    });
  }

  public setRendererBackend(mode: 'cutout' | 'spritesheet' | 'spine'): void {
    this.rendererOverride = mode;
    for (const pedestalId of Array.from(this.heroViews.keys())) {
      this.unmountHeroRenderer(pedestalId);
      this.mountHeroRenderer(pedestalId).catch((e) => console.error(e));
    }
  }

  private async mountHeroRenderer(pedestalId: string): Promise<void> {
    const hero = this.sim.heroes.get(pedestalId);
    if (!hero) return;
    const arch = this.sim.registry.archetypes.get(hero.def.archetypeId);
    if (!arch) return;

    this.unmountHeroRenderer(pedestalId);
    const renderer = createCharacterRenderer(hero.def, arch, this.resources, this.rendererOverride);
    this.heroViews.set(pedestalId, renderer);
    renderer.view.position.set(hero.pos.x, hero.pos.y);
    renderer.view.zIndex = Math.round(hero.pos.y);
    this.actorLayer.addChild(renderer.view);
    await renderer.load();
  }

  private unmountHeroRenderer(pedestalId: string): void {
    const existing = this.heroViews.get(pedestalId);
    if (!existing) return;
    this.actorLayer.removeChild(existing.view);
    existing.dispose();
    this.heroViews.delete(pedestalId);
  }

  public screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.worldOffsetX) / this.worldScale,
      y: (sy - this.worldOffsetY) / this.worldScale,
    };
  }

  public updateViewportTransform(): void {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const ww = this.sim.stage.worldWidth;
    const wh = this.sim.stage.worldHeight;
    const scale = Math.min(w / ww, h / wh);
    this.worldScale = Math.max(0.25, scale);
    this.worldOffsetX = (w - ww * this.worldScale) * 0.5;
    this.worldOffsetY = (h - wh * this.worldScale) * 0.5;

    this.worldContainer.scale.set(this.worldScale);
    this.worldContainer.position.set(this.worldOffsetX, this.worldOffsetY);
  }

  public renderFrame(dt: number): void {
    if (this.disposed) return;
    this.updateViewportTransform();

    // 1. Draw carved pedestals + range indicator
    this.drawPedestalsAndRange();

    // 2. Sync hero views (ensure cleared heroes after reset are unmounted)
    for (const pedId of Array.from(this.heroViews.keys())) {
      if (!this.sim.heroes.has(pedId)) {
        this.unmountHeroRenderer(pedId);
      }
    }
    for (const hero of this.sim.heroes.values()) {
      const view = this.heroViews.get(hero.pedestalId);
      if (!view) {
        this.mountHeroRenderer(hero.pedestalId).catch(() => {});
        continue;
      }
      view.view.position.set(hero.pos.x, hero.pos.y);
      view.view.zIndex = Math.round(hero.pos.y);
      view.sync({
        state: hero.fsm.state,
        normalizedTime: hero.fsm.normalizedTime,
        facing: hero.facing,
        level: hero.level,
        hitFlash: hero.hitFlash,
        upgradeFlash: hero.upgradeFlash,
      });
    }

    // 3. Sync enemies
    const aliveIds = new Set<number>();
    for (const enemy of this.sim.enemies) {
      aliveIds.add(enemy.id);
      let ev = this.enemyViews.get(enemy.id);
      if (!ev) {
        ev = new EnemyPixiView();
        this.enemyViews.set(enemy.id, ev);
        this.actorLayer.addChild(ev.view);
      }
      ev.sync(enemy);
    }
    for (const [id, ev] of this.enemyViews) {
      if (!aliveIds.has(id)) {
        this.actorLayer.removeChild(ev.view);
        ev.dispose();
        this.enemyViews.delete(id);
      }
    }

    // 4. Draw active projectiles
    this.projectileGfx.clear();
    for (const p of this.sim.activeProjectiles) {
      const col = parseInt(p.vfxColor.replace('#', ''), 16);
      const sec = parseInt(p.vfxSecondaryColor.replace('#', ''), 16);
      this.projectileGfx
        .moveTo(p.prevPos.x, p.prevPos.y)
        .lineTo(p.pos.x, p.pos.y)
        .stroke({ width: 3.4, color: col, alpha: 0.9 });
      this.projectileGfx.circle(p.pos.x, p.pos.y, 4.2).fill({ color: sec });
    }

    // 5. Update pooled VFX
    this.vfx.update(dt);
  }

  private drawPedestalsAndRange(): void {
    const g = this.pedestalGfx;
    g.clear();
    const ov = this.overlayGfx;
    ov.clear();

    const pulse = 0.5 + 0.5 * Math.sin(this.sim.simTime * 4);

    for (const ped of this.sim.stage.pedestals) {
      const occupied = this.sim.heroes.get(ped.id);
      const selected = this.sim.selectedPedestalId === ped.id;
      const hovered = this.hoveredPedestalId === ped.id;

      // Stone carved base
      g.ellipse(ped.pos.x, ped.pos.y + 4, 34, 15).fill({ color: 0x09070d, alpha: 0.55 });
      g.ellipse(ped.pos.x, ped.pos.y, 31, 13.5)
        .fill({ color: occupied ? 0x292524 : 0x1c1917, alpha: 0.92 })
        .stroke({
          width: selected ? 3.2 : hovered ? 2.6 : 2,
          color: selected ? 0xfacc15 : occupied ? 0xd97706 : 0xf59e0b,
          alpha: occupied ? 0.9 : 0.55 + pulse * 0.35,
        });

      // Inner rune ring for empty pedestal
      if (!occupied) {
        g.ellipse(ped.pos.x, ped.pos.y, 19, 8.2).stroke({
          width: 1.5,
          color: 0xfef08a,
          alpha: 0.35 + pulse * 0.4,
        });
      }

      // Attack range preview circle when selected
      if (selected && occupied) {
        const range = this.sim.getHeroEffectiveRange(occupied);
        ov.circle(ped.pos.x, ped.pos.y, range)
          .fill({ color: 0xfacc15, alpha: 0.08 })
          .stroke({ width: 2, color: 0xfef08a, alpha: 0.55 });
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('resize', this.handleResize);
    for (const u of this.unsubs) u();
    for (const hv of this.heroViews.values()) hv.dispose();
    this.heroViews.clear();
    for (const ev of this.enemyViews.values()) ev.dispose();
    this.enemyViews.clear();
    this.vfx.dispose();
    for (const k of this.preloadedKeys) {
      this.resources.release(k);
    }
    this.preloadedKeys.length = 0;
    this.resources.release(`tex:${this.sim.stage.mapTexturePath}`);
    this.app.destroy(true, { children: true });
  }
}
