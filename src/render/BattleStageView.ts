import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { ResourceManager } from '../core/ResourceManager';
import type { StageDef, Vec2 } from '../schemas';
import type { TowerDefenseSimulation } from '../simulation/TowerDefenseSimulation';
import { createCharacterRenderer } from './cutout/createCharacterRenderer';
import { EnemyPixiView } from './EnemyPixiView';
import type { ICharacterRenderer } from './interfaces/ICharacterRenderer';
import { VfxSystem } from './vfx/VfxSystem';

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

/**
 * PixiJS v8 WebGL/WebGPU Battle Stage Renderer.
 * Matches exact 1000x600 map calibration with:
 * - Painted twilight canyon map + flickering volumetric fire braziers + rising glowing embers
 * - Painted Lv.1/Lv.2/Lv.3 octagonal hero pedestals + glowing golden 「將」 rune pads on empty terraces
 * - Entrance crimson glow + eastern 「防線」 defense gate badge
 * - Y-sorted Characters (ICharacterRenderer) + hero nameplates + Bagua aura + 2.5D articulated enemies
 */
export class BattleStageView {
  private readonly hostEl: HTMLElement;
  private readonly sim: TowerDefenseSimulation;
  private readonly resources: ResourceManager;
  private readonly app = new Application();

  private readonly worldContainer = new Container();
  private readonly mapLayer = new Container();
  private readonly atmosphereGfx = new Graphics();
  private readonly pedestalLayer = new Container();
  private readonly overlayGfx = new Graphics();
  private readonly actorLayer = new Container();
  private readonly projectileGfx = new Graphics();
  private readonly vfx = new VfxSystem();
  private readonly emberGfx = new Graphics();
  private readonly dimGfx = new Graphics();
  private readonly badgeLayer = new Container();

  private readonly heroViews = new Map<string, ICharacterRenderer>();
  private readonly heroNameplates = new Map<string, Container>();
  private readonly pedestalSprites = new Map<string, Sprite>();
  private readonly pedestalSealTexts = new Map<string, Text>();
  private readonly enemyViews = new Map<number, EnemyPixiView>();
  private readonly pedestalGfx = new Graphics();
  private readonly unsubs: Array<() => void> = [];
  private readonly preloadedKeys: string[] = [];
  private readonly embers: EmberParticle[] = [];

  private pedestalTextures: [Texture, Texture, Texture] | null = null;
  private enemyAtlas: import('../core/ResourceManager').LoadedCutoutAtlas | null = null;
  private gateBadgeText: Text | null = null;

  private worldScale = 1;
  private worldOffsetX = 0;
  private worldOffsetY = 0;
  private shakeIntensity = 0;
  private shakeTimer = 0;
  private ultDimTimer = 0;
  private hoveredPedestalId: string | null = null;
  private rendererOverride: 'cutout' | 'spritesheet' | 'spine' | undefined = undefined;
  private disposed = false;

  constructor(hostEl: HTMLElement, sim: TowerDefenseSimulation, resources: ResourceManager) {
    this.hostEl = hostEl;
    this.sim = sim;
    this.resources = resources;

    for (let i = 0; i < 34; i++) {
      this.embers.push({
        x: Math.random() * sim.stage.worldWidth,
        y: Math.random() * sim.stage.worldHeight,
        vx: -5 + Math.random() * 12,
        vy: 14 + Math.random() * 20,
        size: 1.1 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public async init(): Promise<void> {
    await this.app.init({
      resizeTo: this.hostEl,
      backgroundColor: 0x09090d,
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
      this.atmosphereGfx,
      this.pedestalLayer,
      this.overlayGfx,
      this.dimGfx,
      this.actorLayer,
      this.projectileGfx,
      this.vfx.view,
      this.emberGfx,
      this.badgeLayer
    );
    this.pedestalLayer.addChild(this.pedestalGfx);
    this.app.stage.addChild(this.worldContainer);

    // Stage-scoped Lazy Loading: map + Lv.1..3 pedestals + stage enemy atlas + allowed heroes' cutout atlases
    const mapPromise = this.resources.acquireTexture(this.sim.stage.mapTexturePath);
    const ped1Promise = this.resources.acquireTexture('assets/ui/pedestal_lv1.webp');
    const ped2Promise = this.resources.acquireTexture('assets/ui/pedestal_lv2.webp');
    const ped3Promise = this.resources.acquireTexture('assets/ui/pedestal_lv3.webp');
    const enemyAtlasPromise = this.resources.acquireCutoutAtlas('assets/enemies/yellow_turban_enemies.json');
    this.preloadedKeys.push(
      'tex:assets/ui/pedestal_lv1.webp',
      'tex:assets/ui/pedestal_lv2.webp',
      'tex:assets/ui/pedestal_lv3.webp',
      'cutout:assets/enemies/yellow_turban_enemies.json'
    );

    const heroPreloads = this.sim.stage.allowedHeroIds.map(async (cid) => {
      const def = this.sim.registry.characters.get(cid);
      if (!def) return;
      await this.resources.acquireCutoutAtlas(def.visual.atlasPath);
      this.preloadedKeys.push(`cutout:${def.visual.atlasPath}`);
    });

    const [mapTex, p1, p2, p3, enemyAtlas] = await Promise.all([
      mapPromise,
      ped1Promise,
      ped2Promise,
      ped3Promise,
      enemyAtlasPromise,
      ...heroPreloads,
    ]);
    if (this.disposed) return;

    this.pedestalTextures = [p1, p2, p3];
    this.enemyAtlas = enemyAtlas;

    const mapSprite = new Sprite(mapTex);
    mapSprite.width = this.sim.stage.worldWidth;
    mapSprite.height = this.sim.stage.worldHeight;
    this.mapLayer.addChild(mapSprite);

    this.buildPedestalWidgets(this.sim.stage);
    this.buildGateBadge(this.sim.stage);
    this.bindSimulationEvents();
    this.bindPointerEvents();
    this.updateViewportTransform();

    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    this.updateViewportTransform();
  };

  private buildPedestalWidgets(stage: StageDef): void {
    for (const ped of stage.pedestals) {
      // Painted pedestal sprite (shown when occupied)
      const pedSpr = new Sprite(this.pedestalTextures![0]);
      pedSpr.anchor.set(0.5, 0.56);
      pedSpr.position.set(ped.pos.x, ped.pos.y + 4);
      pedSpr.width = 76;
      pedSpr.height = 54;
      pedSpr.visible = false;
      this.pedestalLayer.addChild(pedSpr);
      this.pedestalSprites.set(ped.id, pedSpr);

      // Golden 「將」 seal on empty painted stone circle
      const seal = new Text({
        text: '將',
        style: {
          fontFamily: '"Noto Serif TC", "Songti TC", "PingFang HK", serif',
          fontSize: 16,
          fontWeight: '900',
          fill: 0xfef08a,
          stroke: { color: 0x0c0910, width: 3.5 },
        },
      });
      seal.anchor.set(0.5, 0.5);
      seal.position.set(ped.pos.x, ped.pos.y - 1);
      this.pedestalLayer.addChild(seal);
      this.pedestalSealTexts.set(ped.id, seal);
    }
  }

  private buildGateBadge(stage: StageDef): void {
    const gp = stage.gatePos ?? { x: stage.worldWidth - 36, y: stage.worldHeight * 0.5 };
    const pill = new Container();
    pill.position.set(gp.x - 42, gp.y - 42);
    const bg = new Graphics();
    bg.roundRect(-48, -12, 96, 24, 12)
      .fill({ color: 0x0b1614, alpha: 0.88 })
      .stroke({ width: 1.5, color: 0x34d399, alpha: 0.85 });
    const txt = new Text({
      text: `🏯 防線 ${this.sim.lives}/${stage.maxLives}`,
      style: {
        fontFamily: 'system-ui, -apple-system, "PingFang HK", sans-serif',
        fontSize: 11,
        fontWeight: '800',
        fill: 0xa7f3d0,
      },
    });
    txt.anchor.set(0.5, 0.5);
    pill.addChild(bg, txt);
    this.badgeLayer.addChild(pill);
    this.gateBadgeText = txt;
  }

  private bindSimulationEvents(): void {
    this.unsubs.push(
      this.sim.events.on('heroDeployed', ({ hero }) => {
        this.mountHeroRenderer(hero.pedestalId).catch((e) => console.error(e));
        this.vfx.spawnBurst(hero.pos, hero.def.visual.accentColor, 20);
      }),
      this.sim.events.on('heroUpgraded', ({ hero }) => {
        this.vfx.spawnBurst({ x: hero.pos.x, y: hero.pos.y - 20 }, '#fef08a', 26);
        this.refreshHeroNameplate(hero.pedestalId);
      }),
      this.sim.events.on('heroRecalled', ({ pedestalId }) => {
        this.unmountHeroRenderer(pedestalId);
      }),
      this.sim.events.on('ultimateCast', ({ hero }) => {
        this.ultDimTimer = 0.48;
        this.vfx.spawnBurst({ x: hero.pos.x, y: hero.pos.y - 24 }, hero.def.visual.accentColor, 30);
      }),
      this.sim.events.on('cameraShake', ({ intensity, duration }) => {
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
        this.shakeTimer = Math.max(this.shakeTimer, duration);
      }),
      this.sim.events.on('skillVfx', ({ skill, from, to, chainPoints, facing, empowered }) => {
        this.vfx.spawnSkillVfx(skill, from, to, facing, chainPoints, empowered);
      }),
      this.sim.events.on('damageDealt', ({ pos, amount, isCrit, color }) => {
        this.vfx.spawnDamageNumber(pos, amount, isCrit, color);
      }),
      this.sim.events.on('enemyDied', ({ enemy }) => {
        this.vfx.spawnBurst({ x: enemy.pos.x, y: enemy.pos.y - 14 }, '#f59e0b', 14);
        this.vfx.spawnFlyingCoins({ x: enemy.pos.x, y: enemy.pos.y - 16 }, { x: 68, y: 24 }, enemy.def.isBoss ? 8 : 3);
      })
    );
  }

  private bindPointerEvents(): void {
    const canvas = this.app.canvas;
    canvas.addEventListener('pointermove', (ev) => {
      const wp = this.screenToWorld(ev.clientX, ev.clientY);
      let found: string | null = null;
      for (const ped of this.sim.stage.pedestals) {
        if (Math.hypot(wp.x - ped.pos.x, wp.y - ped.pos.y) <= 38) {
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
        if (Math.hypot(wp.x - ped.pos.x, wp.y - ped.pos.y) <= 40) {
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
    renderer.view.position.set(hero.pos.x, hero.pos.y - 3);
    renderer.view.zIndex = Math.round(hero.pos.y);
    this.actorLayer.addChild(renderer.view);
    this.refreshHeroNameplate(pedestalId);
    await renderer.load();
  }

  private refreshHeroNameplate(pedestalId: string): void {
    const old = this.heroNameplates.get(pedestalId);
    if (old) {
      this.badgeLayer.removeChild(old);
      old.destroy({ children: true });
      this.heroNameplates.delete(pedestalId);
    }
    const hero = this.sim.heroes.get(pedestalId);
    if (!hero) return;

    const pill = new Container();
    pill.position.set(hero.pos.x, hero.pos.y + 24);
    const accent = parseInt(hero.def.visual.accentColor.replace('#', ''), 16);
    const stars = '★'.repeat(hero.level);
    const labelStr = `${hero.def.name} ${stars}`;
    const w = Math.max(58, labelStr.length * 10 + 14);

    const bg = new Graphics();
    bg.roundRect(-w / 2, -9.5, w, 19, 9.5)
      .fill({ color: 0x0c0a12, alpha: 0.88 })
      .stroke({ width: 1.4, color: accent, alpha: 0.85 });

    const txt = new Text({
      text: labelStr,
      style: {
        fontFamily: 'system-ui, -apple-system, "PingFang HK", sans-serif',
        fontSize: 10.5,
        fontWeight: '800',
        fill: 0xfef3c7,
      },
    });
    txt.anchor.set(0.5, 0.5);
    pill.addChild(bg, txt);
    this.badgeLayer.addChild(pill);
    this.heroNameplates.set(pedestalId, pill);
  }

  private unmountHeroRenderer(pedestalId: string): void {
    const existing = this.heroViews.get(pedestalId);
    if (existing) {
      this.actorLayer.removeChild(existing.view);
      existing.dispose();
      this.heroViews.delete(pedestalId);
    }
    const plate = this.heroNameplates.get(pedestalId);
    if (plate) {
      this.badgeLayer.removeChild(plate);
      plate.destroy({ children: true });
      this.heroNameplates.delete(pedestalId);
    }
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

    // Smooth damped camera shake on crits, 3rd-hit finishers & Ultimates
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const sx = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      const sy = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      this.worldContainer.position.set(this.worldOffsetX + sx, this.worldOffsetY + sy);
      this.shakeIntensity *= 0.88;
    } else {
      this.shakeIntensity = 0;
    }

    // Dramatic dark battle veil during Ultimate Cut-in
    this.dimGfx.clear();
    if (this.ultDimTimer > 0) {
      this.ultDimTimer = Math.max(0, this.ultDimTimer - dt);
      const dimAlpha = Math.min(0.42, (this.ultDimTimer / 0.48) * 0.45);
      this.dimGfx.rect(0, 0, this.sim.stage.worldWidth, this.sim.stage.worldHeight).fill({
        color: 0x05030a,
        alpha: dimAlpha,
      });
    }

    if (this.gateBadgeText) {
      this.gateBadgeText.text = `🏯 防線 ${this.sim.lives}/${this.sim.stage.maxLives}`;
    }

    // 1. Volumetric brazier firelight, entrance mist & road hints
    this.drawAtmosphere();

    // 2. Painted pedestals, empty golden 「將」 rune rings & selected range
    this.drawPedestalsAndRange();

    // 3. Sync hero views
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
      view.view.position.set(hero.pos.x, hero.pos.y - 3);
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

    // 4. Sync 2.5D articulated enemies
    const aliveIds = new Set<number>();
    for (const enemy of this.sim.enemies) {
      aliveIds.add(enemy.id);
      let ev = this.enemyViews.get(enemy.id);
      if (!ev) {
        ev = new EnemyPixiView(this.enemyAtlas);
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

    // 5. Render glowing projectiles (blazing oversized phoenix arrows on 3rd-hit empowered!)
    this.projectileGfx.clear();
    for (const p of this.sim.activeProjectiles) {
      const col = parseInt(p.vfxColor.replace('#', ''), 16);
      const sec = parseInt(p.vfxSecondaryColor.replace('#', ''), 16);
      const ang = Math.atan2(p.targetPos.y - p.pos.y, p.targetPos.x - p.pos.x);
      const tailLen = p.empowered ? 32 : 18;
      const tailX = p.pos.x - Math.cos(ang) * tailLen;
      const tailY = p.pos.y - Math.sin(ang) * tailLen;
      if (p.empowered) {
        this.projectileGfx
          .moveTo(tailX, tailY)
          .lineTo(p.pos.x, p.pos.y)
          .stroke({ width: 9, color: 0xf97316, alpha: 0.45 });
      }
      this.projectileGfx
        .moveTo(tailX, tailY)
        .lineTo(p.pos.x, p.pos.y)
        .stroke({ width: p.empowered ? 4.8 : 3.4, color: col, alpha: 0.96 });
      this.projectileGfx.circle(p.pos.x, p.pos.y, p.empowered ? 5.8 : 3.6).fill({ color: sec });
    }

    // 6. Pooled combat VFX + drifting canyon embers
    this.vfx.update(dt);
    this.updateEmbers(dt);
  }

  private drawAtmosphere(): void {
    const g = this.atmosphereGfx;
    g.clear();
    const t = this.sim.simTime;

    // West enemy entrance crimson haze + East gate emerald protection glow
    const sp = this.sim.stage.spawnPos ?? this.sim.stage.path[0];
    const gp = this.sim.stage.gatePos ?? this.sim.stage.path[this.sim.stage.path.length - 1];
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    g.circle(sp.x + 12, sp.y, 44).fill({ color: 0xef4444, alpha: 0.12 + pulse * 0.08 });
    g.circle(gp.x - 10, gp.y, 42).fill({ color: 0x10b981, alpha: 0.12 + pulse * 0.06 });

    // Subtle glowing route dots in prep mode so road alignment is unmistakable
    if (this.sim.status === 'prep') {
      const path = this.sim.stage.path;
      for (let i = 1; i < path.length - 1; i++) {
        const pt = path[i];
        const a = 0.18 + 0.15 * Math.sin(t * 4 - i * 0.45);
        g.circle(pt.x, pt.y, 3.2).fill({ color: 0xfef08a, alpha: a });
      }
    }

    // Flickering volumetric firelight & dancing tongues on all 6 bronze braziers
    for (let i = 0; i < this.sim.stage.braziers.length; i++) {
      const b = this.sim.stage.braziers[i];
      const flick = 0.85 + 0.15 * Math.sin(t * 9.5 + i * 2.1);
      const sway = Math.sin(t * 11 + i * 1.7) * 2.4;
      g.circle(b.x, b.y - 6, 38 * flick).fill({ color: 0xf97316, alpha: 0.14 * flick });
      g.circle(b.x, b.y - 8, 19 * flick).fill({ color: 0xfacc15, alpha: 0.22 * flick });
      g.poly([b.x - 6, b.y - 4, b.x + sway, b.y - 22 * flick, b.x + 6, b.y - 4]).fill({
        color: 0xfb923c,
        alpha: 0.72,
      });
      g.poly([b.x - 3, b.y - 4, b.x + sway * 0.6, b.y - 15 * flick, b.x + 3, b.y - 4]).fill({
        color: 0xfef08a,
        alpha: 0.88,
      });
    }
  }

  private drawPedestalsAndRange(): void {
    const g = this.pedestalGfx;
    g.clear();
    const ov = this.overlayGfx;
    ov.clear();

    const t = this.sim.simTime;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.6);

    for (const ped of this.sim.stage.pedestals) {
      const hero = this.sim.heroes.get(ped.id);
      const selected = this.sim.selectedPedestalId === ped.id;
      const hovered = this.hoveredPedestalId === ped.id;
      const pedSpr = this.pedestalSprites.get(ped.id);
      const sealTxt = this.pedestalSealTexts.get(ped.id);

      if (hero) {
        if (sealTxt) sealTxt.visible = false;
        if (pedSpr && this.pedestalTextures) {
          pedSpr.texture = this.pedestalTextures[hero.level - 1];
          pedSpr.visible = true;
        }
        const accent = parseInt(hero.def.visual.accentColor.replace('#', ''), 16);
        g.ellipse(ped.pos.x, ped.pos.y + 4, 29, 13.5).stroke({
          width: selected ? 2.8 : 1.6,
          color: selected ? 0xfef08a : accent,
          alpha: selected ? 0.95 : 0.45 + pulse * 0.2,
        });

        // Rotating cyan Bagua ring for strategist heroes (Zhuge Liang!)
        if (hero.def.archetypeId === 'strategist') {
          g.ellipse(ped.pos.x, ped.pos.y + 2, 23, 10.5).stroke({
            width: 1.5,
            color: 0x38bdf8,
            alpha: 0.45 + 0.25 * Math.sin(t * 5),
          });
        }

        if (selected) {
          const range = this.sim.getHeroEffectiveRange(hero);
          ov.circle(ped.pos.x, ped.pos.y, range)
            .fill({ color: accent, alpha: 0.08 })
            .stroke({ width: 2, color: 0xfef08a, alpha: 0.6 });
        }
      } else {
        if (pedSpr) pedSpr.visible = false;
        if (sealTxt) {
          sealTxt.visible = true;
          sealTxt.alpha = selected || hovered ? 1 : 0.78 + pulse * 0.2;
        }
        // Clean luminous golden seal ring directly over the painted stone pad (NO opaque black cover!)
        g.ellipse(ped.pos.x, ped.pos.y, 26, 13)
          .fill({ color: 0xfacc15, alpha: selected || hovered ? 0.22 : 0.07 + pulse * 0.05 })
          .stroke({
            width: selected ? 2.8 : hovered ? 2.2 : 1.6,
            color: selected ? 0xfef08a : 0xfacc15,
            alpha: selected || hovered ? 0.95 : 0.55 + pulse * 0.3,
          });
        g.ellipse(ped.pos.x, ped.pos.y, 18, 9).stroke({
          width: 1.1,
          color: 0xfef08a,
          alpha: 0.35 + pulse * 0.25,
        });
      }
    }
  }

  private updateEmbers(dt: number): void {
    const g = this.emberGfx;
    g.clear();
    const ww = this.sim.stage.worldWidth;
    const wh = this.sim.stage.worldHeight;
    for (const em of this.embers) {
      em.y -= em.vy * dt;
      em.x += (em.vx + Math.sin(this.sim.simTime * 2 + em.phase) * 8) * dt;
      if (em.y < -8) {
        em.y = wh + 8;
        em.x = Math.random() * ww;
      }
      if (em.x < -8) em.x = ww + 8;
      if (em.x > ww + 8) em.x = -8;
      const a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(this.sim.simTime * 5 + em.phase));
      g.circle(em.x, em.y, em.size).fill({ color: 0xfdba74, alpha: a });
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('resize', this.handleResize);
    for (const u of this.unsubs) u();
    for (const hv of this.heroViews.values()) hv.dispose();
    this.heroViews.clear();
    for (const np of this.heroNameplates.values()) np.destroy({ children: true });
    this.heroNameplates.clear();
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
