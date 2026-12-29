import { Application, ColorMatrixFilter, Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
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

interface HeroBadgeEntry {
  /** Compact antique-gold star pip shown at pedestal rim during normal gameplay */
  starPip: Text;
  /** Translucent antique-bronze nameplate revealed on hover / select / recent deploy */
  plate: Container;
  revealTimer: number;
}

function lerpRgb(c1: number, c2: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;
  const r2 = (c2 >> 16) & 0xff;
  const g2 = (c2 >> 8) & 0xff;
  const b2 = c2 & 0xff;
  const r = Math.round(r1 + (r2 - r1) * k);
  const g = Math.round(g1 + (g2 - g1) * k);
  const b = Math.round(b1 + (b2 - b1) * k);
  return (r << 16) | (g << 8) | b;
}

/**
 * PixiJS v8 WebGL/WebGPU Battle Stage Renderer (Commercial Render Pipeline):
 * - Layer 0: Map base (softened contrast/brightness + edge vignette framing)
 * - Layer 1: Grounded octagonal stone pedestals (AO base shadow + twilight stone tint) & carved bronze 「將」 seals
 * - Layer 2: Ground firelight, brazier flames, entrance/gate aura & prep road cues
 * - Layer 3: Y-sorted Heroes & Enemies (1 shared twilight ColorMatrixFilter + per-actor brazier proximity envTint)
 * - Layer 3.5: Foreground volumetric firelight blooms & drifting twilight valley mist ABOVE actors
 * - Layer 4: Projectiles, hit VFX & rising canyon embers
 * - Layer 5: Restrained star pips & hover/selected translucent antique-bronze hero nameplates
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
  private readonly foregroundAtmosphereLayer = new Container();
  private readonly emberGfx = new Graphics();
  private readonly dimGfx = new Graphics();
  private readonly badgeLayer = new Container();

  private readonly heroViews = new Map<string, ICharacterRenderer>();
  private readonly heroBadges = new Map<string, HeroBadgeEntry>();
  private readonly pedestalSprites = new Map<string, Sprite>();
  private readonly pedestalSealTexts = new Map<string, Text>();
  private readonly enemyViews = new Map<number, EnemyPixiView>();
  private readonly pedestalShadowGfx = new Graphics();
  private readonly pedestalGfx = new Graphics();
  private readonly brazierBloomSprites: Sprite[] = [];
  private readonly cloudShadows: Array<{ sprite: Sprite; x: number; y: number; speedX: number; baseAlpha: number }> = [];
  private readonly livingFxGfx = new Graphics();
  private readonly weatherFxGfx = new Graphics();
  private readonly stormDimGfx = new Graphics();
  private bossStormAlpha = 0;
  private lightningTimer = 3.2;
  private lightningFlash = 0;
  private lightningX = 500;
  private spawnGlowSprite: Sprite | null = null;
  private gateGlowSprite: Sprite | null = null;
  private readonly generatedTextures: Texture[] = [];
  private readonly unsubs: Array<() => void> = [];
  private readonly preloadedKeys: string[] = [];
  private readonly embers: EmberParticle[] = [];

  private pedestalTextures: [Texture, Texture, Texture] | null = null;
  private enemyAtlas: import('../core/ResourceManager').LoadedCutoutAtlas | null = null;
  private gateBadgeText: Text | null = null;

  private worldScale = 1;
  private worldOffsetX = 0;
  private worldOffsetY = 0;
  private userZoom = 1;
  private camPanX = 0;
  private camPanY = 0;
  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;
  private tapPointerId: number | null = null;
  private lastTapMs = 0;
  private shakeIntensity = 0;
  private shakeTimer = 0;
  private ultDimTimer = 0;
  private hoveredPedestalId: string | null = null;
  private fireTargeting = false;
  private fireAimPos: { x: number; y: number } | null = null;
  private onFireTargetDone: ((active: boolean) => void) | null = null;
  private powderKegTex: Texture | null = null;
  private barrelBlastTex: Texture | null = null;
  private fireMeteorTex: Texture | null = null;
  private fireFlameTex: Texture | null = null;
  private fireFlameFrames: Texture[] = [];
  private readonly vfxSpriteLayer = new Container();
  private readonly trapSprites = new Map<string, Sprite>();
  private readonly swayingProps: Array<{
    spr: Sprite;
    type: 'pine_tree' | 'yt_banner';
    phase: number;
    baseScaleX: number;
    baseScaleY: number;
  }> = [];
  private readonly trapLabels = new Map<string, Text>();
  private readonly fireZoneGfx = new Graphics();
  private readonly blastWaves: Array<{ x: number; y: number; radius: number; age: number; duration: number; color: number }> = [];
  private readonly spriteExplosions: Array<{
    spr: Sprite;
    age: number;
    duration: number;
    startScale: number;
    endScale: number;
  }> = [];
  private readonly fireMeteors: Array<{
    spr: Sprite;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    delay: number;
    age: number;
    duration: number;
    scale: number;
    spawnFlameOnHit: boolean;
    fireZoneId?: number;
    fireZoneDuration?: number;
  }> = [];
  private readonly paintedFlames: Array<{
    spr: Sprite;
    age: number;
    duration: number;
    baseScaleX: number;
    baseScaleY: number;
    phase: number;
    delay: number;
    fireZoneId?: number;
  }> = [];
  private readonly burnZones: Array<{
    x: number;
    y: number;
    radius: number;
    age: number;
    duration: number;
    intensity: number;
    seeds: Array<{ ox: number; oy: number; phase: number; size: number }>;
    fireZoneId?: number;
  }> = [];
  private readonly barrelSplinters: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    rot: number;
    vr: number;
    age: number;
    duration: number;
    w: number;
    h: number;
    color: number;
  }> = [];
  private lastSimTime = 0;
  private rendererOverride: 'cutout' | 'spritesheet' | 'spine' | undefined = undefined;
  private disposed = false;

  constructor(hostEl: HTMLElement, sim: TowerDefenseSimulation, resources: ResourceManager) {
    this.hostEl = hostEl;
    this.sim = sim;
    this.resources = resources;

    for (let i = 0; i < 32; i++) {
      this.embers.push({
        x: Math.random() * sim.stage.worldWidth,
        y: Math.random() * sim.stage.worldHeight,
        vx: -4 + Math.random() * 10,
        vy: 13 + Math.random() * 19,
        size: 1.0 + Math.random() * 1.7,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public async init(): Promise<void> {
    await this.app.init({
      resizeTo: this.hostEl,
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 3),
      autoDensity: true,
    });
    if (this.disposed) return;

    this.hostEl.appendChild(this.app.canvas);
    this.app.canvas.style.display = 'block';
    this.app.canvas.style.width = '100%';
    this.app.canvas.style.height = '100%';
    this.app.canvas.style.touchAction = 'none';

    // Layer 0 grading: preserve crisp hand-painted stone & cliff detail while keeping clear foreground separation
    // CRITICAL: resolution='inherit' prevents PixiJS v8's default 1x filter FBO from blurring mobile 2x/3x Retina screens!
    const mapGrade = new ColorMatrixFilter({ resolution: 'inherit', antialias: 'inherit' });
    mapGrade.contrast(0.03, false);
    mapGrade.brightness(0.98, true);
    this.mapLayer.filters = [mapGrade];

    // Layer 3 unified environmental grading: ONE shared filter across all heroes & enemies (zero per-actor overhead!)
    const actorGrade = new ColorMatrixFilter({ resolution: 'inherit', antialias: 'inherit' });
    actorGrade.saturate(-0.14, false);
    actorGrade.brightness(0.95, true);
    this.actorLayer.filters = [actorGrade];
    this.actorLayer.sortableChildren = true;

    this.worldContainer.addChild(
      this.mapLayer,
      this.atmosphereGfx,
      this.pedestalLayer,
      this.overlayGfx,
      this.fireZoneGfx,
      this.dimGfx,
      this.stormDimGfx,
      this.foregroundAtmosphereLayer,
      this.livingFxGfx,
      this.actorLayer,
      this.vfxSpriteLayer,
      this.projectileGfx,
      this.vfx.view,
      this.emberGfx,
      this.weatherFxGfx,
      this.badgeLayer
    );
    // Pedestal shadows render underneath pedestal sprites; accent rings render on top of sprites
    this.pedestalLayer.addChild(this.pedestalShadowGfx, this.pedestalGfx);
    this.app.stage.addChild(this.worldContainer);

    // Stage-scoped Lazy Loading: map + Lv.1..3 pedestals + stage enemy atlas + allowed heroes' cutout atlases
    const mapPromise = this.resources.acquireTexture(this.sim.stage.mapTexturePath);
    const ped1Promise = this.resources.acquireTexture('assets/ui/pedestal_lv1.webp');
    const ped2Promise = this.resources.acquireTexture('assets/ui/pedestal_lv2.webp');
    const ped3Promise = this.resources.acquireTexture('assets/ui/pedestal_lv3.webp');
    const kegPromise = this.resources.acquireTexture('assets/props/powder_keg.png').catch(() => null);
    const blastPromise = this.resources.acquireTexture('assets/vfx/barrel_blast.webp').catch(() => null);
    const meteorPromise = this.resources.acquireTexture('assets/vfx/fire_meteor.webp').catch(() => null);
    const flamePromise = this.resources.acquireTexture('assets/vfx/fire_flame.webp').catch(() => null);
    const flipbookPromise = this.resources.acquireTexture('assets/vfx/fire_flipbook.webp').catch(() => null);
    const enemyAtlasPromise = this.resources.acquireCutoutAtlas('assets/enemies/yellow_turban_enemies.json');
    const dragonVfxPromise = this.resources.acquireTexture('assets/vfx/guanyu_dragon_vfx.webp');
    const arrowVfxPromise = this.resources.acquireTexture('assets/vfx/huangzhong_arrow_vfx.webp');
    const spearVfxPromise = this.resources.acquireTexture('assets/vfx/machao_spear_vfx.webp');
    const dragonSpearVfxPromise = this.resources.acquireTexture('assets/vfx/zhaoyun_dragon_spear_vfx.webp');
    const roarVfxPromise = this.resources.acquireTexture('assets/vfx/zhangfei_roar_vfx.webp');
    const swordsVfxPromise = this.resources.acquireTexture('assets/vfx/liubei_swords_vfx.webp');
    this.preloadedKeys.push(
      'tex:assets/ui/pedestal_lv1.webp',
      'tex:assets/ui/pedestal_lv2.webp',
      'tex:assets/ui/pedestal_lv3.webp',
      'tex:assets/props/powder_keg.png',
      'tex:assets/vfx/barrel_blast.webp',
      'tex:assets/vfx/fire_meteor.webp',
      'tex:assets/vfx/fire_flame.webp',
      'tex:assets/vfx/fire_flipbook.webp',
      'cutout:assets/enemies/yellow_turban_enemies.json',
      'tex:assets/vfx/guanyu_dragon_vfx.webp',
      'tex:assets/vfx/huangzhong_arrow_vfx.webp',
      'tex:assets/vfx/machao_spear_vfx.webp',
      'tex:assets/vfx/zhaoyun_dragon_spear_vfx.webp',
      'tex:assets/vfx/zhangfei_roar_vfx.webp',
      'tex:assets/vfx/liubei_swords_vfx.webp'
    );

    const heroPreloads = this.sim.stage.allowedHeroIds.map(async (cid) => {
      const def = this.sim.registry.characters.get(cid);
      if (!def) return;
      await this.resources.acquireCutoutAtlas(def.visual.atlasPath);
      this.preloadedKeys.push(`cutout:${def.visual.atlasPath}`);
    });

    const [mapTex, p1, p2, p3, kegTex, blastTex, meteorTex, flameTex, flipTex, enemyAtlas, dragonTex, arrowTex, spearTex, roarTex, swordsTex, dragonSpearTex] = await Promise.all([
      mapPromise,
      ped1Promise,
      ped2Promise,
      ped3Promise,
      kegPromise,
      blastPromise,
      meteorPromise,
      flamePromise,
      flipbookPromise,
      enemyAtlasPromise,
      dragonVfxPromise,
      arrowVfxPromise,
      spearVfxPromise,
      roarVfxPromise,
      swordsVfxPromise,
      dragonSpearVfxPromise,
      ...heroPreloads,
    ]);
    if (this.disposed) return;

    this.pedestalTextures = [p1, p2, p3];
    this.powderKegTex = kegTex;
    this.barrelBlastTex = blastTex;
    this.fireMeteorTex = meteorTex;
    this.fireFlameTex = flameTex;
    if (flipTex) {
      const cw = Math.floor(flipTex.width / 3);
      const ch = Math.floor(flipTex.height / 3);
      this.fireFlameFrames = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const ft = new Texture({
            source: flipTex.source,
            frame: new Rectangle(c * cw, r * ch, cw, ch),
          });
          this.generatedTextures.push(ft);
          this.fireFlameFrames.push(ft);
        }
      }
      if (this.fireFlameFrames.length > 0) this.fireFlameTex = this.fireFlameFrames[0];
    } else if (flameTex) {
      this.fireFlameFrames = [flameTex];
    }
    this.enemyAtlas = enemyAtlas;
    this.vfx.setDragonTexture(dragonTex);
    this.vfx.setArrowTexture(arrowTex);
    this.vfx.setUltimateTextures(spearTex, roarTex, swordsTex, dragonSpearTex);

    const mapSprite = new Sprite(mapTex);
    mapSprite.width = this.sim.stage.worldWidth;
    mapSprite.height = this.sim.stage.worldHeight;
    this.mapLayer.addChild(mapSprite);

    // Mount independent swaying layered props (pine trees, Yellow Turban war banners)
    const stageProps = this.sim.stage.props ?? [];
    if (stageProps.length > 0) {
      const [pineTex, bannerTex] = await Promise.all([
        this.resources.acquireTexture('assets/props/pine_tree.png').catch(() => null),
        this.resources.acquireTexture('assets/props/yt_banner.png').catch(() => null),
      ]);
      this.preloadedKeys.push('tex:assets/props/pine_tree.png', 'tex:assets/props/yt_banner.png');
      if (!this.disposed) {
        for (const p of stageProps) {
          const tex = p.type === 'pine_tree' ? pineTex : bannerTex;
          if (!tex) continue;
          const spr = new Sprite(tex);
          spr.anchor.set(0.5, 0.94);
          spr.position.set(p.x, p.y);
          spr.zIndex = Math.round(p.y);
          const sx = (p.flipX ? -1 : 1) * (p.scale ?? 1);
          const sy = p.scale ?? 1;
          spr.scale.set(sx, sy);
          this.actorLayer.addChild(spr);
          this.swayingProps.push({
            spr,
            type: p.type,
            phase: p.phase ?? Math.random() * Math.PI * 2,
            baseScaleX: sx,
            baseScaleY: sy,
          });
        }
      }
    }

    this.buildMapVignette(this.sim.stage);
    this.buildForegroundAtmosphere(this.sim.stage);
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

  /** Computes [0..1] firelight warmth from proximity to the stage's 6 bronze braziers */
  private computeBrazierWarmth(pos: Vec2): number {
    let warmth = 0;
    for (const b of this.sim.stage.braziers) {
      const d = Math.hypot(pos.x - b.x, pos.y - b.y);
      const local = Math.max(0, 1 - d / 195);
      warmth = Math.max(warmth, local * local);
    }
    return warmth;
  }

  /** Hardware multiply tint blending cool twilight valley shadow ↔ warm torchlight */
  private computeEnvTint(pos: Vec2, isHero: boolean): { tint: number; warmth: number } {
    const warmth = this.computeBrazierWarmth(pos);
    // Cool dusk valley ambient keeps bright whites/reds from popping like stickers;
    // torches gently warm nearby armor & robes
    const coolAmbient = isHero ? 0xd8e2ec : 0xdde4ec;
    const warmTorch = isHero ? 0xfce7ca : 0xfde8cd;
    return {
      tint: lerpRgb(coolAmbient, warmTorch, warmth * 0.85),
      warmth,
    };
  }

  private createRadialTexture(
    size: number,
    stops: Array<[number, string]>
  ): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = Texture.from(canvas);
    this.generatedTextures.push(tex);
    return tex;
  }

  private buildMapVignette(stage: StageDef): void {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 307;
    const ctx = canvas.getContext('2d')!;
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.5;
    const grad = ctx.createRadialGradient(cx, cy, canvas.width * 0.28, cx, cy, canvas.width * 0.58);
    grad.addColorStop(0, 'rgba(6, 10, 16, 0)');
    grad.addColorStop(0.68, 'rgba(6, 10, 16, 0.14)');
    grad.addColorStop(1, 'rgba(5, 8, 14, 0.62)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Extra soft feather along left/right edges so map blends cleanly into viewport frame
    const edgeL = ctx.createLinearGradient(0, 0, 34, 0);
    edgeL.addColorStop(0, 'rgba(7, 10, 15, 0.72)');
    edgeL.addColorStop(1, 'rgba(7, 10, 15, 0)');
    ctx.fillStyle = edgeL;
    ctx.fillRect(0, 0, 34, canvas.height);

    const edgeR = ctx.createLinearGradient(canvas.width - 34, 0, canvas.width, 0);
    edgeR.addColorStop(0, 'rgba(7, 10, 15, 0)');
    edgeR.addColorStop(1, 'rgba(7, 10, 15, 0.72)');
    ctx.fillStyle = edgeR;
    ctx.fillRect(canvas.width - 34, 0, 34, canvas.height);

    const tex = Texture.from(canvas);
    this.generatedTextures.push(tex);
    const vignette = new Sprite(tex);
    vignette.width = stage.worldWidth;
    vignette.height = stage.worldHeight;
    this.mapLayer.addChild(vignette);
  }

  /**
   * Layer 3.5 (ABOVE actors): soft pre-baked firelight bloom + drifting valley mist wisps
   * so heroes and enemies feel immersed inside the mountain air & warm torchlight.
   */
  private buildForegroundAtmosphere(stage: StageDef): void {
    const fireTex = this.createRadialTexture(128, [
      [0, 'rgba(255, 214, 130, 0.75)'],
      [0.32, 'rgba(249, 145, 42, 0.36)'],
      [0.68, 'rgba(217, 95, 22, 0.10)'],
      [1, 'rgba(217, 95, 22, 0)'],
    ]);

    for (const b of stage.braziers) {
      const bloom = new Sprite(fireTex);
      bloom.anchor.set(0.5, 0.5);
      bloom.position.set(b.x, b.y - 12);
      bloom.width = 165;
      bloom.height = 140;
      bloom.blendMode = 'add';
      bloom.alpha = 0.16;
      this.foregroundAtmosphereLayer.addChild(bloom);
      this.brazierBloomSprites.push(bloom);
    }

    // Soft radial entrance (crimson) & defense gate (jade) atmospheric glows on ground layer
    const sp = stage.spawnPos ?? stage.path[0];
    const gp = stage.gatePos ?? stage.path[stage.path.length - 1];
    const spawnTex = this.createRadialTexture(128, [
      [0, 'rgba(220, 38, 38, 0.55)'],
      [0.45, 'rgba(185, 28, 28, 0.22)'],
      [1, 'rgba(185, 28, 28, 0)'],
    ]);
    const gateTex = this.createRadialTexture(128, [
      [0, 'rgba(16, 185, 129, 0.48)'],
      [0.45, 'rgba(16, 185, 129, 0.18)'],
      [1, 'rgba(16, 185, 129, 0)'],
    ]);
    this.spawnGlowSprite = new Sprite(spawnTex);
    this.spawnGlowSprite.anchor.set(0.5, 0.5);
    this.spawnGlowSprite.position.set(sp.x + 14, sp.y);
    this.spawnGlowSprite.width = 128;
    this.spawnGlowSprite.height = 110;
    this.spawnGlowSprite.blendMode = 'screen';
    this.mapLayer.addChild(this.spawnGlowSprite);

    this.gateGlowSprite = new Sprite(gateTex);
    this.gateGlowSprite.anchor.set(0.5, 0.5);
    this.gateGlowSprite.position.set(gp.x - 14, gp.y);
    this.gateGlowSprite.width = 124;
    this.gateGlowSprite.height = 108;
    this.gateGlowSprite.blendMode = 'screen';
    this.mapLayer.addChild(this.gateGlowSprite);

    // Slow-drifting soft overhead cloud shadows for subtle living weather
    const cloudTex = this.createRadialTexture(128, [
      [0, 'rgba(6, 10, 20, 0.58)'],
      [0.55, 'rgba(6, 10, 20, 0.26)'],
      [1, 'rgba(6, 10, 20, 0)'],
    ]);
    const cloudSpecs = [
      { x: 180, y: 150, w: 580, h: 240, speedX: 24, alpha: 0.34 },
      { x: 690, y: 390, w: 660, h: 280, speedX: 19, alpha: 0.32 },
      { x: 940, y: 120, w: 520, h: 220, speedX: 28, alpha: 0.28 },
    ];
    for (const cs of cloudSpecs) {
      const spr = new Sprite(cloudTex);
      spr.anchor.set(0.5, 0.5);
      spr.position.set(cs.x, cs.y);
      spr.width = cs.w;
      spr.height = cs.h;
      spr.alpha = cs.alpha;
      this.foregroundAtmosphereLayer.addChild(spr);
      this.cloudShadows.push({ sprite: spr, x: cs.x, y: cs.y, speedX: cs.speedX, baseAlpha: cs.alpha });
    }
  }

  private buildPedestalWidgets(stage: StageDef): void {
    for (const ped of stage.pedestals) {
      // Painted octagonal stone pedestal sprite (shown when occupied, grounded & stone-tinted to match map)
      const pedSpr = new Sprite(this.pedestalTextures![0]);
      pedSpr.anchor.set(0.5, 0.56);
      pedSpr.position.set(ped.pos.x, ped.pos.y + 3);
      pedSpr.width = 84;
      pedSpr.height = 59;
      pedSpr.visible = false;
      const { tint } = this.computeEnvTint(ped.pos, false);
      pedSpr.tint = tint;
      this.pedestalLayer.addChild(pedSpr);
      this.pedestalSprites.set(ped.id, pedSpr);

      // Embossed antique-bronze 「將」 seal on empty carved stone circle
      const seal = new Text({
        text: '將',
        style: {
          fontFamily: '"Noto Serif TC", "Songti TC", "PingFang HK", serif',
          fontSize: 15,
          fontWeight: '900',
          fill: 0xe6c87a,
          stroke: { color: 0x11151d, width: 3 },
        },
      });
      seal.anchor.set(0.5, 0.5);
      seal.position.set(ped.pos.x, ped.pos.y - 1);
      this.pedestalLayer.addChild(seal);
      this.pedestalSealTexts.set(ped.id, seal);
    }
    // Keep accent graphics above pedestal sprites
    this.pedestalLayer.setChildIndex(this.pedestalGfx, this.pedestalLayer.children.length - 1);
  }

  private buildGateBadge(stage: StageDef): void {
    const gp = stage.gatePos ?? { x: stage.worldWidth - 36, y: stage.worldHeight * 0.5 };
    const pill = new Container();
    pill.position.set(gp.x, gp.y - 42);
    const bg = new Graphics();
    bg.roundRect(-44, -10.5, 88, 21, 5)
      .fill({ color: 0x0b1214, alpha: 0.72 })
      .stroke({ width: 1.1, color: 0x7cb89a, alpha: 0.65 });
    const txt = new Text({
      text: `防線 ${this.sim.lives}/${stage.maxLives}`,
      style: {
        fontFamily: '"Noto Serif TC", "Songti TC", "PingFang HK", serif',
        fontSize: 10.5,
        fontWeight: '800',
        fill: 0xc2e8d6,
        letterSpacing: 0.6,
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
        this.refreshHeroBadge(hero.pedestalId, 2.4);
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
      }),
      this.sim.events.on('trapTriggered', ({ pos, radius }) => {
        // Horizontal supersonic shockwave ring + warm core blast wave
        this.blastWaves.push({ x: pos.x, y: pos.y, radius, age: 0, duration: 0.45, color: 0xffffff });
        this.blastWaves.push({ x: pos.x, y: pos.y, radius: radius * 0.72, age: 0, duration: 0.34, color: 0xf97316 });

        // Huge hand-painted barrel blast sprite (solid broken wooden staves + glowing core)
        if (this.barrelBlastTex) {
          const spr = new Sprite(this.barrelBlastTex);
          spr.anchor.set(0.5, 0.56);
          spr.position.set(pos.x, pos.y - 14);
          spr.scale.set(0.24);
          this.vfxSpriteLayer.addChild(spr);
          this.spriteExplosions.push({ spr, age: 0, duration: 0.62, startScale: 0.24, endScale: 0.92 });
        }

        // 4 diagonal streaking fireball shrapnel bolts bursting outward
        if (this.fireMeteorTex) {
          const dirs = [
            { dx: -1, dy: -0.45 },
            { dx: 1, dy: -0.45 },
            { dx: -0.82, dy: 0.38 },
            { dx: 0.82, dy: 0.38 },
          ];
          for (const d of dirs) {
            const spr = new Sprite(this.fireMeteorTex);
            spr.anchor.set(0.24, 0.76);
            spr.blendMode = 'add';
            spr.rotation = Math.atan2(d.dy, d.dx) - Math.PI * 0.75;
            this.vfxSpriteLayer.addChild(spr);
            this.fireMeteors.push({
              spr,
              startX: pos.x,
              startY: pos.y - 16,
              targetX: pos.x + d.dx * radius * 1.05,
              targetY: pos.y - 8 + d.dy * radius * 0.72,
              delay: 0,
              age: 0,
              duration: 0.32,
              scale: 0.26,
              spawnFlameOnHit: false,
            });
          }
        }

        // Lingering painted fire patches strictly clamped to the nearest road segments!
        if (this.fireFlameTex) {
          const roadSpots = this.sampleRoadPointsInRadius(pos, radius * 0.72, 3);
          for (let k = 0; k < roadSpots.length; k++) {
            const pt = roadSpots[k];
            const spr = new Sprite(this.fireFlameTex);
            spr.anchor.set(0.5, 0.88);
            spr.blendMode = 'add';
            spr.position.set(pt.x, pt.y + 4);
            spr.alpha = 0;
            this.vfxSpriteLayer.addChild(spr);
            const sc = k === 0 ? 0.48 : 0.35;
            this.paintedFlames.push({ spr, age: 0, duration: 2.8, baseScaleX: sc, baseScaleY: sc * 1.08, phase: Math.random() * 6.28, delay: 0.08 });
            this.burnZones.push({ x: pt.x, y: pt.y, radius: 42, age: 0, duration: 2.8, intensity: 0.65, seeds: [] });
          }
        }

        for (let i = 0; i < 28; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 120 + Math.random() * 250;
          const isEmber = i % 5 === 0;
          this.barrelSplinters.push({
            x: pos.x + (Math.random() - 0.5) * 14,
            y: pos.y - 12 + (Math.random() - 0.5) * 8,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd * 0.58 - (110 + Math.random() * 145),
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 22,
            age: 0,
            duration: 0.72 + Math.random() * 0.52,
            w: isEmber ? 5 + Math.random() * 4 : 8 + Math.random() * 9,
            h: isEmber ? 3.2 : 2.8 + Math.random() * 2.6,
            color: isEmber
              ? 0xf97316
              : i % 4 === 0
                ? 0x292524
                : i % 3 === 0
                  ? 0x5c3a21
                  : 0x925e32,
          });
        }
        this.vfx.spawnBurst(pos, '#fb923c', 28);
      }),
      this.sim.events.on('tacticFire', ({ id, pos, radius, duration }) => {
        // Sample ONLY actual road points inside the Fire Tactic radius so flames never float in mid-air!
        const roadTargets = this.sampleRoadPointsInRadius(pos, radius * 0.92, 8);
        const anchor = roadTargets[0] ?? this.snapToNearestRoadPoint(pos);
        this.blastWaves.push({ x: anchor.x, y: anchor.y, radius: radius * 0.85, age: 0, duration: 0.48, color: 0xf97316 });

        for (let m = 0; m < roadTargets.length; m++) {
          const pt = roadTargets[m];
          const delay = m === 0 ? 0 : 0.05 + m * 0.068;

          if (this.fireMeteorTex) {
            const spr = new Sprite(this.fireMeteorTex);
            spr.anchor.set(0.24, 0.76);
            spr.blendMode = 'add';
            spr.alpha = 0;
            this.vfxSpriteLayer.addChild(spr);
            this.fireMeteors.push({
              spr,
              startX: pt.x + 195 + (Math.random() - 0.5) * 35,
              startY: pt.y - 295 - Math.random() * 45,
              targetX: pt.x,
              targetY: pt.y,
              delay,
              age: 0,
              duration: 0.34,
              scale: m === 0 ? 0.56 : 0.38 + Math.random() * 0.14,
              spawnFlameOnHit: true,
              fireZoneId: id,
              fireZoneDuration: duration,
            });
          } else if (this.fireFlameTex) {
            const spr = new Sprite(this.fireFlameTex);
            spr.anchor.set(0.5, 0.88);
            spr.blendMode = 'add';
            spr.position.set(pt.x, pt.y + 4);
            this.vfxSpriteLayer.addChild(spr);
            const sc = m === 0 ? 0.62 : 0.42 + Math.random() * 0.16;
            this.paintedFlames.push({ spr, age: 0, duration, baseScaleX: sc, baseScaleY: sc * 1.1, phase: Math.random() * 6.28, delay, fireZoneId: id });
          }
          // Subtle scorch crater strictly on the road underneath each impact
          this.burnZones.push({ x: pt.x, y: pt.y, radius: 46, age: 0, duration, intensity: 0.85, seeds: [], fireZoneId: id });
        }
        this.vfx.spawnBurst(anchor, '#f97316', 18);
      })
    );
  }

  private getAllRoadPaths(): Vec2[][] {
    if (this.sim.stage.paths && this.sim.stage.paths.length > 0) {
      return this.sim.stage.paths;
    }
    return [this.sim.stage.path];
  }

  private snapToNearestRoadPoint(pos: Vec2): Vec2 {
    let best: Vec2 = { x: pos.x, y: pos.y };
    let bestD2 = Infinity;
    for (const path of this.getAllRoadPaths()) {
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i];
        const b = path[i + 1];
        const abx = b.x - a.x;
        const aby = b.y - a.y;
        const len2 = abx * abx + aby * aby || 1;
        const t = Math.max(0, Math.min(1, ((pos.x - a.x) * abx + (pos.y - a.y) * aby) / len2));
        const px = a.x + abx * t;
        const py = a.y + aby * t;
        const d2 = (pos.x - px) ** 2 + (pos.y - py) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = { x: px, y: py };
        }
      }
    }
    return best;
  }

  private sampleRoadPointsInRadius(pos: Vec2, radius: number, count: number): Vec2[] {
    const candidates: Vec2[] = [];
    for (const path of this.getAllRoadPaths()) {
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i];
        const b = path[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y);
        const steps = Math.max(1, Math.floor(segLen / 18));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const px = a.x + (b.x - a.x) * t;
          const py = a.y + (b.y - a.y) * t;
          if (Math.hypot(px - pos.x, py - pos.y) <= radius) {
            candidates.push({ x: px, y: py });
          }
        }
      }
    }
    if (candidates.length === 0) {
      return [this.snapToNearestRoadPoint(pos)];
    }
    // Evenly pick spaced points along the road so flames cover the road surface naturally
    const chosen: Vec2[] = [];
    if (candidates.length <= count) {
      return candidates.map((p) => ({
        x: p.x + (Math.random() - 0.5) * 5,
        y: p.y + (Math.random() - 0.5) * 3,
      }));
    }
    const stride = candidates.length / count;
    for (let k = 0; k < count; k++) {
      const idx = Math.min(candidates.length - 1, Math.floor(k * stride + Math.random() * Math.min(2, stride * 0.4)));
      const p = candidates[idx];
      chosen.push({
        x: p.x + (Math.random() - 0.5) * 5,
        y: p.y + (Math.random() - 0.5) * 3,
      });
    }
    return chosen;
  }

  public setFireTargetingMode(active: boolean, onDone?: (active: boolean) => void): void {
    this.fireTargeting = active;
    if (!active) this.fireAimPos = null;
    if (onDone) this.onFireTargetDone = onDone;
    this.app.canvas.style.cursor = active ? 'crosshair' : 'default';
  }

  public zoomBy(factor: number, focusClientX?: number, focusClientY?: number): void {
    const rect = this.app.canvas.getBoundingClientRect();
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const ww = this.sim.stage.worldWidth;
    const wh = this.sim.stage.worldHeight;
    const fitScale = Math.min(w / ww, h / wh);

    const prevZoom = this.userZoom;
    const nextZoom = Math.max(1, Math.min(2.8, prevZoom * factor));
    if (Math.abs(nextZoom - prevZoom) < 0.001) return;

    // Anchor zoom around focus point (pinch midpoint or mouse cursor) or screen center
    const sx = focusClientX !== undefined ? focusClientX - rect.left : w * 0.5;
    const sy = focusClientY !== undefined ? focusClientY - rect.top : h * 0.5;
    const prevScale = Math.max(0.25, fitScale * prevZoom);
    const nextScale = Math.max(0.25, fitScale * nextZoom);
    const wx = (sx - this.worldOffsetX) / prevScale;
    const wy = (sy - this.worldOffsetY) / prevScale;

    this.userZoom = nextZoom;
    this.camPanX = sx - wx * nextScale - (w - ww * nextScale) * 0.5;
    this.camPanY = sy - wy * nextScale - (h - wh * nextScale) * 0.5;
    this.updateViewportTransform();
  }

  public resetCamera(): void {
    this.userZoom = 1;
    this.camPanX = 0;
    this.camPanY = 0;
    this.updateViewportTransform();
  }

  public getZoom(): number {
    return this.userZoom;
  }

  public focusWorldPoint(wx: number, wy: number): void {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const ww = this.sim.stage.worldWidth;
    const wh = this.sim.stage.worldHeight;
    const fitScale = Math.min(w / ww, h / wh);
    const scale = Math.max(0.25, fitScale * this.userZoom);
    this.camPanX = w * 0.5 - wx * scale - (w - ww * scale) * 0.5;
    this.camPanY = h * 0.5 - wy * scale - (h - wh * scale) * 0.5;
    this.updateViewportTransform();
  }

  public getViewportWorldRect(): { x: number; y: number; w: number; h: number } {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const ww = this.sim.stage.worldWidth;
    const wh = this.sim.stage.worldHeight;
    const fitScale = Math.min(w / ww, h / wh);
    const scale = Math.max(0.25, fitScale * this.userZoom);
    return {
      x: -this.worldOffsetX / scale,
      y: -this.worldOffsetY / scale,
      w: w / scale,
      h: h / scale,
    };
  }

  public worldToScreenX(wx: number): number {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const fitScale = Math.min(w / this.sim.stage.worldWidth, h / this.sim.stage.worldHeight);
    const scale = Math.max(0.25, fitScale * this.userZoom);
    return wx * scale + this.worldOffsetX;
  }

  private findPedestalAtWorld(wx: number, wy: number): string | null {
    let bestId: string | null = null;
    let bestScore = Infinity;
    for (const ped of this.sim.stage.pedestals) {
      const dx = wx - ped.pos.x;
      const dy = wy - ped.pos.y;
      const baseDist = Math.hypot(dx, dy);
      const hasHero = this.sim.heroes.has(ped.id);
      const inBase = baseDist <= 46;
      // Heroes stand upward from their pedestal feet (0, 0), so include torso/head box for reliable first-tap selection
      const inHeroBody = hasHero && Math.abs(dx) <= 36 && dy >= -80 && dy <= 30;
      if (!inBase && !inHeroBody) continue;
      const score = inBase ? baseDist : Math.hypot(dx, dy + 28);
      if (score < bestScore) {
        bestScore = score;
        bestId = ped.id;
      }
    }
    return bestId;
  }

  private handleCanvasTap(clientX: number, clientY: number): void {
    const canvas = this.app.canvas;
    const wp = this.screenToWorld(clientX, clientY);
    if (this.fireTargeting) {
      this.sim.castFireTactic(wp);
      this.fireTargeting = false;
      canvas.style.cursor = 'default';
      if (this.onFireTargetDone) this.onFireTargetDone(false);
      return;
    }
    for (const trap of this.sim.traps) {
      if (Math.hypot(wp.x - trap.pos.x, wp.y - trap.pos.y) <= 32) {
        if (trap.timer <= 0 && this.sim.gold >= trap.cost && this.sim.status === 'playing') {
          this.sim.triggerTrap(trap.id);
        }
        return;
      }
    }
    const hitPedId = this.findPedestalAtWorld(wp.x, wp.y);
    if (hitPedId) {
      const next = this.sim.selectedPedestalId === hitPedId ? null : hitPedId;
      this.sim.selectPedestal(next);
      return;
    }
    // Double-tap on empty map toggles between 1x full view and 1.85x zoom
    const now = performance.now();
    if (now - this.lastTapMs < 280) {
      this.lastTapMs = 0;
      if (this.userZoom > 1.1) {
        this.resetCamera();
      } else {
        this.zoomBy(1.85, clientX, clientY);
      }
      return;
    }
    this.lastTapMs = now;
    this.sim.selectPedestal(null);
  }

  private bindPointerEvents(): void {
    const canvas = this.app.canvas;

    canvas.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (this.activePointers.size === 1) {
        this.tapPointerId = ev.pointerId;
        this.dragStartX = ev.clientX;
        this.dragStartY = ev.clientY;
        this.dragMoved = false;
        this.lastPinchDist = null;
      } else if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.dragMoved = true;
        this.tapPointerId = null;
      }
      if (canvas.setPointerCapture) {
        try {
          canvas.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore if capture is unsupported for synthetic pointers
        }
      }
    });

    canvas.addEventListener('pointermove', (ev) => {
      const prev = this.activePointers.get(ev.pointerId);
      if (prev) {
        const dx = ev.clientX - prev.x;
        const dy = ev.clientY - prev.y;
        this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (this.lastPinchDist && this.lastPinchDist > 10) {
            const midX = (pts[0].x + pts[1].x) * 0.5;
            const midY = (pts[0].y + pts[1].y) * 0.5;
            this.zoomBy(dist / this.lastPinchDist, midX, midY);
          }
          this.lastPinchDist = dist;
          this.dragMoved = true;
          this.tapPointerId = null;
          return;
        }

        if (this.activePointers.size === 1) {
          const slop = ev.pointerType === 'mouse' ? 8 : 14;
          if (!this.dragMoved && Math.hypot(ev.clientX - this.dragStartX, ev.clientY - this.dragStartY) > slop) {
            this.dragMoved = true;
          }
          if (this.dragMoved && this.userZoom > 1.01) {
            this.camPanX += dx;
            this.camPanY += dy;
            this.updateViewportTransform();
          }
          return;
        }
      }

      const wp = this.screenToWorld(ev.clientX, ev.clientY);
      if (this.fireTargeting) {
        this.fireAimPos = { x: wp.x, y: wp.y };
        canvas.style.cursor = 'crosshair';
        return;
      }
      const found = this.findPedestalAtWorld(wp.x, wp.y);
      this.hoveredPedestalId = found;
      canvas.style.cursor = found ? 'pointer' : this.userZoom > 1.01 ? 'grab' : 'default';
    });

    canvas.addEventListener('pointerup', (ev) => {
      const wasTap = this.tapPointerId === ev.pointerId && !this.dragMoved;
      this.activePointers.delete(ev.pointerId);
      if (this.tapPointerId === ev.pointerId) {
        this.tapPointerId = null;
        this.dragMoved = false;
      }
      if (this.activePointers.size < 2) {
        this.lastPinchDist = null;
      }
      if (wasTap) {
        this.handleCanvasTap(ev.clientX, ev.clientY);
      }
    });

    canvas.addEventListener('pointercancel', (ev) => {
      this.activePointers.delete(ev.pointerId);
      if (this.tapPointerId === ev.pointerId) {
        this.tapPointerId = null;
        this.dragMoved = false;
      }
      if (this.activePointers.size < 2) {
        this.lastPinchDist = null;
      }
    });

    canvas.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 1.14 : 1 / 1.14;
        this.zoomBy(factor, ev.clientX, ev.clientY);
      },
      { passive: false }
    );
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
    renderer.view.position.set(hero.pos.x, hero.pos.y - 5);
    renderer.view.zIndex = Math.round(hero.pos.y);
    this.actorLayer.addChild(renderer.view);
    this.refreshHeroBadge(pedestalId, 1.4);
    await renderer.load();
  }

  /**
   * Commercial minimalist nameplate strategy:
   * - Normal gameplay: only a tiny embossed antique-gold star pip at the stone pedestal front rim (keeps 3D steps visible!)
   * - Hover / Selected / Newly Deployed: reveals a refined translucent antique-bronze nameplate
   */
  private refreshHeroBadge(pedestalId: string, revealSeconds = 0): void {
    const old = this.heroBadges.get(pedestalId);
    if (old) {
      this.badgeLayer.removeChild(old.starPip, old.plate);
      old.starPip.destroy();
      old.plate.destroy({ children: true });
      this.heroBadges.delete(pedestalId);
    }
    const hero = this.sim.heroes.get(pedestalId);
    if (!hero) return;

    const stars = '★'.repeat(hero.level);
    const starPip = new Text({
      text: stars,
      style: {
        fontFamily: '"Noto Serif TC", "PingFang HK", serif',
        fontSize: 9.5,
        fontWeight: '900',
        fill: 0xe6c87a,
        stroke: { color: 0x090d14, width: 2.6 },
        letterSpacing: 1,
      },
    });
    starPip.anchor.set(0.5, 0.5);
    starPip.position.set(hero.pos.x, hero.pos.y + 23);

    const plate = new Container();
    plate.position.set(hero.pos.x, hero.pos.y + 25);
    plate.alpha = 0;
    const accent = parseInt(hero.def.visual.accentColor.replace('#', ''), 16);
    const bronzeRim = lerpRgb(0xc8a35a, accent, 0.35);
    const labelStr = `${hero.def.name} ${stars}`;
    const w = Math.max(58, labelStr.length * 10.2 + 14);

    const bg = new Graphics();
    bg.roundRect(-w / 2, -9.5, w, 19, 4)
      .fill({ color: 0x0d1218, alpha: 0.78 })
      .stroke({ width: 1.15, color: bronzeRim, alpha: 0.82 });
    // Tiny antique-gold corner ticks on nameplate
    bg.moveTo(-w / 2 + 3, -6).lineTo(-w / 2 + 3, 6).stroke({ width: 1, color: bronzeRim, alpha: 0.45 });
    bg.moveTo(w / 2 - 3, -6).lineTo(w / 2 - 3, 6).stroke({ width: 1, color: bronzeRim, alpha: 0.45 });

    const txt = new Text({
      text: labelStr,
      style: {
        fontFamily: '"Noto Serif TC", "Songti TC", "PingFang HK", serif',
        fontSize: 10.5,
        fontWeight: '800',
        fill: 0xf5e8c8,
      },
    });
    txt.anchor.set(0.5, 0.5);
    plate.addChild(bg, txt);

    this.badgeLayer.addChild(starPip, plate);
    this.heroBadges.set(pedestalId, { starPip, plate, revealTimer: revealSeconds });
  }

  private unmountHeroRenderer(pedestalId: string): void {
    const existing = this.heroViews.get(pedestalId);
    if (existing) {
      this.actorLayer.removeChild(existing.view);
      existing.dispose();
      this.heroViews.delete(pedestalId);
    }
    const badge = this.heroBadges.get(pedestalId);
    if (badge) {
      this.badgeLayer.removeChild(badge.starPip, badge.plate);
      badge.starPip.destroy();
      badge.plate.destroy({ children: true });
      this.heroBadges.delete(pedestalId);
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
    const fitScale = Math.min(w / ww, h / wh);
    this.worldScale = Math.max(0.25, fitScale * this.userZoom);

    const maxPanX = Math.max(0, (ww * this.worldScale - w) * 0.5);
    const maxPanY = Math.max(0, (wh * this.worldScale - h) * 0.5);
    this.camPanX = Math.max(-maxPanX, Math.min(maxPanX, this.camPanX));
    this.camPanY = Math.max(-maxPanY, Math.min(maxPanY, this.camPanY));

    this.worldOffsetX = (w - ww * this.worldScale) * 0.5 + this.camPanX;
    this.worldOffsetY = (h - wh * this.worldScale) * 0.5 + this.camPanY;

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
      this.gateBadgeText.text = `防線 ${this.sim.lives}/${this.sim.stage.maxLives}`;
    }

    // Compute exact simulation dt (handles 60Hz/120Hz displays, 2x speed, pause, and stage resets cleanly!)
    let simDt = 0;
    if (this.sim.simTime < this.lastSimTime) {
      // Stage reset: clear all lingering flames, craters, meteors, shockwaves & splinters
      this.burnZones.length = 0;
      this.blastWaves.length = 0;
      this.barrelSplinters.length = 0;
      for (const fl of this.paintedFlames) fl.spr.destroy();
      this.paintedFlames.length = 0;
      for (const mt of this.fireMeteors) mt.spr.destroy();
      this.fireMeteors.length = 0;
      for (const ex of this.spriteExplosions) ex.spr.destroy();
      this.spriteExplosions.length = 0;
    } else {
      simDt = Math.min(0.1, Math.max(0, this.sim.simTime - this.lastSimTime));
    }
    this.lastSimTime = this.sim.simTime;

    // 1. Ground brazier firelight, entrance mist & road hints (Layer 2)
    this.drawAtmosphere();

    // 2. Grounded stone pedestals, carved bronze 「將」 rings & selected range (Layer 1)
    this.drawPedestalsAndRange(simDt);

    // 3. Sync hero views (Layer 3) + smooth hover/selected nameplate transitions (Layer 5)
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
      const { tint, warmth } = this.computeEnvTint(hero.pos, true);
      view.view.position.set(hero.pos.x, hero.pos.y - 5);
      view.view.zIndex = Math.round(hero.pos.y);
      view.sync({
        state: hero.fsm.state,
        normalizedTime: hero.fsm.normalizedTime,
        facing: hero.facing,
        level: hero.level,
        hitFlash: hero.hitFlash,
        upgradeFlash: hero.upgradeFlash,
        envTint: tint,
        warmBounce: warmth,
      });

      const badge = this.heroBadges.get(hero.pedestalId);
      if (badge) {
        if (badge.revealTimer > 0) badge.revealTimer = Math.max(0, badge.revealTimer - dt);
        const showPlate =
          this.sim.selectedPedestalId === hero.pedestalId ||
          this.hoveredPedestalId === hero.pedestalId ||
          badge.revealTimer > 0;
        const targetAlpha = showPlate ? 1 : 0;
        badge.plate.alpha += (targetAlpha - badge.plate.alpha) * Math.min(1, dt * 11);
        badge.plate.visible = badge.plate.alpha > 0.02;
        badge.starPip.alpha = Math.max(0, 0.85 - badge.plate.alpha);
        badge.starPip.visible = badge.starPip.alpha > 0.05;
      }
    }

    // 4. Sync 2.5D articulated enemies with dynamic brazier-to-canyon envTint (Layer 3)
    const aliveIds = new Set<number>();
    for (const enemy of this.sim.enemies) {
      aliveIds.add(enemy.id);
      let ev = this.enemyViews.get(enemy.id);
      if (!ev) {
        ev = new EnemyPixiView(this.enemyAtlas, this.fireFlameFrames);
        this.enemyViews.set(enemy.id, ev);
        this.actorLayer.addChild(ev.view);
      }
      const { tint } = this.computeEnvTint(enemy.pos, false);
      ev.sync(enemy, tint);
    }
    for (const [id, ev] of this.enemyViews) {
      if (!aliveIds.has(id)) {
        this.actorLayer.removeChild(ev.view);
        ev.dispose();
        this.enemyViews.delete(id);
      }
    }

    // 5. Render glowing projectiles (Layer 4)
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

    // 6. Layer 3.5 Foreground volumetric firelight blooms & drifting twilight mist
    this.updateForegroundAtmosphere(dt);

    // 7. Pooled combat VFX + drifting canyon embers
    this.vfx.update(dt);
    this.updateEmbers(dt);
  }

  private drawAtmosphere(): void {
    const g = this.atmosphereGfx;
    g.clear();
    const t = this.sim.simTime;

    // Gently pulse smooth radial entrance & defense gate glows
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
    if (this.spawnGlowSprite) this.spawnGlowSprite.alpha = 0.36 + pulse * 0.18;
    if (this.gateGlowSprite) this.gateGlowSprite.alpha = 0.32 + pulse * 0.14;

    // Subtle golden route dots in prep mode so road alignment is unmistakable
    if (this.sim.status === 'prep') {
      const path = this.sim.stage.path;
      for (let i = 1; i < path.length - 1; i++) {
        const pt = path[i];
        const a = 0.14 + 0.12 * Math.sin(t * 3.8 - i * 0.45);
        g.circle(pt.x, pt.y, 2.8).fill({ color: 0xe6c87a, alpha: a });
      }
    }

    // Flickering firelight & dancing tongues on all 6 bronze braziers
    for (let i = 0; i < this.sim.stage.braziers.length; i++) {
      const b = this.sim.stage.braziers[i];
      const flick = 0.86 + 0.14 * Math.sin(t * 9.5 + i * 2.1);
      const sway = Math.sin(t * 11 + i * 1.7) * 2.2;
      g.circle(b.x, b.y - 6, 40 * flick).fill({ color: 0xf97316, alpha: 0.12 * flick });
      g.circle(b.x, b.y - 8, 19 * flick).fill({ color: 0xfbbf24, alpha: 0.2 * flick });
      g.poly([b.x - 5.5, b.y - 4, b.x + sway, b.y - 21 * flick, b.x + 5.5, b.y - 4]).fill({
        color: 0xfb923c,
        alpha: 0.72,
      });
      g.poly([b.x - 2.8, b.y - 4, b.x + sway * 0.6, b.y - 14 * flick, b.x + 2.8, b.y - 4]).fill({
        color: 0xfef08a,
        alpha: 0.86,
      });
    }
  }

  private updateForegroundAtmosphere(dt: number): void {
    const t = this.sim.simTime;
    const ww = this.sim.stage.worldWidth;
    const wh = this.sim.stage.worldHeight;

    // 1. Volumetric firelight bloom pulse
    for (let i = 0; i < this.brazierBloomSprites.length; i++) {
      const spr = this.brazierBloomSprites[i];
      const flick = 0.86 + 0.14 * Math.sin(t * 9.2 + i * 2.3);
      spr.alpha = 0.16 * flick;
      spr.scale.set(1.24 * flick, 1.04 * flick);
    }

    // 2. Slow-drifting overhead cloud shadows
    for (const cs of this.cloudShadows) {
      cs.x += cs.speedX * dt;
      if (cs.x > ww + 280) cs.x = -280;
      cs.sprite.position.set(cs.x, cs.y + Math.sin(t * 0.2 + cs.speedX) * 8);
      cs.sprite.alpha = cs.baseAlpha;
    }

    // 3. Lively rising sparks flickering off every brazier
    const lg = this.livingFxGfx;
    lg.clear();
    for (let i = 0; i < this.sim.stage.braziers.length; i++) {
      const b = this.sim.stage.braziers[i];
      for (let s = 0; s < 3; s++) {
        const life = (t * (0.95 + s * 0.28) + i * 0.47 + s * 0.33) % 1;
        const sx = b.x + Math.sin(t * 6.5 + i * 2 + s * 3) * (4 + life * 12);
        const sy = b.y - 12 - life * 44;
        lg.circle(sx, sy, 2.2 - life * 1.2).fill({ color: s === 0 ? 0xfef08a : 0xfb923c, alpha: (1 - life) * 0.95 });
      }
    }

    // 5. Boss-wave storm darkening & occasional distant lightning horizon flash
    const hasBoss = this.sim.enemies.some((e) => e.alive && e.def.isBoss);
    const targetStorm = hasBoss ? 0.18 : 0;
    this.bossStormAlpha += (targetStorm - this.bossStormAlpha) * Math.min(1, dt * 1.4);

    const sdg = this.stormDimGfx;
    sdg.clear();
    if (this.bossStormAlpha > 0.005) {
      sdg.rect(0, 0, ww, wh).fill({ color: 0x050914, alpha: this.bossStormAlpha });
    }

    const wg = this.weatherFxGfx;
    wg.clear();
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = hasBoss ? 3.4 + Math.random() * 3.8 : 9.0 + Math.random() * 6.0;
      this.lightningFlash = hasBoss ? 1.0 : 0.72;
      this.lightningX = 180 + Math.random() * (ww - 360);
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.2);
      const a = this.lightningFlash;
      wg.rect(0, 0, ww, wh).fill({ color: 0xbae6fd, alpha: a * 0.16 });
      const lx = this.lightningX;
      wg.moveTo(lx, 0)
        .lineTo(lx - 18, 52)
        .lineTo(lx + 14, 108)
        .lineTo(lx - 22, 178)
        .stroke({ width: 3.0, color: 0xe0f2fe, alpha: a * 0.88 });
    }
  }

  private drawPedestalsAndRange(simDt: number): void {
    const sg = this.pedestalShadowGfx;
    sg.clear();
    const g = this.pedestalGfx;
    g.clear();
    const ov = this.overlayGfx;
    ov.clear();

    const t = this.sim.simTime;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);

    for (const ped of this.sim.stage.pedestals) {
      const hero = this.sim.heroes.get(ped.id);
      const selected = this.sim.selectedPedestalId === ped.id;
      const hovered = this.hoveredPedestalId === ped.id;
      const pedSpr = this.pedestalSprites.get(ped.id);
      const sealTxt = this.pedestalSealTexts.get(ped.id);

      if (hero) {
        if (sealTxt) sealTxt.visible = false;
        // Map already includes hand-painted circular stone watchtower pedestals; keep duplicate sprite hidden
        if (pedSpr) {
          pedSpr.visible = false;
        }
        // Subtle grounding halo anchoring the hero cleanly onto the built-in watchtower floor
        sg.ellipse(ped.pos.x, ped.pos.y + 4, 26, 12).fill({ color: 0x04070e, alpha: 0.36 });
        sg.ellipse(ped.pos.x, ped.pos.y + 2, 18, 8).fill({ color: 0x03050a, alpha: 0.48 });

        const accent = parseInt(hero.def.visual.accentColor.replace('#', ''), 16);
        const rimColor = selected ? 0xf3d58d : lerpRgb(0xc8a35a, accent, 0.5);
        g.ellipse(ped.pos.x, ped.pos.y + 2, 32, 14.5).stroke({
          width: selected ? 2.4 : hovered ? 1.8 : 1.2,
          color: rimColor,
          alpha: selected ? 0.9 : hovered ? 0.68 : 0.28 + pulse * 0.14,
        });

        // Subtle strategist Bagua floor etching
        if (hero.def.archetypeId === 'strategist') {
          g.ellipse(ped.pos.x, ped.pos.y + 1, 24, 10.5).stroke({
            width: 1.1,
            color: 0x7dd3fc,
            alpha: 0.28 + 0.16 * Math.sin(t * 4.5),
          });
        }

        if (selected) {
          const range = this.sim.getHeroEffectiveRange(hero);
          ov.circle(ped.pos.x, ped.pos.y, range)
            .fill({ color: accent, alpha: 0.065 })
            .stroke({ width: 1.6, color: 0xe6c87a, alpha: 0.55 });
        }
      } else {
        if (pedSpr) pedSpr.visible = false;
        if (sealTxt) sealTxt.visible = false;

        // Sleek blue fluorescent pulsing beacon on empty watchtowers (disappears once a hero is placed)
        const glowAlpha = selected ? 0.95 : hovered ? 0.85 : 0.46 + pulse * 0.28;
        const outerColor = selected ? 0x7dd3fc : 0x0ea5e9;
        const innerColor = selected ? 0xe0f2fe : 0x38bdf8;

        // Soft outer cyan fluorescent bloom (fitted snugly inside watchtower battlements)
        g.ellipse(ped.pos.x, ped.pos.y, 21.5 + pulse * 1.4, 10.9 + pulse * 0.7).fill({
          color: 0x0ea5e9,
          alpha: selected || hovered ? 0.28 : 0.12 + pulse * 0.08,
        });
        // Bright neon blue ring
        g.ellipse(ped.pos.x, ped.pos.y, 18.8, 9.5)
          .fill({ color: 0x38bdf8, alpha: selected || hovered ? 0.24 : 0.1 + pulse * 0.06 })
          .stroke({
            width: selected ? 2.2 : hovered ? 1.9 : 1.5,
            color: outerColor,
            alpha: glowAlpha,
          });
        // Crisp fluorescent inner core ring
        g.ellipse(ped.pos.x, ped.pos.y, 12.2 + pulse * 0.9, 6.2 + pulse * 0.45).stroke({
          width: 1.2,
          color: innerColor,
          alpha: glowAlpha * 0.92,
        });
        g.ellipse(ped.pos.x, ped.pos.y, 5.4, 2.7).fill({
          color: 0xe0f2fe,
          alpha: 0.3 + pulse * 0.28,
        });
        // 4 subtle cyan fluorescent cardinal ticks
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          const x1 = ped.pos.x + Math.cos(a) * 12.6;
          const y1 = ped.pos.y + Math.sin(a) * 6.4;
          const x2 = ped.pos.x + Math.cos(a) * 18.8;
          const y2 = ped.pos.y + Math.sin(a) * 9.5;
          g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 1.2, color: innerColor, alpha: glowAlpha * 0.85 });
        }
      }
    }

    // Interactive Three Kingdoms powder keg barrels on chokepoints
    for (const trap of this.sim.traps) {
      const ready = trap.timer <= 0;
      const canAfford = this.sim.gold >= trap.cost && this.sim.status === 'playing';
      const tx = trap.pos.x;
      const ty = trap.pos.y;

      // Ground contact shadow & dashed glowing red-orange AoE range ring (25% smaller so road stays clear)
      sg.ellipse(tx, ty + 3, 15, 6.4).fill({ color: 0x05080f, alpha: ready ? 0.56 : 0.24 });
      if (ready) {
        const rx = 28;
        const ry = 15;
        const segs = 12;
        const dashColor = canAfford ? 0xf97316 : 0x78716c;
        const dashAlpha = canAfford ? 0.55 + pulse * 0.35 : 0.25;
        for (let s = 0; s < segs; s++) {
          const a0 = (s / segs) * Math.PI * 2 + t * 0.25;
          const a1 = a0 + (Math.PI * 2) / segs * 0.58;
          g.moveTo(tx + Math.cos(a0) * rx, ty + Math.sin(a0) * ry)
            .lineTo(tx + Math.cos(a1) * rx, ty + Math.sin(a1) * ry)
            .stroke({ width: canAfford ? 1.8 : 1.0, color: dashColor, alpha: dashAlpha });
        }
        g.ellipse(tx, ty + 2, 16.5 + pulse * 2.2, 8 + pulse * 1.1).stroke({
          width: canAfford ? 1.3 : 0.8,
          color: canAfford ? 0xef4444 : 0x78716c,
          alpha: canAfford ? 0.42 + pulse * 0.28 : 0.2,
        });
      }

      if (this.powderKegTex) {
        let spr = this.trapSprites.get(trap.id);
        if (!spr) {
          spr = new Sprite(this.powderKegTex);
          spr.anchor.set(0.5, 0.92);
          this.actorLayer.addChild(spr);
          this.trapSprites.set(trap.id, spr);
        }
        spr.position.set(tx, ty + 5);
        spr.zIndex = Math.round(ty);
        const breathe = ready && canAfford ? 1 + pulse * 0.04 : 1;
        spr.scale.set(0.21 * breathe, 0.21 * breathe);
        spr.alpha = ready ? 1 : 0.35;
        spr.tint = ready ? (canAfford ? 0xffffff : 0xb0b0b0) : 0x57534e;
      } else {
        // Fallback primitive barrel while texture loads
        ov.roundRect(tx - 8, ty - 12, 16, 14, 3)
          .fill({ color: ready ? 0x8b4513 : 0x3f3f46, alpha: ready ? 0.96 : 0.55 })
          .stroke({ width: 1.2, color: 0xf59e0b, alpha: 0.9 });
      }

      // Live fuse spark + floating tap indicator bobbing above ready keg
      if (ready && canAfford) {
        ov.circle(tx + 7.5, ty - 31, 1.8 + pulse * 1.4).fill({ color: 0xfef08a, alpha: 0.95 });
        ov.circle(tx + 7.5, ty - 31, 4.2 + pulse * 1.8).fill({ color: 0xf97316, alpha: 0.34 });
        const bobY = ty - 45 - Math.sin(t * 4.2) * 3;
        ov.circle(tx, bobY, 6).fill({ color: 0x1c120e, alpha: 0.72 }).stroke({ width: 1.4, color: 0xf97316, alpha: 0.9 });
        ov.circle(tx, bobY, 2.6 + pulse * 1.0).fill({ color: 0xfef08a, alpha: 0.95 });
      }

      let lbl = this.trapLabels.get(trap.id);
      if (!lbl) {
        lbl = new Text({
          text: `${trap.cost}`,
          style: {
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: 10,
            fontWeight: '800',
            fill: 0xfef08a,
            stroke: { color: 0x090b10, width: 3 },
          },
        });
        lbl.anchor.set(0.5, 0);
        this.badgeLayer.addChild(lbl);
        this.trapLabels.set(trap.id, lbl);
      }
      lbl.position.set(tx, ty + 7);
      if (ready) {
        lbl.text = `🔥${trap.cost}`;
        lbl.style.fill = canAfford ? 0xfef08a : 0x9ca3af;
      } else {
        lbl.text = `${Math.ceil(trap.timer)}s`;
        lbl.style.fill = 0x94a3b8;
      }
    }

    // Persistent roaring Fire Tactic & Barrel Scorch Zones (100% lockstep with sim.activeFireZones!)
    const fg = this.fireZoneGfx;
    fg.clear();
    const nowT = this.sim.simTime;
    const activeZoneMap = new Map<number, { remaining: number; duration: number }>();
    for (const z of this.sim.activeFireZones) {
      activeZoneMap.set(z.id, { remaining: z.remaining, duration: z.duration });
    }
    for (let i = this.burnZones.length - 1; i >= 0; i--) {
      const bz = this.burnZones[i];
      let p: number;
      let fadeIn: number;
      let fadeOut: number;
      if (bz.fireZoneId !== undefined) {
        const live = activeZoneMap.get(bz.fireZoneId);
        if (!live || live.remaining <= 0) {
          this.burnZones.splice(i, 1);
          continue;
        }
        bz.age = live.duration - live.remaining;
        p = Math.min(1, bz.age / live.duration);
        fadeIn = Math.min(1, bz.age / 0.14);
        fadeOut = Math.min(1, live.remaining / 0.65);
      } else {
        bz.age += simDt;
        if (bz.age >= bz.duration) {
          this.burnZones.splice(i, 1);
          continue;
        }
        p = bz.age / bz.duration;
        fadeIn = Math.min(1, bz.age / 0.14);
        fadeOut = Math.min(1, (1 - p) / 0.28);
      }
      const life = fadeIn * fadeOut;

      // Subtle dark scorched road patch + warm glowing ember bed directly underneath painted flame sprites
      fg.ellipse(bz.x, bz.y, bz.radius * 0.72, bz.radius * 0.38).fill({
        color: 0x1c120e,
        alpha: 0.44 * life,
      });
      fg.ellipse(bz.x, bz.y, bz.radius * 0.54, bz.radius * 0.28).fill({
        color: 0xea580c,
        alpha: (0.2 + 0.06 * Math.sin(nowT * 14 + i)) * life * bz.intensity,
      });
    }

    // Flying wooden barrel splinters, iron hoops & sparks on detonation
    for (let i = this.barrelSplinters.length - 1; i >= 0; i--) {
      const sp = this.barrelSplinters[i];
      sp.age += simDt;
      if (sp.age >= sp.duration) {
        this.barrelSplinters.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * simDt;
      sp.y += sp.vy * simDt;
      sp.vy += 420 * simDt;
      sp.rot += sp.vr * simDt;
      const a = 1 - sp.age / sp.duration;
      const cx = Math.cos(sp.rot) * sp.w * 0.5;
      const sy = Math.sin(sp.rot) * sp.w * 0.5;
      ov.moveTo(sp.x - cx, sp.y - sy)
        .lineTo(sp.x + cx, sp.y + sy)
        .stroke({ width: sp.h, color: sp.color, alpha: a });
    }

    // Expanding horizontal explosion shockwaves (powder kegs & Fire Tactic)
    for (let i = this.blastWaves.length - 1; i >= 0; i--) {
      const bw = this.blastWaves[i];
      bw.age += simDt;
      const p = Math.min(1, bw.age / bw.duration);
      if (p >= 1) {
        this.blastWaves.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - p, 2.5);
      const r = bw.radius * easeOut;
      const alpha = (1 - p) * 0.85;
      ov.ellipse(bw.x, bw.y, r, r * 0.56)
        .fill({ color: bw.color, alpha: alpha * 0.14 })
        .stroke({ width: 4.5 * (1 - p) + 1.4, color: bw.color, alpha });
    }

    // Painted Barrel Blast Explosion Sprites (solid broken staves + glowing core)
    for (let i = this.spriteExplosions.length - 1; i >= 0; i--) {
      const ex = this.spriteExplosions[i];
      ex.age += simDt;
      const p = Math.min(1, ex.age / ex.duration);
      if (p >= 1) {
        ex.spr.destroy();
        this.spriteExplosions.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - p, 3);
      const sc = ex.startScale + (ex.endScale - ex.startScale) * ease;
      ex.spr.scale.set(sc);
      ex.spr.alpha = p < 0.25 ? 1 : Math.max(0, 1 - (p - 0.25) / 0.75);
    }

    // Diagonal Falling Fire Meteors & Barrel Fireball Shrapnel
    for (let i = this.fireMeteors.length - 1; i >= 0; i--) {
      const mt = this.fireMeteors[i];
      if (mt.delay > 0) {
        mt.delay -= simDt;
        continue;
      }
      mt.age += simDt;
      const p = Math.min(1, mt.age / mt.duration);
      if (p >= 1) {
        if (mt.spawnFlameOnHit) {
          this.blastWaves.push({ x: mt.targetX, y: mt.targetY, radius: 46, age: 0, duration: 0.28, color: 0xfde047 });
          if (this.barrelBlastTex) {
            const bspr = new Sprite(this.barrelBlastTex);
            bspr.anchor.set(0.5, 0.56);
            bspr.position.set(mt.targetX, mt.targetY - 10);
            bspr.scale.set(0.18);
            bspr.blendMode = 'add';
            this.vfxSpriteLayer.addChild(bspr);
            this.spriteExplosions.push({ spr: bspr, age: 0, duration: 0.38, startScale: 0.18, endScale: 0.44 });
          }
          if (this.fireFlameTex) {
            const fspr = new Sprite(this.fireFlameTex);
            fspr.anchor.set(0.5, 0.88);
            fspr.blendMode = 'add';
            fspr.position.set(mt.targetX, mt.targetY + 4);
            fspr.alpha = 0;
            this.vfxSpriteLayer.addChild(fspr);
            const fsc = 0.46 + Math.random() * 0.2;
            this.paintedFlames.push({
              spr: fspr,
              age: 0,
              duration: mt.fireZoneDuration ?? 9.2,
              baseScaleX: fsc,
              baseScaleY: fsc * 1.12,
              phase: Math.random() * 6.28,
              delay: 0,
              fireZoneId: mt.fireZoneId,
            });
          }
          this.vfx.spawnBurst({ x: mt.targetX, y: mt.targetY }, '#f97316', 12);
        }
        mt.spr.destroy();
        this.fireMeteors.splice(i, 1);
        continue;
      }
      const easeIn = p * p;
      mt.spr.alpha = Math.min(1, p / 0.15) * (mt.spawnFlameOnHit ? 1 : 1 - p * 0.85);
      mt.spr.position.set(
        mt.startX + (mt.targetX - mt.startX) * easeIn,
        mt.startY + (mt.targetY - mt.startY) * easeIn
      );
      mt.spr.scale.set(mt.scale * (0.85 + p * 0.25));
    }

    // Roaring 9-Frame Hand-Painted Flipbook Bonfire Flames (15 FPS organic liquid fire, 100% synced to sim!)
    for (let i = this.paintedFlames.length - 1; i >= 0; i--) {
      const fl = this.paintedFlames[i];
      if (fl.delay > 0) {
        fl.delay -= simDt;
        continue;
      }
      fl.age += simDt;
      let fadeIn = Math.min(1, fl.age / 0.14);
      let fadeOut: number;
      if (fl.fireZoneId !== undefined) {
        const live = activeZoneMap.get(fl.fireZoneId);
        if (!live || live.remaining <= 0) {
          fl.spr.destroy();
          this.paintedFlames.splice(i, 1);
          continue;
        }
        // Stay roaring full brightness until the final 0.6s dying-ember fade (matching ignition cutoff!)
        fadeOut = Math.min(1, live.remaining / 0.6);
      } else {
        const p = Math.min(1, fl.age / fl.duration);
        if (p >= 1) {
          fl.spr.destroy();
          this.paintedFlames.splice(i, 1);
          continue;
        }
        fadeOut = Math.min(1, (1 - p) / 0.25);
      }
      const life = fadeIn * fadeOut;
      if (this.fireFlameFrames.length > 0) {
        const frameIdx = Math.floor(nowT * 15 + fl.phase * 3) % this.fireFlameFrames.length;
        fl.spr.texture = this.fireFlameFrames[frameIdx];
      }
      fl.spr.scale.set(fl.baseScaleX, fl.baseScaleY * Math.max(0.45, life));
      fl.spr.skew.x = 0;
      fl.spr.alpha = life * 0.94;
    }

    // Animate independent layered props (ZERO warping of static stone cliffs/roads!) + grounded contact shadow
    for (const sp of this.swayingProps) {
      const shRx = sp.type === 'pine_tree' ? 32 * Math.abs(sp.baseScaleX) : 10 * Math.abs(sp.baseScaleX);
      const shRy = sp.type === 'pine_tree' ? 11 * sp.baseScaleY : 4.5 * sp.baseScaleY;
      sg.ellipse(sp.spr.x, sp.spr.y + 1, shRx, shRy).fill({ color: 0x05080f, alpha: sp.type === 'pine_tree' ? 0.42 : 0.34 });
      if (sp.type === 'pine_tree') {
        const sway = Math.sin(nowT * 1.15 + sp.phase) * 0.032 + Math.sin(nowT * 2.3 + sp.phase * 1.7) * 0.011;
        sp.spr.skew.x = sway;
        sp.spr.scale.set(sp.baseScaleX, sp.baseScaleY * (1 + Math.sin(nowT * 1.4 + sp.phase) * 0.012));
      } else {
        const wave = Math.sin(nowT * 2.9 + sp.phase) * 0.068 + Math.sin(nowT * 5.6 + sp.phase * 1.3) * 0.026;
        sp.spr.skew.x = wave;
        sp.spr.rotation = Math.sin(nowT * 2.1 + sp.phase) * 0.028;
      }
    }

    // Live fiery targeting reticle while player is aiming Fire Tactic
    if (this.fireTargeting && this.fireAimPos) {
      const ax = this.fireAimPos.x;
      const ay = this.fireAimPos.y;
      const rr = 165;
      ov.ellipse(ax, ay, rr, rr * 0.62)
        .fill({ color: 0xef4444, alpha: 0.12 + pulse * 0.06 })
        .stroke({ width: 2.2, color: 0xf97316, alpha: 0.85 });
      ov.circle(ax, ay, 8 + pulse * 3).stroke({ width: 2, color: 0xfef08a, alpha: 0.95 });
    }
  }

  private updateEmbers(dt: number): void {
    const g = this.emberGfx;
    g.clear();
    const ww = this.sim.stage.worldWidth;
    const wh = this.sim.stage.worldHeight;
    for (const em of this.embers) {
      em.y -= em.vy * dt;
      em.x += (em.vx + Math.sin(this.sim.simTime * 2 + em.phase) * 7) * dt;
      if (em.y < -8) {
        em.y = wh + 8;
        em.x = Math.random() * ww;
      }
      if (em.x < -8) em.x = ww + 8;
      if (em.x > ww + 8) em.x = -8;
      const a = 0.22 + 0.38 * (0.5 + 0.5 * Math.sin(this.sim.simTime * 5 + em.phase));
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
    for (const badge of this.heroBadges.values()) {
      badge.starPip.destroy();
      badge.plate.destroy({ children: true });
    }
    this.heroBadges.clear();
    for (const lbl of this.trapLabels.values()) {
      lbl.destroy();
    }
    this.trapLabels.clear();
    for (const spr of this.trapSprites.values()) {
      spr.destroy();
    }
    this.trapSprites.clear();
    for (const sp of this.swayingProps) sp.spr.destroy();
    this.swayingProps.length = 0;
    for (const ex of this.spriteExplosions) ex.spr.destroy();
    this.spriteExplosions.length = 0;
    for (const mt of this.fireMeteors) mt.spr.destroy();
    this.fireMeteors.length = 0;
    for (const fl of this.paintedFlames) fl.spr.destroy();
    this.paintedFlames.length = 0;
    for (const ev of this.enemyViews.values()) ev.dispose();
    this.enemyViews.clear();
    for (const tex of this.generatedTextures) tex.destroy(true);
    this.generatedTextures.length = 0;
    this.vfx.dispose();
    for (const k of this.preloadedKeys) {
      this.resources.release(k);
    }
    this.preloadedKeys.length = 0;
    this.resources.release(`tex:${this.sim.stage.mapTexturePath}`);
    this.app.destroy(true, { children: true });
  }
}
