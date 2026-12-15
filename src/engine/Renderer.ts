import type { SpriteKey } from '../assets/spriteData';
import { TACTICS, UNITS } from '../data/units';
import type {
  CapturePointState,
  OrientationMode,
  RollingLogEntity,
  SupplyWagonEntity,
  TowerEntity,
  UnitEntity,
  Vec2,
} from '../types';
import {
  paintBattlefieldTerrain,
  paintCaptureGranary,
  paintIllustratedTower,
  paintIllustratedUnit,
  paintObstacleRock,
  paintScenicProp,
  type PaintHelper,
} from './ArtPainter';
import { GameEngine, WORLD_LENGTH, WORLD_WIDTH } from './GameEngine';
import { resolveUnitSpriteKey, SPRITE_META, SpriteAtlas } from './SpriteAtlas';

export interface ViewportTransform {
  isPortrait: boolean;
  scale: number;
  ox: number;
  oy: number;
  cssWidth: number;
  cssHeight: number;
}

export interface DragCommandPreview {
  squadId: number;
  from: Vec2;
  to: Vec2;
}

const INK = '#1c1917';

function toScreenAngle(worldAngle: number, isPortrait: boolean): number {
  return isPortrait ? Math.atan2(-Math.cos(worldAngle), Math.sin(worldAngle)) : worldAngle;
}

export class BattlefieldRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private orientationMode: OrientationMode = 'landscape';
  public readonly atlas: SpriteAtlas;
  public pointerWorldPos: Vec2 | null = null;
  public dragPreview: DragCommandPreview | null = null;

  // v3.2 Continuous Free Zoom (0.62x bird's-eye overview .. 1.85x close-up) + Pan + Tactical Mini-Map
  public static readonly MIN_ZOOM = 0.62;
  public static readonly MAX_ZOOM = 1.85;
  public cameraZoom = 1;
  private camCenterU = 460;
  private camCenterV = 300;
  private miniMapRect: { x: number; y: number; w: number; h: number } | null = null;

  public transform: ViewportTransform = {
    isPortrait: false,
    scale: 1,
    ox: 0,
    oy: 0,
    cssWidth: 800,
    cssHeight: 480,
  };

  constructor(canvas: HTMLCanvasElement, atlas?: SpriteAtlas) {
    this.canvas = canvas;
    this.atlas = atlas ?? new SpriteAtlas();
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    if (typeof ctx.roundRect !== 'function') {
      ctx.roundRect = function (
        x: number,
        y: number,
        w: number,
        h: number,
        radii?: number | DOMPointInit | Iterable<number | DOMPointInit>
      ) {
        const r = typeof radii === 'number' ? Math.min(radii, w / 2, h / 2) : 6;
        this.moveTo(x + r, y);
        this.lineTo(x + w - r, y);
        this.quadraticCurveTo(x + w, y, x + w, y + r);
        this.lineTo(x + w, y + h - r);
        this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        this.lineTo(x + r, y + h);
        this.quadraticCurveTo(x, y + h, x, y + h - r);
        this.lineTo(x, y + r);
        this.quadraticCurveTo(x, y, x + r, y);
        this.closePath();
      };
    }
    this.ctx = ctx;
  }

  public setOrientationMode(mode: OrientationMode): void {
    this.orientationMode = mode;
  }

  public getOrientationMode(): OrientationMode {
    return this.orientationMode;
  }

  public resetCamera(): void {
    this.cameraZoom = 1;
    this.camCenterU = 460;
    this.camCenterV = 300;
  }

  /** Zoom level where 100% of the battlefield fits cleanly inside the viewport */
  public getFitZoom(): number {
    const { isPortrait, cssWidth, cssHeight } = this.transform;
    const logicalW = isPortrait ? WORLD_WIDTH : WORLD_LENGTH;
    const logicalH = isPortrait ? WORLD_LENGTH : WORLD_WIDTH;
    const fitScale = Math.min(cssWidth / logicalW, cssHeight / logicalH);
    const baseScale = isPortrait ? fitScale : Math.max(cssWidth / logicalW, cssHeight / logicalH);
    if (baseScale <= 0.001) return 0.82;
    return Math.max(BattlefieldRenderer.MIN_ZOOM, Math.min(1, fitScale / baseScale));
  }

  public setZoom(targetZoom: number, anchorClientX?: number, anchorClientY?: number): number {
    const clamped = Math.max(
      BattlefieldRenderer.MIN_ZOOM,
      Math.min(BattlefieldRenderer.MAX_ZOOM, Math.round(targetZoom * 100) / 100)
    );
    const hasAnchor = anchorClientX !== undefined && anchorClientY !== undefined;
    const beforeWorld = hasAnchor ? this.screenToWorld(anchorClientX, anchorClientY) : null;

    this.cameraZoom = clamped;
    this.resize();

    if (beforeWorld && anchorClientX !== undefined && anchorClientY !== undefined) {
      const afterWorld = this.screenToWorld(anchorClientX, anchorClientY);
      this.camCenterU += beforeWorld.u - afterWorld.u;
      this.camCenterV += beforeWorld.v - afterWorld.v;
      this.clampCamera();
      this.resize();
    }
    return this.cameraZoom;
  }

  public zoomBy(factor: number, anchorClientX?: number, anchorClientY?: number): number {
    return this.setZoom(this.cameraZoom * factor, anchorClientX, anchorClientY);
  }

  public cycleZoomPreset(): number {
    const fit = Math.round(Math.min(0.84, this.getFitZoom()) * 100) / 100;
    if (this.cameraZoom > 1.18) {
      // Close-up -> Full Overview (zoomed out!)
      return this.setZoom(fit);
    }
    if (this.cameraZoom < 0.94) {
      // Overview -> Full-Bleed 100%
      return this.setZoom(1);
    }
    // Full-Bleed -> Close-up 1.38x
    return this.setZoom(1.38);
  }

  public toggleZoom(): number {
    return this.cycleZoomPreset();
  }

  public canPan(): boolean {
    const { isPortrait, scale, cssWidth, cssHeight } = this.transform;
    const mapW = (isPortrait ? WORLD_WIDTH : WORLD_LENGTH) * scale;
    const mapH = (isPortrait ? WORLD_LENGTH : WORLD_WIDTH) * scale;
    return mapW > cssWidth + 6 || mapH > cssHeight + 6;
  }

  public panByScreenDelta(dx: number, dy: number): void {
    const { isPortrait, scale } = this.transform;
    if (scale <= 0.01) return;
    if (isPortrait) {
      this.camCenterV -= dx / scale;
      this.camCenterU += dy / scale;
    } else {
      this.camCenterU -= dx / scale;
      this.camCenterV -= dy / scale;
    }
    this.clampCamera();
  }

  public centerCameraOn(pos: Vec2): void {
    this.camCenterU = pos.u;
    this.camCenterV = pos.v;
    this.clampCamera();
  }

  public tryMiniMapJump(clientX: number, clientY: number): boolean {
    if (!this.miniMapRect) return false;
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const m = this.miniMapRect;
    if (sx >= m.x && sx <= m.x + m.w && sy >= m.y && sy <= m.y + m.h) {
      const u = ((sx - m.x) / m.w) * WORLD_LENGTH;
      const v = ((sy - m.y) / m.h) * WORLD_WIDTH;
      this.centerCameraOn({ u, v });
      return true;
    }
    return false;
  }

  private clampCamera(): void {
    this.camCenterU = Math.max(0, Math.min(WORLD_LENGTH, this.camCenterU));
    this.camCenterV = Math.max(0, Math.min(WORLD_WIDTH, this.camCenterV));
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.max(200, Math.floor(rect.width));
    const h = Math.max(200, Math.floor(rect.height));

    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';

    const isPortrait =
      this.orientationMode === 'portrait'
        ? true
        : this.orientationMode === 'landscape'
          ? false
          : h > w * 1.15;

    const logicalW = isPortrait ? WORLD_WIDTH : WORLD_LENGTH;
    const logicalH = isPortrait ? WORLD_LENGTH : WORLD_WIDTH;

    // Full-Bleed Landscape Cover Scale (ZERO black side/top bars in Landscape!)
    const baseScale = isPortrait
      ? Math.min(w / logicalW, h / logicalH)
      : Math.max(w / logicalW, h / logicalH);
    const scale = baseScale * this.cameraZoom;

    const mapW = logicalW * scale;
    const mapH = logicalH * scale;

    let ox: number;
    let oy: number;

    if (mapW <= w + 1) {
      ox = (w - mapW) * 0.5;
    } else {
      const desiredOx = isPortrait ? w * 0.5 - this.camCenterV * scale : w * 0.5 - this.camCenterU * scale;
      ox = Math.max(w - mapW, Math.min(0, desiredOx));
      if (!isPortrait) this.camCenterU = (w * 0.5 - ox) / scale;
    }

    if (mapH <= h + 1) {
      oy = (h - mapH) * 0.5;
    } else {
      const desiredOy = isPortrait
        ? h * 0.5 - (WORLD_LENGTH - this.camCenterU) * scale
        : h * 0.5 - this.camCenterV * scale;
      oy = Math.max(h - mapH, Math.min(0, desiredOy));
      if (!isPortrait) this.camCenterV = (h * 0.5 - oy) / scale;
    }

    this.transform = { isPortrait, scale, ox, oy, cssWidth: w, cssHeight: h };
  }

  public worldToScreen(p: Vec2): { x: number; y: number } {
    const { isPortrait, scale, ox, oy } = this.transform;
    if (isPortrait) {
      return {
        x: ox + p.v * scale,
        y: oy + (WORLD_LENGTH - p.u) * scale,
      };
    }
    return {
      x: ox + p.u * scale,
      y: oy + p.v * scale,
    };
  }

  public screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const { isPortrait, scale, ox, oy } = this.transform;

    if (isPortrait) {
      return {
        u: WORLD_LENGTH - (sy - oy) / scale,
        v: (sx - ox) / scale,
      };
    }
    return {
      u: (sx - ox) / scale,
      v: (sy - oy) / scale,
    };
  }

  public render(engine: GameEngine, nowSec: number): void {
    this.resize();
    const ctx = this.ctx;
    const { cssWidth, cssHeight, scale, ox, oy, isPortrait } = this.transform;

    const mapImg = this.atlas.get(engine.stage.biome);
    if (mapImg) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.drawImage(mapImg, 0, 0, cssWidth, cssHeight);
      ctx.restore();
      ctx.fillStyle = 'rgba(22, 18, 12, 0.55)';
      ctx.fillRect(0, 0, cssWidth, cssHeight);
    } else {
      ctx.fillStyle = '#1b1610';
      ctx.fillRect(0, 0, cssWidth, cssHeight);
    }

    ctx.save();
    if (engine.screenShake > 0.2) {
      const mag = engine.screenShake * scale * 0.7;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    const mapW = (isPortrait ? WORLD_WIDTH : WORLD_LENGTH) * scale;
    const mapH = (isPortrait ? WORLD_LENGTH : WORLD_WIDTH) * scale;
    const helper: PaintHelper = {
      worldToScreen: (p) => this.worldToScreen(p),
      scale,
      isPortrait,
      ox,
      oy,
      mapW,
      mapH,
    };

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(ox, oy, mapW, mapH, Math.max(4, 8 * scale));
    ctx.clip();

    // 1. Hand-painted Kingdom Rush HD Battlefield Map per stage biome
    if (mapImg) {
      ctx.save();
      if (isPortrait) {
        ctx.translate(ox, oy + mapH);
        ctx.rotate(-Math.PI / 2);
        ctx.drawImage(mapImg, 0, 0, mapH, mapW);
      } else {
        ctx.drawImage(mapImg, ox, oy, mapW, mapH);
      }
      ctx.restore();
    } else {
      paintBattlefieldTerrain(ctx, helper, nowSec);
      for (const prop of engine.stage.props) {
        paintScenicProp(ctx, prop, helper, nowSec);
      }
      for (const obs of engine.stage.obstacles) {
        paintObstacleRock(ctx, obs.pos, obs.radius, helper);
      }
    }

    // 1b. Living Battlefield Depth: Drifting Cloud Shadows across the valley
    this.drawDriftingCloudShadows(engine.stage.biome, nowSec);

    // 1c. v4.0 Physical Terrain Barriers (Cliffs, Rivers, Bridges, City Walls) & Micro-Terrain Zones!
    this.drawTerrainBarriersAndZones(engine, nowSec);

    // 2. Subtle front-line deployment boundary (highlights bright when deploying!)
    this.drawDeploymentZone(engine, nowSec);

    // 2b. Hulao Pass Rolling Log Warning Lane
    if (engine.rollingLogWarningTimer > 0) {
      this.drawRollingLogWarning(nowSec);
    }

    // 2c. Tactical Forward & Flank Carved Stone Build Pads (Direction B)
    this.drawBuildPads(engine, nowSec);

    // 3. Midfield Granary Capture Point(s) (1 central or 2 north/south!)
    for (const cp of engine.capturePoints) {
      this.drawSpriteCaptureGranary(cp, helper, nowSec);
    }

    // 4. Active Strategist Tactic Zones (Rally, Fire, Thunder Bagua, Frost Blizzard)
    this.drawZones(engine, nowSec);

    // 4a. Smart Enemy Commander Telegraphed Danger Circles (Fire / Arrow Volley / War Drum!)
    this.drawEnemyTelegraphs(engine, nowSec);

    // 4b. Iron Chain Links connecting all chained enemy units (Pang Tong Combo setup!)
    this.drawIronChains(engine, nowSec);

    // 5. Depth-sorted Buildings, Supply Wagons & Units interleaved by screen Y!
    type DrawItem = { sortY: number; draw: () => void };
    const drawList: DrawItem[] = [];

    for (const tower of engine.towers) {
      const sy = this.worldToScreen(tower.pos).y;
      drawList.push({
        sortY: sy,
        draw: () => this.drawSpriteTower(tower, helper, nowSec, engine.enemyCampShieldTimer, engine.beaconTimer),
      });
    }

    for (const wagon of engine.supplyWagons) {
      const sy = this.worldToScreen(wagon.pos).y;
      drawList.push({
        sortY: sy,
        draw: () => this.drawSupplyWagon(wagon, nowSec),
      });
    }

    for (const log of engine.rollingLogs) {
      const sy = this.worldToScreen(log.pos).y;
      drawList.push({
        sortY: sy + 10,
        draw: () => this.drawRollingLog(log, nowSec),
      });
    }

    for (const u of engine.units) {
      const sy = this.worldToScreen(u.pos).y;
      const isSelected = u.squadId === engine.selectedSquadId && !u.isEnemy;
      drawList.push({
        sortY: sy,
        draw: () => this.drawSpriteUnit(u, isSelected, helper, nowSec),
      });
    }

    // Selected squad / hero order lines drawn under units
    this.drawActiveOrders(engine);

    // Catapult boulder impact target rings drawn on ground
    for (const p of engine.projectiles) {
      if (p.kind === 'boulder') {
        const sp = this.worldToScreen(p.targetPos);
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
        ctx.lineWidth = Math.max(1.5, 2.2 * scale);
        ctx.setLineDash([5 * scale, 4 * scale]);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, p.splashRadius * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) {
      item.draw();
    }

    // 6. Feathered Arrows (with Fire Arrow glow!) & Flaming Boulders
    for (const p of engine.projectiles) {
      this.drawProjectile(p, nowSec);
    }

    // 7. Multi-layered Combat VFX, Active Hero Duel Ring, East Wind Streaks, Particles & Lighting
    if (engine.activeDuel) {
      this.drawActiveDuel(engine, nowSec);
    }
    this.drawEffects(engine);
    this.drawEnemyTelegraphLabels(engine);
    if (engine.eastWindActive) {
      this.drawEastWindStreaks(nowSec);
    }
    this.drawAmbientParticles(engine.stage.biome, nowSec);
    this.drawAtmosphericLighting(engine, nowSec);

    // 8. Live Drag-to-Command Arrow
    if (this.dragPreview && engine.status === 'playing') {
      this.drawDragArrow(this.dragPreview);
    }

    // 9. Floating Combat Texts
    this.drawFloatingTexts(engine);

    // 10. Aiming overlays (Hero Dash/Ult aim OR Free Deploy OR Strategist Tactic)
    if (engine.armedHeroAction && engine.status === 'playing') {
      this.drawHeroAimOverlay(engine, nowSec);
    } else if (engine.armedDeployKind && engine.status === 'playing') {
      this.drawDeployGhostOverlay(engine, nowSec);
    } else if (engine.armedTactic && engine.status === 'playing') {
      this.drawTacticAimOverlay(engine, nowSec);
    }

    // Warm antique bronze-gold battlefield border frame
    ctx.strokeStyle = 'rgba(218, 174, 88, 0.84)';
    ctx.lineWidth = Math.max(2.5, 3.6 * scale);
    ctx.strokeRect(ox + 1.5, oy + 1.5, mapW - 3, mapH - 3);

    ctx.restore();
    ctx.restore();

    // 11. Interactive Tactical Mini-Map (shown when zoomed or on narrower landscape viewports!)
    this.drawMiniMap(engine);
  }

  private drawSpriteCaptureGranary(cp: CapturePointState, h: PaintHelper, nowSec: number): void {
    const granaryImg = this.atlas.get('granary');
    if (!granaryImg) {
      paintCaptureGranary(this.ctx, cp, h, nowSec);
      return;
    }

    const ctx = this.ctx;
    const sp = this.worldToScreen(cp.pos);
    const s = h.scale;
    const r = cp.radius * s;
    const isLocked = cp.lockTimer > 0;

    ctx.save();

    // 1. Subtle team territory wash inside the circular stone plaza
    ctx.fillStyle =
      cp.owner === 'player'
        ? 'rgba(34, 197, 94, 0.16)'
        : cp.owner === 'enemy'
          ? 'rgba(234, 179, 8, 0.18)'
          : 'rgba(255, 255, 255, 0.04)';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Outer dashed or glowing Protection Shield ring
    if (isLocked) {
      const pulse = 0.74 + Math.sin(nowSec * 6) * 0.2;
      ctx.strokeStyle = cp.owner === 'player' ? `rgba(56, 189, 248, ${pulse})` : `rgba(251, 191, 36, ${pulse})`;
      ctx.lineWidth = Math.max(2.5, 4 * s);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r + 2 * s, 0, Math.PI * 2);
      ctx.stroke();

      const domeGrad = ctx.createRadialGradient(sp.x, sp.y - 10 * s, r * 0.12, sp.x, sp.y, r);
      domeGrad.addColorStop(0, cp.owner === 'player' ? 'rgba(56, 189, 248, 0.05)' : 'rgba(251, 191, 36, 0.05)');
      domeGrad.addColorStop(1, cp.owner === 'player' ? 'rgba(56, 189, 248, 0.24)' : 'rgba(251, 191, 36, 0.22)');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();

      const lockPct = Math.max(0, Math.min(1, cp.lockTimer / Math.max(1, cp.lockDuration)));
      ctx.strokeStyle = cp.owner === 'player' ? '#7dd3fc' : '#fde047';
      ctx.lineWidth = Math.max(3, 5 * s);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r - 5 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lockPct);
      ctx.stroke();
    } else {
      ctx.strokeStyle =
        cp.owner === 'player'
          ? 'rgba(74, 222, 128, 0.92)'
          : cp.owner === 'enemy'
            ? 'rgba(250, 204, 21, 0.92)'
            : 'rgba(254, 249, 195, 0.72)';
      ctx.lineWidth = Math.max(2, 2.6 * s);
      ctx.setLineDash([8 * s, 6 * s]);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const pct = Math.abs(cp.progress) / 100;
      if (pct > 0.02) {
        ctx.strokeStyle = cp.progress > 0 ? '#4ade80' : '#f59e0b';
        ctx.lineWidth = Math.max(3, 5.2 * s);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r - 4.5 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
      }
    }

    // 2. Contact shadow + Hand-painted Granary Sprite
    const meta = SPRITE_META.granary!;
    const dh = meta.worldHeight * s;
    const dw = dh * (granaryImg.naturalWidth / granaryImg.naturalHeight);
    const ay = meta.anchorY ?? 0.75;

    ctx.fillStyle = 'rgba(12, 10, 8, 0.34)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 8 * s, dw * 0.44, dh * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.drawImage(granaryImg, sp.x - dw / 2, sp.y + 6 * s - dh * ay, dw, dh);

    // 3. Faction Ownership Pennant flying above the granary ridge
    const flagTopY = sp.y + 6 * s - dh * ay - 8 * s;
    const wave = Math.sin(nowSec * 5.5) * 3 * s;
    const flagCol = cp.owner === 'player' ? '#16a34a' : cp.owner === 'enemy' ? '#ca8a04' : '#94a3b8';
    ctx.fillStyle = flagCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(sp.x, flagTopY - 12 * s);
    ctx.lineTo(sp.x + 22 * s, flagTopY - 6 * s + wave);
    ctx.lineTo(sp.x, flagTopY + 3 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.6, 2.2 * s);
    ctx.beginPath();
    ctx.moveTo(sp.x, flagTopY - 14 * s);
    ctx.lineTo(sp.x, flagTopY + 14 * s);
    ctx.stroke();

    // 4. Status Pill Underneath
    const lockSec = Math.ceil(cp.lockTimer);
    const labelText = isLocked
      ? cp.owner === 'player'
        ? `🛡 蜀糧倉保護 ${lockSec}s`
        : `🛡 黃巾保護 ${lockSec}s`
      : cp.contested
        ? '⚔ 糧倉爭奪中'
        : cp.owner === 'player'
          ? '★ 蜀軍糧倉 (+4.5/s)'
          : cp.owner === 'enemy'
            ? '⚠ 黃巾糧倉'
            : '⚑ 涿郡糧倉 (中立)';

    const pw = Math.max(100, 122 * s);
    const ph = 19 * s;
    const pillY = sp.y + 24 * s;
    ctx.fillStyle = 'rgba(26, 20, 14, 0.9)';
    ctx.beginPath();
    ctx.roundRect(sp.x - pw / 2, pillY, pw, ph, 9.5 * s);
    ctx.fill();
    ctx.strokeStyle = isLocked
      ? '#38bdf8'
      : cp.owner === 'player'
        ? '#4ade80'
        : cp.owner === 'enemy'
          ? '#facc15'
          : '#d6c8b0';
    ctx.lineWidth = Math.max(1.2, 1.6 * s);
    ctx.stroke();

    ctx.fillStyle = isLocked
      ? '#bae6fd'
      : cp.owner === 'player'
        ? '#bbf7d0'
        : cp.owner === 'enemy'
          ? '#fef08a'
          : '#fef9c3';
    ctx.font = `800 ${Math.max(9, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, sp.x, pillY + ph / 2);

    ctx.restore();
  }

  private drawSpriteTower(
    t: TowerEntity,
    h: PaintHelper,
    nowSec: number,
    enemyCampShieldTimer = 0,
    beaconTimer = 75
  ): void {
    if (t.kind === 'barricade') {
      this.drawBarricade(t, h, nowSec);
      return;
    }
    if (t.kind === 'outpost_medic') {
      this.drawMedicTent(t, h, nowSec);
      return;
    }
    if (t.kind === 'outer_gate') {
      this.drawOuterGate(t, h, nowSec);
      return;
    }
    if (t.kind === 'enemy_beacon') {
      this.drawEnemyBeacon(t, h, nowSec, beaconTimer);
      return;
    }
    const spriteKey: SpriteKey =
      t.kind === 'player_camp'
        ? 'shu_camp'
        : t.kind === 'outpost_barracks'
          ? 'outpost_barracks'
          : t.kind === 'enemy_camp'
            ? 'enemy_camp'
            : t.kind === 'catapult'
              ? t.team === 'player'
                ? 'outpost_catapult'
                : 'catapult'
              : t.team === 'player'
                ? 'shu_tower'
                : 'enemy_tower';

    const img = this.atlas.get(spriteKey);
    if (!img) {
      paintIllustratedTower(this.ctx, t, h, nowSec);
      return;
    }

    const ctx = this.ctx;
    const sp = this.worldToScreen(t.pos);
    const s = h.scale;
    const isCamp = t.kind === 'player_camp' || t.kind === 'enemy_camp';

    ctx.save();
    if (!t.alive) {
      // Scorched crater rubble + lingering smoke
      const rad = (isCamp ? 46 : 22) * s;
      ctx.fillStyle = 'rgba(38, 32, 26, 0.76)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4 * s, rad, rad * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#57534e';
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05;
        ctx.fillRect(sp.x + Math.cos(a) * rad * 0.45 - 4 * s, sp.y + Math.sin(a) * rad * 0.28, 8 * s, 5 * s);
      }
      ctx.restore();
      return;
    }

    const shake = t.hitFlash > 0.2 ? (Math.random() - 0.5) * 4 * s : 0;
    const recoil = t.fireAnim > 0 ? Math.sin(t.fireAnim * Math.PI) * 3.5 * s : 0;
    const x = sp.x + shake;
    const y = sp.y + shake;

    const meta = SPRITE_META[spriteKey]!;
    const lvScale = t.level === 2 ? 1.08 : 1;
    const dh = meta.worldHeight * lvScale * s;
    const dw = dh * (img.naturalWidth / img.naturalHeight);
    const ay = meta.anchorY ?? 0.78;

    // Rich dual-layer directional ground shadow (soft ambient penumbra + crisp base contact shadow)
    ctx.fillStyle = 'rgba(12, 9, 6, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x + 4 * s, y + 8 * s, dw * 0.48, dh * (isCamp ? 0.21 : 0.16), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(10, 8, 5, 0.40)';
    ctx.beginPath();
    ctx.ellipse(x, y + 5 * s, dw * 0.37, dh * (isCamp ? 0.15 : 0.11), 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw HD hand-painted sprite (enemy catapult faces left; player outpost_catapult faces right!)
    ctx.save();
    ctx.translate(x, y - recoil);
    if (t.kind === 'catapult' && t.team === 'enemy' && !h.isPortrait) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, -dw / 2, -dh * ay, dw, dh);
    ctx.restore();

    // Animated wind-fluttering war pennant on camps & player outposts!
    if (isCamp || t.padId) {
      const fx = x + (isCamp ? (t.team === 'player' ? -18 : 16) : 12) * s;
      const fy = y - dh * (isCamp ? 0.66 : 0.72);
      const tSeed = t.pos.u * 0.03 + t.pos.v * 0.02;
      const wave1 = Math.sin(nowSec * 5.8 + tSeed) * 3.2 * s;
      const wave2 = Math.cos(nowSec * 5.8 + tSeed + 1.1) * 4.2 * s;
      ctx.save();
      ctx.strokeStyle = '#3b1f0b';
      ctx.lineWidth = Math.max(1.4, 2 * s);
      ctx.beginPath();
      ctx.moveTo(fx, fy + 16 * s);
      ctx.lineTo(fx, fy - 12 * s);
      ctx.stroke();

      ctx.fillStyle = t.team === 'player' ? (t.level === 2 ? '#facc15' : '#22c55e') : '#ef4444';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, 1.4 * s);
      ctx.beginPath();
      ctx.moveTo(fx, fy - 11 * s);
      ctx.quadraticCurveTo(fx + 10 * s, fy - 12 * s + wave1, fx + 19 * s, fy - 7 * s + wave2);
      ctx.quadraticCurveTo(fx + 10 * s, fy - 3 * s + wave1, fx, fy - 2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Dynamic battle smoke wisps & sparks when building HP < 65%!
    const hpRatio = t.hp / Math.max(1, t.maxHp);
    if (hpRatio < 0.65) {
      const puffs = hpRatio < 0.35 ? 4 : 2;
      const tSeed = t.pos.u * 0.017;
      for (let i = 0; i < puffs; i++) {
        const phase = (nowSec * 0.72 + i * 0.31 + tSeed) % 1;
        const sx = x + Math.sin(nowSec * 2.2 + i * 2) * 10 * s + phase * 12 * s;
        const sy = y - dh * 0.42 - phase * 38 * s;
        const sr = (5 + phase * 11) * s;
        ctx.fillStyle = `rgba(38, 33, 30, ${(1 - phase) * 0.42})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        if (hpRatio < 0.4 && i % 2 === 0) {
          ctx.fillStyle = `rgba(251, 146, 60, ${(1 - phase) * 0.85})`;
          ctx.beginPath();
          ctx.arc(sx - 3 * s, sy + 2 * s, 2.2 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Outpost Lv.1/Lv.2 nameplate pill
    if (t.padId) {
      const lvLabel = `${t.label}${t.level === 2 ? ' ★2' : ''}`;
      ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.strokeText(lvLabel, x, y + 19 * s);
      ctx.fillStyle = t.level === 2 ? '#fde047' : '#bae6fd';
      ctx.fillText(lvLabel, x, y + 19 * s);
    }

    // Warm damage flash burst
    if (t.hitFlash > 0.35) {
      ctx.fillStyle = `rgba(254, 226, 226, ${t.hitFlash * 0.42})`;
      ctx.beginPath();
      ctx.arc(x, y - dh * 0.35, dw * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Burning flame aura
    if (t.burnTimer > 0) {
      const fl = 0.45 + Math.sin(nowSec * 16) * 0.18;
      const grad = ctx.createRadialGradient(x, y - dh * 0.3, 4 * s, x, y - dh * 0.3, (isCamp ? 48 : 26) * s);
      grad.addColorStop(0, `rgba(254, 240, 138, ${fl})`);
      grad.addColorStop(0.55, `rgba(249, 115, 22, ${fl * 0.85})`);
      grad.addColorStop(1, 'rgba(185, 28, 28, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y - dh * 0.3, (isCamp ? 48 : 26) * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stunned label
    if (t.stunTimer > 0) {
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.font = `900 ${Math.max(10, Math.round(11.5 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeText('★ 暈眩', x, y - dh * ay - 10 * s);
      ctx.fillText('★ 暈眩', x, y - dh * ay - 10 * s);
    }

    // Enemy Camp 50% Desperation Iron Gate Shield Dome!
    if (t.kind === 'enemy_camp' && enemyCampShieldTimer > 0) {
      const pulse = 0.55 + Math.sin(nowSec * 10) * 0.18;
      const domeR = 54 * s;
      ctx.save();
      ctx.fillStyle = `rgba(220, 38, 38, ${0.22 * pulse})`;
      ctx.strokeStyle = `rgba(252, 165, 165, ${0.92 * pulse})`;
      ctx.lineWidth = Math.max(2, 3 * s);
      ctx.setLineDash([8 * s, 5 * s]);
      ctx.lineDashOffset = -nowSec * 28 * s;
      ctx.beginPath();
      ctx.arc(x, y - dh * 0.28, domeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `900 ${Math.max(10, Math.round(11.5 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      const shTxt = `🛡 鐵門護陣 ${Math.ceil(enemyCampShieldTimer)}s`;
      ctx.strokeText(shTxt, x, y - dh * ay - 12 * s);
      ctx.fillStyle = '#fecaca';
      ctx.fillText(shTxt, x, y - dh * ay - 12 * s);
      ctx.restore();
    }

    // Ornate Camp nameplate + crisp HP bar
    const barW = (isCamp ? 86 : 48) * s;
    const barH = (isCamp ? 8 : 5.5) * s;
    const barY = isCamp ? y + 18 * s : y - dh * ay - 8 * s;

    if (isCamp) {
      ctx.font = `900 ${Math.max(11, Math.round(12.5 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 12, 8, 0.92)';
      ctx.lineWidth = 3.2;
      ctx.strokeText(t.label, x, barY - 6 * s);
      ctx.fillStyle = t.team === 'player' ? '#bbf7d0' : '#fef08a';
      ctx.fillText(t.label, x, barY - 6 * s);
    }

    ctx.fillStyle = 'rgba(20, 15, 10, 0.88)';
    ctx.strokeStyle = 'rgba(218, 174, 88, 0.85)';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.beginPath();
    ctx.roundRect(x - barW / 2 - 1, barY - 1, barW + 2, barH + 2, 4);
    ctx.fill();
    ctx.stroke();

    const ratio = Math.max(0, t.hp / t.maxHp);
    ctx.fillStyle = t.team === 'player' ? '#22c55e' : '#ef4444';
    ctx.fillRect(x - barW / 2, barY, Math.max(0, barW * ratio), barH);

    ctx.restore();
  }

  private drawSpriteUnit(u: UnitEntity, isSelected: boolean, h: PaintHelper, nowSec: number): void {
    if (u.kind === 'ram' || u.kind === 'siege_tower') {
      this.drawSiegeUnit(u, isSelected, h, nowSec);
      return;
    }
    const key = resolveUnitSpriteKey(u.kind);
    const img = this.atlas.get(key);
    const meta = SPRITE_META[key];
    if (!img || !meta) {
      paintIllustratedUnit(this.ctx, u, isSelected, h, nowSec);
      return;
    }

    const ctx = this.ctx;
    const def = UNITS[u.kind];
    const sp = this.worldToScreen(u.pos);
    const s = h.scale;
    const r = def.radius * s;
    const screenAng = toScreenAngle(u.facingAngle, h.isPortrait);
    const wantsFaceLeft = Math.cos(screenAng) < -0.1;
    const naturalLeft = Boolean(meta.naturalFacingLeft);
    const flipX = wantsFaceLeft !== naturalLeft ? -1 : 1;

    // 0. Draw glowing Hero Dash Afterimages!
    if (u.dashTrail && u.dashTrail.length > 0) {
      const dhG = meta.worldHeight * s;
      const dwG = dhG * (img.naturalWidth / img.naturalHeight);
      const ayG = meta.anchorY ?? 0.86;
      for (const ghost of u.dashTrail) {
        const gp = this.worldToScreen(ghost);
        ctx.save();
        ctx.globalAlpha = Math.max(0, ghost.alpha * 0.55);
        ctx.translate(gp.x, gp.y);
        ctx.scale(flipX, 1);
        ctx.drawImage(img, -dwG / 2, -dhG * ayG, dwG, dhG);
        ctx.restore();
      }
    }

    // Lively Kingdom Rush walk bounce, march rock & attack lunge!
    const isCav = u.kind === 'cavalry' || u.kind === 'yellow_cavalry';
    const cycleFreq = isCav ? 13 : 9.2;
    const walkSin = u.stunTimer > 0 ? 0 : Math.sin(nowSec * cycleFreq + u.id * 1.9);
    const walkBob = Math.abs(walkSin) * (isCav ? 3.2 : 2.2) * s;
    const walkRock = walkSin * (isCav ? 0.045 : 0.038);
    const attackPunch = u.attackAnim > 0 ? Math.sin(u.attackAnim * Math.PI) : 0;

    const lungeX = Math.cos(screenAng) * attackPunch * (u.isHero ? 7 : 4.5) * s;
    const lungeY = Math.sin(screenAng) * attackPunch * (u.isHero ? 7 : 4.5) * s;
    const x = sp.x + lungeX;
    const y = sp.y + lungeY;

    ctx.save();

    // 1. Tactical Selection Ring / Hero Aura / Haste / Charge Halo on ground
    if (isSelected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.lineWidth = Math.max(2, 2.8 * s);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 3 * s, r + 9 * s + Math.sin(nowSec * 9) * 1.5 * s, (r + 7 * s) * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (u.isHero) {
      const glow = 0.72 + Math.sin(nowSec * 5 + u.id) * 0.2;
      ctx.fillStyle = u.isEnemy ? `rgba(220, 38, 38, ${glow * 0.28})` : `rgba(250, 204, 21, ${glow * 0.28})`;
      ctx.strokeStyle = u.isEnemy ? '#f87171' : '#fde047';
      ctx.lineWidth = Math.max(2, 2.6 * s);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 3 * s, r * 1.32, r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (u.hasteTimer > 0) {
      ctx.strokeStyle = u.isEnemy ? 'rgba(250, 204, 21, 0.9)' : 'rgba(74, 222, 128, 0.95)';
      ctx.lineWidth = Math.max(1.6, 2.2 * s);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 3 * s, r * 1.2, r * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (u.chargeReady && isCav) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.88)';
      ctx.lineWidth = Math.max(1.5, 2.1 * s);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 3 * s, r * 1.35, r * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rich dual-layer directional contact shadow + subtle marching dust puffs
    const dh = meta.worldHeight * s;
    const dw = dh * (img.naturalWidth / img.naturalHeight);
    const ay = meta.anchorY ?? 0.86;

    const isMoving = u.stunTimer <= 0 && u.attackAnim <= 0.05;
    if (isMoving && (isCav || u.isHero || u.hasteTimer > 0)) {
      const dustPhase = (nowSec * (isCav ? 3.8 : 2.6) + u.id * 0.43) % 1;
      const dxDir = -Math.cos(screenAng);
      const dyDir = -Math.sin(screenAng);
      const dustX = sp.x + dxDir * (10 + dustPhase * 16) * s;
      const dustY = sp.y + dyDir * (6 + dustPhase * 10) * s + 2 * s - dustPhase * 5 * s;
      ctx.fillStyle = `rgba(214, 193, 152, ${(1 - dustPhase) * (isCav ? 0.42 : 0.28)})`;
      ctx.beginPath();
      ctx.arc(dustX, dustY, (2.6 + dustPhase * 4.5) * s, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(12, 9, 6, 0.20)';
    ctx.beginPath();
    ctx.ellipse(sp.x + 2 * s, sp.y + 4 * s, Math.min(dw * 0.4, r * 1.45), Math.max(4.2 * s, r * 0.54), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(10, 8, 5, 0.42)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 3 * s, Math.min(dw * 0.3, r * 1.1), Math.max(3 * s, r * 0.38), 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Draw Kingdom Rush Hand-Painted Character Sprite!
    ctx.save();
    if (u.stealthed) {
      ctx.globalAlpha = u.isEnemy ? 0.35 : 0.56;
    }
    ctx.translate(x, y - walkBob);
    const attackTilt = (wantsFaceLeft ? -1 : 1) * attackPunch * 0.14;
    ctx.rotate(walkRock + attackTilt);
    const squashX = 1 + attackPunch * 0.08;
    const squashY = 1 - attackPunch * 0.05;
    ctx.scale(flipX * squashX, squashY);
    ctx.drawImage(img, -dw / 2, -dh * ay, dw, dh);
    ctx.restore();

    // v4.0 Micro-terrain & Enemy Medic visual cues!
    if (u.inShallow) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = Math.max(1.4, 1.8 * s);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4 * s, r * 1.3, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const headTopY = y - walkBob - dh * ay;
    if (u.kind === 'enemy_medic') {
      ctx.fillStyle = '#065f46';
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = Math.max(1.2, 1.6 * s);
      ctx.beginPath();
      ctx.arc(x, headTopY - 12 * s, 7.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(x - 1.5 * s, headTopY - 16 * s, 3 * s, 8 * s);
      ctx.fillRect(x - 4 * s, headTopY - 13.5 * s, 8 * s, 3 * s);
    } else if (u.stealthed && !u.isEnemy) {
      ctx.font = `800 ${Math.max(8, Math.round(9 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#86efac';
      ctx.fillText('🌲伏', x, headTopY - 10 * s);
    } else if (u.onHighland && !u.isEnemy) {
      ctx.font = `800 ${Math.max(8, Math.round(9 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText('⛰射+', x, headTopY - 10 * s);
    }

    // Crisp hit spark flash
    if (u.hitFlash > 0.35) {
      ctx.fillStyle = `rgba(255, 250, 235, ${u.hitFlash * 0.65})`;
      ctx.beginPath();
      ctx.arc(x, y - dh * 0.42, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Stun stars above head
    if (u.stunTimer > 0) {
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.font = `900 ${Math.max(9.5, Math.round(11 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeText('★ 暈', x, headTopY - 12 * s);
      ctx.fillText('★ 暈', x, headTopY - 12 * s);
    }

    // 4. Clean HP bar (+ Shield & Rage bars for Heroes!)
    if (u.isHero || u.hp < u.maxHp) {
      const bw = Math.max(22, (u.isHero ? 50 : 26) * s);
      const bh = Math.max(3.2, (u.isHero ? 5.5 : 3.6) * s);
      const by = headTopY - 6 * s;
      ctx.fillStyle = 'rgba(15, 12, 8, 0.85)';
      ctx.fillRect(x - bw / 2 - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = u.isEnemy ? (u.isHero ? '#ef4444' : '#facc15') : u.isHero ? '#4ade80' : '#22c55e';
      ctx.fillRect(x - bw / 2, by, Math.max(0, bw * (u.hp / u.maxHp)), bh);

      if (u.shieldHp > 0) {
        const shW = Math.min(bw, bw * (u.shieldHp / u.maxHp));
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x - bw / 2, by - 2.5 * s, shW, 2.5 * s);
      }

      if (!u.isEnemy && u.isHero && u.heroRage !== undefined) {
        const ry = by + bh + 1.5;
        ctx.fillStyle = 'rgba(15, 12, 8, 0.82)';
        ctx.fillRect(x - bw / 2, ry, bw, 2.8 * s);
        ctx.fillStyle = u.heroRage >= 100 ? '#fde047' : '#f59e0b';
        ctx.fillRect(x - bw / 2, ry, bw * Math.min(1, u.heroRage / 100), 2.8 * s);
      }
    }

    if (u.isEnemy && u.tauntTimer > 0) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = `900 ${Math.max(9, Math.round(10 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('💢嘲諷', x, headTopY - 14 * s);
    }

    // 4b. Counter-unit emblem badge for enemy_spear & enemy_shield
    if (u.kind === 'enemy_spear' || u.kind === 'enemy_shield') {
      const badgeTxt = u.kind === 'enemy_spear' ? '槍' : '盾';
      const badgeBg = u.kind === 'enemy_spear' ? '#991b1b' : '#7c2d12';
      const badgeBorder = u.kind === 'enemy_spear' ? '#fca5a5' : '#fde047';
      const bx = x + 10 * s;
      const by = headTopY + 4 * s;
      const br = Math.max(6.5, 7.5 * s);
      ctx.fillStyle = badgeBg;
      ctx.strokeStyle = badgeBorder;
      ctx.lineWidth = Math.max(1.2, 1.5 * s);
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fffbeb';
      ctx.font = `900 ${Math.max(8, Math.round(9 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeTxt, bx, by + 0.5);
    }

    // 5. Hero Royal Nameplate
    if (u.isHero) {
      ctx.font = `900 ${Math.max(10.5, Math.round(12 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ny = headTopY - 15 * s;
      ctx.strokeStyle = 'rgba(15, 12, 8, 0.94)';
      ctx.lineWidth = 3.2;
      ctx.strokeText(def.name, x, ny);
      ctx.fillStyle = u.isEnemy ? '#fca5a5' : '#fef08a';
      ctx.fillText(def.name, x, ny);
    }

    ctx.restore();
  }

  private drawDeploymentZone(engine: GameEngine, nowSec: number): void {
    const ctx = this.ctx;
    const { scale, isPortrait, ox, oy } = this.transform;
    const maxU = engine.getDeployMaxU();
    const isDeploying = Boolean(engine.armedDeployKind && engine.status === 'playing');
    const isExpanded = engine.capturePoint.owner === 'player';

    ctx.save();
    if (isPortrait) {
      const yBottom = oy + (WORLD_LENGTH - 125) * scale;
      const yTop = oy + (WORLD_LENGTH - maxU) * scale;
      if (isDeploying) {
        ctx.fillStyle = isExpanded ? 'rgba(56, 189, 248, 0.16)' : 'rgba(34, 197, 94, 0.18)';
        ctx.fillRect(ox, yTop, WORLD_WIDTH * scale, yBottom - yTop);
      }
      ctx.strokeStyle = isDeploying
        ? '#4ade80'
        : isExpanded
          ? 'rgba(125, 211, 252, 0.65)'
          : 'rgba(254, 249, 195, 0.42)';
      ctx.lineWidth = Math.max(1.8, (isDeploying ? 3 : 2) * scale);
      ctx.setLineDash([10 * scale, 8 * scale]);
      ctx.lineDashOffset = isDeploying ? -nowSec * 36 * scale : 0;
      ctx.beginPath();
      ctx.moveTo(ox, yTop);
      ctx.lineTo(ox + WORLD_WIDTH * scale, yTop);
      ctx.stroke();
    } else {
      const xLeft = ox + 125 * scale;
      const xRight = ox + maxU * scale;
      if (isDeploying) {
        ctx.fillStyle = isExpanded ? 'rgba(56, 189, 248, 0.16)' : 'rgba(34, 197, 94, 0.18)';
        ctx.fillRect(xLeft, oy, xRight - xLeft, WORLD_WIDTH * scale);
      }
      ctx.strokeStyle = isDeploying
        ? '#4ade80'
        : isExpanded
          ? 'rgba(125, 211, 252, 0.65)'
          : 'rgba(254, 249, 195, 0.42)';
      ctx.lineWidth = Math.max(1.8, (isDeploying ? 3 : 2) * scale);
      ctx.setLineDash([10 * scale, 8 * scale]);
      ctx.lineDashOffset = isDeploying ? -nowSec * 36 * scale : 0;
      ctx.beginPath();
      ctx.moveTo(xRight, oy);
      ctx.lineTo(xRight, oy + WORLD_WIDTH * scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawActiveOrders(engine: GameEngine): void {
    const ctx = this.ctx;
    const { scale } = this.transform;

    for (const u of engine.units) {
      if (u.isEnemy || u.hp <= 0) continue;
      if (u.squadId !== engine.selectedSquadId && !u.isHero) continue;

      let dest: Vec2 | null = u.orderPos;
      let isAttack = false;
      if (!dest && u.orderTargetUnitId !== null) {
        const t = engine.units.find((x) => x.id === u.orderTargetUnitId && x.hp > 0);
        if (t) {
          dest = t.pos;
          isAttack = true;
        }
      }
      if (!dest && u.orderTargetTowerId !== null) {
        const tw = engine.towers.find((x) => x.id === u.orderTargetTowerId && x.alive);
        if (tw) {
          dest = tw.pos;
          isAttack = true;
        }
      }

      if (!dest) continue;
      const fromS = this.worldToScreen(u.pos);
      const toS = this.worldToScreen(dest);

      ctx.save();
      ctx.strokeStyle = isAttack ? 'rgba(248, 113, 113, 0.85)' : 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = Math.max(1.8, 2.4 * scale);
      ctx.setLineDash([6 * scale, 6 * scale]);
      ctx.beginPath();
      ctx.moveTo(fromS.x, fromS.y);
      ctx.lineTo(toS.x, toS.y);
      ctx.stroke();

      ctx.fillStyle = isAttack ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(toS.x, toS.y, 4.8 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawDragArrow(preview: DragCommandPreview): void {
    const ctx = this.ctx;
    const { scale } = this.transform;
    const a = this.worldToScreen(preview.from);
    const b = this.worldToScreen(preview.to);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);

    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(2.6, 3.8 * scale);
    ctx.setLineDash([8 * scale, 5 * scale]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const head = 12 * scale;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - head * Math.cos(ang - 0.5), b.y - head * Math.sin(ang - 0.5));
    ctx.lineTo(b.x - head * Math.cos(ang + 0.5), b.y - head * Math.sin(ang + 0.5));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawDeployGhostOverlay(engine: GameEngine, nowSec: number): void {
    if (!engine.armedDeployKind) return;
    const kind = engine.armedDeployKind;
    const def = UNITS[kind];
    const ctx = this.ctx;
    const { scale, ox, oy, isPortrait } = this.transform;
    const mapW = (isPortrait ? WORLD_WIDTH : WORLD_LENGTH) * scale;

    ctx.save();
    ctx.fillStyle = 'rgba(28, 21, 14, 0.92)';
    const hintW = Math.min(mapW - 20, 330);
    const hintX = ox + (mapW - hintW) / 2;
    const hintY = oy + 56;
    ctx.beginPath();
    ctx.roundRect(hintX, hintY, hintW, 30, 15);
    ctx.fill();
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = '#dcfce7';
    ctx.font = '800 12.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = def.squadSize > 1 ? `${def.name} ×${def.squadSize}` : `武將・${def.name}`;
    ctx.fillText(`點擊綠色陣地自由部署【${label}】`, ox + mapW / 2, hintY + 15);

    if (this.pointerWorldPos) {
      const clamped: Vec2 = {
        u: Math.max(135, Math.min(engine.getDeployMaxU(), this.pointerWorldPos.u)),
        v: Math.max(48, Math.min(WORLD_WIDTH - 48, this.pointerWorldPos.v)),
      };
      const offsets = def.formationOffsets.length > 0 ? def.formationOffsets : [{ u: 0, v: 0 }];
      const pulse = 0.65 + Math.sin(nowSec * 8) * 0.18;
      ctx.globalAlpha = pulse;

      const spImg = this.atlas.get(kind as SpriteKey);
      const meta = SPRITE_META[kind as SpriteKey];

      for (let i = 0; i < def.squadSize; i++) {
        const off = offsets[i % offsets.length];
        const sp = this.worldToScreen({ u: clamped.u + off.u, v: clamped.v + off.v });
        if (spImg && meta) {
          const dh = meta.worldHeight * scale;
          const dw = dh * (spImg.naturalWidth / spImg.naturalHeight);
          const ay = meta.anchorY ?? 0.86;
          ctx.save();
          ctx.translate(sp.x, sp.y);
          if (meta.naturalFacingLeft) ctx.scale(-1, 1);
          ctx.drawImage(spImg, -dw / 2, -dh * ay, dw, dh);
          ctx.restore();
        } else {
          ctx.fillStyle = def.color;
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, def.radius * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  private drawProjectile(
    p: {
      pos: Vec2;
      from: Vec2;
      targetPos: Vec2;
      progress: number;
      arcHeight: number;
      kind: 'arrow' | 'boulder' | 'player_arrow';
      isFireArrow?: boolean;
    },
    nowSec: number
  ): void {
    const ctx = this.ctx;
    const { scale } = this.transform;
    const sp = this.worldToScreen(p.pos);
    const arcLift = Math.sin(p.progress * Math.PI) * p.arcHeight * scale;
    const drawY = sp.y - arcLift;

    ctx.save();
    if (p.kind === 'boulder') {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 9 * scale, 5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      const sFrom = this.worldToScreen(p.from);
      const sTo = this.worldToScreen(p.targetPos);
      const dirA = Math.atan2(sTo.y - sFrom.y, sTo.x - sFrom.x);
      for (let i = 1; i <= 3; i++) {
        const tx = sp.x - Math.cos(dirA) * i * 9 * scale;
        const ty = drawY - Math.sin(dirA) * i * 6 * scale - i * 2 * scale;
        ctx.fillStyle = i === 1 ? 'rgba(249, 115, 22, 0.55)' : `rgba(68, 64, 60, ${0.42 - i * 0.08})`;
        ctx.beginPath();
        ctx.arc(tx, ty, (8 - i * 1.4) * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      const flameR = (12.5 + Math.sin(nowSec * 25) * 2) * scale;
      ctx.fillStyle = 'rgba(249, 115, 22, 0.62)';
      ctx.beginPath();
      ctx.arc(sp.x, drawY, flameR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#44403c';
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = Math.max(1.8, 2.4 * scale);
      ctx.beginPath();
      ctx.arc(sp.x, drawY, 8 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(sp.x - 2 * scale, drawY - 2 * scale, 2.8 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const sFrom = this.worldToScreen(p.from);
      const sTo = this.worldToScreen(p.targetPos);
      const angle = Math.atan2(sTo.y - sFrom.y, sTo.x - sFrom.x);
      ctx.translate(sp.x, drawY);
      ctx.rotate(angle);

      if (p.isFireArrow) {
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.85)';
        ctx.lineWidth = Math.max(2.6, 3.6 * scale);
        ctx.beginPath();
        ctx.moveTo(-18 * scale, 0);
        ctx.lineTo(4 * scale, 0);
        ctx.stroke();
      } else {
        ctx.strokeStyle = p.kind === 'player_arrow' ? 'rgba(255, 255, 255, 0.55)' : 'rgba(254, 240, 138, 0.55)';
        ctx.lineWidth = Math.max(1.5, 2 * scale);
        ctx.beginPath();
        ctx.moveTo(-16 * scale, 0);
        ctx.lineTo(-5 * scale, 0);
        ctx.stroke();
      }

      ctx.strokeStyle = p.isFireArrow ? '#fef08a' : '#451a03';
      ctx.lineWidth = Math.max(1.8, 2.3 * scale);
      ctx.beginPath();
      ctx.moveTo(-7 * scale, 0);
      ctx.lineTo(6 * scale, 0);
      ctx.stroke();

      ctx.fillStyle = p.isFireArrow ? '#fb923c' : '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(9 * scale, 0);
      ctx.lineTo(4.5 * scale, -2.6 * scale);
      ctx.lineTo(4.5 * scale, 2.6 * scale);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawZones(engine: GameEngine, nowSec: number): void {
    const ctx = this.ctx;
    const { scale } = this.transform;
    for (const z of engine.zones) {
      const sp = this.worldToScreen(z.pos);
      const alpha = Math.min(1, z.remaining / 0.8);
      const r = z.radius * scale;
      ctx.save();
      if (z.tacticId === 'rally') {
        const grad = ctx.createRadialGradient(sp.x, sp.y, r * 0.1, sp.x, sp.y, r);
        grad.addColorStop(0, `rgba(134, 239, 172, ${0.34 * alpha})`);
        grad.addColorStop(1, `rgba(22, 163, 74, ${0.08 * alpha})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(134, 239, 172, ${0.92 * alpha})`;
        ctx.lineWidth = Math.max(2, 2.8 * scale);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(187, 247, 208, ${0.9 * alpha})`;
        for (let i = 0; i < 6; i++) {
          const ang = nowSec * 1.4 + i * 1.05;
          const distR = r * (0.3 + ((i * 0.17) % 0.55));
          const mx = sp.x + Math.cos(ang) * distR;
          const my = sp.y + Math.sin(ang) * distR - ((nowSec * 18 + i * 7) % 14) * scale;
          ctx.fillRect(mx - 1.2 * scale, my - 3.5 * scale, 2.4 * scale, 7 * scale);
          ctx.fillRect(mx - 3.5 * scale, my - 1.2 * scale, 7 * scale, 2.4 * scale);
        }
      } else if (z.tacticId === 'thunder') {
        // Zhuge Liang Rotating Eight Trigrams (八卦陣)
        ctx.translate(sp.x, sp.y);
        ctx.rotate(nowSec * 0.8);
        ctx.fillStyle = `rgba(14, 116, 144, ${0.22 * alpha})`;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(125, 211, 252, ${0.92 * alpha})`;
        ctx.lineWidth = Math.max(2, 2.6 * scale);
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const a = (i * Math.PI) / 4;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      } else if (z.tacticId === 'frost') {
        // Guo Jia Crystalline Frost Blizzard
        const grad = ctx.createRadialGradient(sp.x, sp.y, r * 0.1, sp.x, sp.y, r);
        grad.addColorStop(0, `rgba(224, 242, 254, ${0.42 * alpha})`);
        grad.addColorStop(0.6, `rgba(56, 189, 248, ${0.25 * alpha})`);
        grad.addColorStop(1, `rgba(14, 116, 144, ${0.08 * alpha})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(186, 230, 253, ${0.95 * alpha})`;
        ctx.lineWidth = Math.max(2, 2.8 * scale);
        ctx.setLineDash([7 * scale, 5 * scale]);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = `rgba(240, 249, 255, ${0.9 * alpha})`;
        for (let i = 0; i < 10; i++) {
          const ang = i * 0.65 - nowSec * 1.1;
          const dr = r * (0.2 + ((i * 0.19) % 0.68));
          ctx.beginPath();
          ctx.arc(sp.x + Math.cos(ang) * dr, sp.y + Math.sin(ang) * dr, 2.4 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const isEnemyFire = z.team === 'enemy';
        const flicker = 0.36 + Math.sin(nowSec * 14 + z.id) * 0.08;
        const grad = ctx.createRadialGradient(sp.x, sp.y, r * 0.1, sp.x, sp.y, r);
        if (isEnemyFire) {
          grad.addColorStop(0, `rgba(252, 165, 165, ${0.46 * alpha})`);
          grad.addColorStop(0.55, `rgba(220, 38, 38, ${(flicker + 0.06) * alpha})`);
          grad.addColorStop(1, `rgba(88, 28, 135, ${0.2 * alpha})`);
        } else {
          grad.addColorStop(0, `rgba(254, 215, 170, ${0.48 * alpha})`);
          grad.addColorStop(0.55, `rgba(249, 115, 22, ${flicker * alpha})`);
          grad.addColorStop(1, `rgba(185, 28, 28, ${0.14 * alpha})`);
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isEnemyFire ? `rgba(248, 113, 113, ${0.95 * alpha})` : `rgba(253, 186, 116, ${0.95 * alpha})`;
        ctx.lineWidth = Math.max(2, 3 * scale);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 9; i++) {
          const ang = i * 0.72 + nowSec * 0.9;
          const distR = r * (0.2 + ((i * 0.23) % 0.65));
          const fx = sp.x + Math.cos(ang) * distR;
          const fy = sp.y + Math.sin(ang) * distR - ((nowSec * 28 + i * 11) % 18) * scale;
          ctx.fillStyle = isEnemyFire
            ? i % 2 === 0
              ? `rgba(254, 202, 202, ${0.92 * alpha})`
              : `rgba(220, 38, 38, ${0.9 * alpha})`
            : i % 2 === 0
              ? `rgba(254, 240, 138, ${0.92 * alpha})`
              : `rgba(249, 115, 22, ${0.88 * alpha})`;
          ctx.beginPath();
          ctx.arc(fx, fy, (2.8 + (i % 2)) * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawEnemyTelegraphs(engine: GameEngine, nowSec: number): void {
    if (!engine.enemyTelegraphs.length) return;
    const ctx = this.ctx;
    const { scale } = this.transform;

    for (const tg of engine.enemyTelegraphs) {
      const sp = this.worldToScreen(tg.pos);
      const r = tg.radius * scale;
      const progress = Math.max(0, Math.min(1, 1 - tg.remaining / tg.duration));
      const pulse = 0.65 + Math.sin(nowSec * 18) * 0.25;
      const isBuff = tg.kind === 'enemy_war_drum';

      ctx.save();
      // Outer warning circle
      ctx.fillStyle = isBuff ? 'rgba(217, 119, 6, 0.14)' : 'rgba(220, 38, 38, 0.16)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Expanding inner detonation fill (reaches edge right when impact hits!)
      ctx.fillStyle = isBuff ? 'rgba(251, 191, 36, 0.28)' : 'rgba(239, 68, 68, 0.34)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(4, r * progress), 0, Math.PI * 2);
      ctx.fill();

      // Rotating dashed danger perimeter
      ctx.strokeStyle = isBuff ? `rgba(253, 224, 71, ${pulse})` : `rgba(254, 202, 202, ${pulse})`;
      ctx.lineWidth = Math.max(2.4, 3.4 * scale);
      ctx.setLineDash([10 * scale, 6 * scale]);
      ctx.lineDashOffset = -nowSec * 36 * scale;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Solid inner crimson ring
      ctx.strokeStyle = isBuff ? '#f59e0b' : '#ef4444';
      ctx.lineWidth = Math.max(1.5, 2.2 * scale);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(4, r * progress), 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawEnemyTelegraphLabels(engine: GameEngine): void {
    if (!engine.enemyTelegraphs.length) return;
    const ctx = this.ctx;
    const { scale } = this.transform;

    for (const tg of engine.enemyTelegraphs) {
      const sp = this.worldToScreen(tg.pos);
      const isBuff = tg.kind === 'enemy_war_drum';
      const icon = tg.kind === 'enemy_fire' ? '🔥' : tg.kind === 'enemy_volley' ? '🏹' : '🥁';
      const label = `${icon} ${tg.name} ${tg.remaining.toFixed(1)}s`;
      const subLabel = isBuff ? '敵軍即將回血加速！' : '⚡ 快拉開部隊！';

      ctx.save();
      const pillW = Math.max(126, 152 * scale);
      const pillH = Math.max(30, 34 * scale);
      const py = sp.y - tg.radius * scale * 0.52 - pillH * 0.5;
      ctx.fillStyle = isBuff ? 'rgba(66, 32, 6, 0.9)' : 'rgba(69, 10, 10, 0.9)';
      ctx.strokeStyle = isBuff ? '#fde047' : '#fca5a5';
      ctx.lineWidth = Math.max(1.4, 1.8 * scale);
      ctx.beginPath();
      ctx.roundRect(sp.x - pillW / 2, py, pillW, pillH, 10 * scale);
      ctx.fill();
      ctx.stroke();

      ctx.font = `900 ${Math.max(10.5, Math.round(11.5 * scale))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isBuff ? '#fef08a' : '#fecaca';
      ctx.fillText(label, sp.x, py + pillH * 0.34);

      ctx.font = `800 ${Math.max(9, Math.round(9.8 * scale))}px system-ui, sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(subLabel, sp.x, py + pillH * 0.72);
      ctx.restore();
    }
  }

  private drawEffects(engine: GameEngine): void {
    const ctx = this.ctx;
    const { scale } = this.transform;
    for (const fx of engine.effects) {
      const t = Math.min(1, fx.age / fx.duration);
      const sp = this.worldToScreen(fx.pos);
      ctx.save();
      if (fx.kind === 'slash') {
        const rad = fx.radius * scale * (0.38 + t * 0.62);
        ctx.strokeStyle = '#bbf7d0';
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = Math.max(5, 16 * scale * (1 - t * 0.45));
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rad, -Math.PI * 0.75, Math.PI * 0.75);
        ctx.stroke();

        ctx.strokeStyle = fx.color;
        ctx.lineWidth = Math.max(3, 9 * scale * (1 - t * 0.3));
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rad * 0.86, -Math.PI * 0.85, Math.PI * 0.85);
        ctx.stroke();
      } else if (fx.kind === 'lightning') {
        // Jagged Cyan-White Sky Thunderbolt!
        ctx.globalAlpha = 1 - t;
        for (let b = -1; b <= 1; b++) {
          const bx = sp.x + b * 24 * scale;
          ctx.strokeStyle = b === 0 ? '#ffffff' : '#38bdf8';
          ctx.lineWidth = Math.max(2.5, (b === 0 ? 5.5 : 3) * scale * (1 - t * 0.5));
          ctx.beginPath();
          ctx.moveTo(bx + 12 * scale, sp.y - 170 * scale);
          ctx.lineTo(bx - 14 * scale, sp.y - 105 * scale);
          ctx.lineTo(bx + 16 * scale, sp.y - 52 * scale);
          ctx.lineTo(bx, sp.y);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(186, 230, 253, 0.5)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, fx.radius * scale * 0.35 * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'frost' || fx.kind === 'chain_link') {
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = Math.max(3, 7 * scale * (1 - t));
        ctx.setLineDash(fx.kind === 'chain_link' ? [8 * scale, 5 * scale] : []);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, fx.radius * scale * (0.3 + t * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'melee_spark') {
        const rad = fx.radius * scale * (0.4 + t * 0.65);
        const ang = toScreenAngle(fx.angle ?? 0, this.transform.isPortrait);
        ctx.translate(sp.x, sp.y);
        ctx.rotate(ang);
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = Math.max(2, 4.5 * scale * (1 - t * 0.5));
        ctx.beginPath();
        ctx.arc(0, 0, rad, -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.2, 2 * scale);
        ctx.beginPath();
        ctx.moveTo(-rad * 0.45, -rad * 0.45);
        ctx.lineTo(rad * 0.45, rad * 0.45);
        ctx.moveTo(-rad * 0.45, rad * 0.45);
        ctx.lineTo(rad * 0.45, -rad * 0.45);
        ctx.stroke();
      } else if (fx.kind === 'dash_slash') {
        ctx.translate(sp.x, sp.y);
        ctx.rotate(toScreenAngle(fx.angle ?? 0, this.transform.isPortrait));
        const len = fx.radius * scale;
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = Math.max(4, 14 * scale * (1 - t));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(len, 0);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, 5 * scale * (1 - t));
        ctx.beginPath();
        ctx.moveTo(-len * 0.85, 0);
        ctx.lineTo(len * 0.95, 0);
        ctx.stroke();
      } else if (fx.kind === 'taunt_ring' || fx.kind === 'build_burst' || fx.kind === 'ram_impact') {
        const rad = fx.radius * scale * (0.2 + t * 0.85);
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = Math.max(3, 7 * scale * (1 - t));
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        if (fx.kind === 'ram_impact' || fx.kind === 'build_burst') {
          for (let i = 0; i < 6; i++) {
            const a = i * 1.05 + t * 1.4;
            ctx.fillStyle = fx.kind === 'build_burst' ? '#fef08a' : '#fb923c';
            ctx.beginPath();
            ctx.arc(sp.x + Math.cos(a) * rad * 0.85, sp.y + Math.sin(a) * rad * 0.85, 3.2 * scale * (1 - t), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (fx.kind === 'roar' || fx.kind === 'enemy_skill') {
        const rad = fx.radius * scale * (0.22 + t * 0.78);
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = Math.max(3, 8 * scale * (1 - t));
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rad, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#fef9c3';
        ctx.globalAlpha = (1 - t) * 0.72;
        ctx.lineWidth = Math.max(2, 4 * scale * (1 - t));
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rad * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'ring' || fx.kind === 'heal') {
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = Math.max(2.5, 6 * scale * (1 - t));
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, fx.radius * scale * (0.25 + t * 0.75), 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'explosion') {
        const rad = fx.radius * scale * (0.28 + t * 0.72);
        const grad = ctx.createRadialGradient(sp.x, sp.y, rad * 0.1, sp.x, sp.y, rad);
        grad.addColorStop(0, `rgba(254, 249, 195, ${(1 - t) * 0.85})`);
        grad.addColorStop(0.5, `rgba(249, 115, 22, ${(1 - t) * 0.65})`);
        grad.addColorStop(1, 'rgba(185, 28, 28, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rad, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = fx.color;
        ctx.globalAlpha = (1 - t) * 0.45;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, fx.radius * scale * (0.5 + t * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(engine: GameEngine): void {
    const ctx = this.ctx;
    const { scale } = this.transform;
    for (const ft of engine.floatingTexts) {
      const t = ft.age / ft.duration;
      const sp = this.worldToScreen(ft.pos);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.pow(t, 1.6));
      ctx.font = `900 ${Math.max(12, Math.round(14.5 * ft.scale * scale))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(12, 10, 9, 0.92)';
      ctx.lineWidth = 3.4;
      ctx.strokeText(ft.text, sp.x, sp.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sp.x, sp.y);
      ctx.restore();
    }
  }

  private drawTacticAimOverlay(engine: GameEngine, nowSec: number): void {
    if (!engine.armedTactic) return;
    const def = TACTICS[engine.armedTactic];
    const ctx = this.ctx;
    const { scale, ox, oy, isPortrait } = this.transform;
    const mapW = (isPortrait ? WORLD_WIDTH : WORLD_LENGTH) * scale;
    const mapH = (isPortrait ? WORLD_LENGTH : WORLD_WIDTH) * scale;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(ox, oy, mapW, mapH);

    ctx.fillStyle = 'rgba(28, 21, 14, 0.92)';
    const hintW = Math.min(mapW - 24, 270);
    const hintX = ox + (mapW - hintW) / 2;
    const hintY = oy + 56;
    ctx.beginPath();
    ctx.roundRect(hintX, hintY, hintW, 30, 15);
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = '#fef9c3';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`點擊戰場施放【${def.name}】`, ox + mapW / 2, hintY + 15);

    if (this.pointerWorldPos) {
      const sp = this.worldToScreen(this.pointerWorldPos);
      const r = def.radius * scale;
      ctx.fillStyle = engine.armedTactic === 'fire' ? 'rgba(249,115,22,0.22)' : 'rgba(34,197,94,0.22)';
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -nowSec * 30;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDriftingCloudShadows(biome: string, nowSec: number): void {
    const ctx = this.ctx;
    const { ox, oy, scale, isPortrait } = this.transform;
    const mapW = (isPortrait ? WORLD_WIDTH : WORLD_LENGTH) * scale;
    const mapH = (isPortrait ? WORLD_LENGTH : WORLD_WIDTH) * scale;
    const shadowAlpha = biome === 'map_chibi' ? 0.08 : 0.065;

    ctx.save();
    for (let i = 0; i < 3; i++) {
      const spanW = mapW + 340 * scale;
      const cx = ox - 170 * scale + ((nowSec * (12 + i * 4) + i * 390 * scale) % spanW);
      const cy = oy + mapH * (0.22 + i * 0.28) + Math.sin(nowSec * 0.25 + i * 2) * 26 * scale;
      const rx = (125 + i * 28) * scale;
      const ry = (58 + i * 12) * scale;
      const grad = ctx.createRadialGradient(cx, cy, rx * 0.12, cx, cy, rx);
      grad.addColorStop(0, `rgba(18, 22, 16, ${shadowAlpha})`);
      grad.addColorStop(0.6, `rgba(18, 22, 16, ${shadowAlpha * 0.45})`);
      grad.addColorStop(1, 'rgba(18, 22, 16, 0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawAtmosphericLighting(engine: GameEngine, nowSec: number): void {
    const ctx = this.ctx;
    const { ox, oy, scale, isPortrait } = this.transform;
    const mapW = (isPortrait ? WORLD_WIDTH : WORLD_LENGTH) * scale;
    const mapH = (isPortrait ? WORLD_LENGTH : WORLD_WIDTH) * scale;
    const biome = engine.stage.biome;

    ctx.save();

    // 1. Diagonal Volumetric Sunbeams / God-Rays (additive screen glow!)
    ctx.globalCompositeOperation = 'screen';
    const rayColor =
      biome === 'map_chibi'
        ? [255, 178, 92]
        : biome === 'map_guandu'
          ? [255, 214, 138]
          : [255, 246, 198];
    const rayIntensity = biome === 'map_chibi' ? 0.085 : 0.075;

    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(nowSec * 0.45 + i * 1.9) * 24 * scale;
      const xStart = ox + mapW * (0.12 + i * 0.31) + sway;
      const rayW = (92 + i * 24) * scale;
      const grad = ctx.createLinearGradient(xStart, oy, xStart + mapH * 0.42, oy + mapH * 0.85);
      grad.addColorStop(0, `rgba(${rayColor[0]}, ${rayColor[1]}, ${rayColor[2]}, ${rayIntensity})`);
      grad.addColorStop(0.55, `rgba(${rayColor[0]}, ${rayColor[1]}, ${rayColor[2]}, ${rayIntensity * 0.35})`);
      grad.addColorStop(1, `rgba(${rayColor[0]}, ${rayColor[1]}, ${rayColor[2]}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(xStart, oy);
      ctx.lineTo(xStart + rayW, oy);
      ctx.lineTo(xStart + rayW + mapH * 0.46, oy + mapH);
      ctx.lineTo(xStart + mapH * 0.34, oy + mapH);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Dynamic Flickering Torchlight & Lantern Glows on Camps, Towers, Catapults & Medic Tents!
    for (const t of engine.towers) {
      if (!t.alive || t.kind === 'barricade') continue;
      const sp = this.worldToScreen(t.pos);
      const flick = 0.85 + Math.sin(nowSec * 11.5 + t.pos.u * 0.05) * 0.15;
      const isMedic = t.kind === 'outpost_medic';
      const isCamp = t.kind === 'player_camp' || t.kind === 'enemy_camp';
      const lightR = (isCamp ? 78 : isMedic ? 54 : 42) * scale * flick;
      const ly = sp.y - (isCamp ? 24 : 18) * scale;
      const lg = ctx.createRadialGradient(sp.x, ly, 3 * scale, sp.x, ly, lightR);
      if (isMedic) {
        lg.addColorStop(0, 'rgba(74, 222, 128, 0.24)');
        lg.addColorStop(0.5, 'rgba(34, 197, 94, 0.10)');
        lg.addColorStop(1, 'rgba(34, 197, 94, 0)');
      } else {
        lg.addColorStop(0, 'rgba(255, 226, 130, 0.24)');
        lg.addColorStop(0.45, 'rgba(249, 115, 22, 0.12)');
        lg.addColorStop(1, 'rgba(249, 115, 22, 0)');
      }
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(sp.x, ly, lightR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Subtle Cinematic Edge Vignette (frames the painted battlefield without darkening the center!)
    ctx.globalCompositeOperation = 'source-over';
    const cx = ox + mapW * 0.5;
    const cy = oy + mapH * 0.5;
    const outerR = Math.hypot(mapW, mapH) * 0.56;
    const vig = ctx.createRadialGradient(cx, cy, outerR * 0.58, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.82, 'rgba(20, 14, 8, 0.08)');
    vig.addColorStop(1, 'rgba(18, 12, 6, 0.32)');
    ctx.fillStyle = vig;
    ctx.fillRect(ox, oy, mapW, mapH);

    ctx.restore();
  }

  private drawAmbientParticles(biome: string, nowSec: number): void {
    const ctx = this.ctx;
    const { ox, oy, scale, isPortrait } = this.transform;
    const mapW = (isPortrait ? WORLD_WIDTH : WORLD_LENGTH) * scale;
    const mapH = (isPortrait ? WORLD_LENGTH : WORLD_WIDTH) * scale;

    ctx.save();
    for (let i = 0; i < 28; i++) {
      const speedX = biome === 'map_guandu' ? 26 : biome === 'map_chibi' ? 18 : 15;
      const px = ox + ((i * 89 + nowSec * speedX * (0.65 + (i % 4) * 0.2)) % mapW);
      const py =
        biome === 'map_chibi'
          ? oy + mapH - ((i * 67 + nowSec * (14 + (i % 3) * 6)) % mapH)
          : oy + ((i * 71 + Math.sin(nowSec * 1.5 + i) * 20 + nowSec * (biome === 'map_guandu' ? 15 : 7)) % mapH);

      if (biome === 'map_guandu') {
        // Drifting autumn crimson/gold maple leaves
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(nowSec * 1.8 + i);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(234, 88, 12, 0.78)' : 'rgba(250, 204, 21, 0.74)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 3.8 * scale, 1.9 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (biome === 'map_chibi') {
        // Rising fiery embers + glowing river mist sparkles
        const isEmber = i % 3 !== 0;
        const rad = (isEmber ? 1.8 + (i % 2) * 0.8 : 2.1) * scale;
        ctx.fillStyle = isEmber ? 'rgba(251, 146, 60, 0.82)' : 'rgba(224, 242, 254, 0.55)';
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
        if (isEmber) {
          ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
          ctx.beginPath();
          ctx.arc(px, py, rad * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Sunlit Zhuojun floating golden pollen & soft sun-motes
        const rad = (1.4 + (i % 3) * 0.6) * scale;
        ctx.fillStyle = i % 4 === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(254, 249, 195, 0.50)';
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
        if (i % 4 === 0) {
          ctx.fillStyle = 'rgba(254, 240, 138, 0.20)';
          ctx.beginPath();
          ctx.arc(px, py, rad * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private drawBarricade(t: TowerEntity, h: PaintHelper, nowSec: number): void {
    const ctx = this.ctx;
    const sp = this.worldToScreen(t.pos);
    const s = h.scale;
    ctx.save();
    if (!t.alive) {
      ctx.fillStyle = 'rgba(68, 52, 36, 0.45)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4 * s, 18 * s, 10 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const shake = t.hitFlash > 0.2 ? (Math.random() - 0.5) * 3 * s : 0;
    const x = sp.x + shake;
    const y = sp.y + shake;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(x + 2 * s, y + 10 * s, 20 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crossed wooden spiked cheval-de-frise stakes (Kingdom Rush style!)
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, 1.8 * s);
    for (let i = -1; i <= 1; i++) {
      const ox = i * 9 * s;
      ctx.fillStyle = t.hitFlash > 0.3 ? '#fed7aa' : '#854d0e';
      ctx.beginPath();
      ctx.moveTo(x + ox - 8 * s, y + 11 * s);
      ctx.lineTo(x + ox + 5 * s, y - 16 * s);
      ctx.lineTo(x + ox + 10 * s, y - 13 * s);
      ctx.lineTo(x + ox - 3 * s, y + 12 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + ox + 8 * s, y + 11 * s);
      ctx.lineTo(x + ox - 5 * s, y - 16 * s);
      ctx.lineTo(x + ox - 10 * s, y - 13 * s);
      ctx.lineTo(x + ox + 3 * s, y + 12 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Horizontal cross-beam
    ctx.fillStyle = '#713f12';
    ctx.fillRect(x - 18 * s, y - 4 * s, 36 * s, 6 * s);
    ctx.strokeRect(x - 18 * s, y - 4 * s, 36 * s, 6 * s);

    if (t.burnTimer > 0) {
      ctx.fillStyle = `rgba(249, 115, 22, ${0.42 + Math.sin(nowSec * 16) * 0.16})`;
      ctx.beginPath();
      ctx.arc(x, y - 2 * s, 22 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // HP bar
    const bw = 38 * s;
    const bh = 4.5 * s;
    ctx.fillStyle = 'rgba(15, 12, 8, 0.85)';
    ctx.fillRect(x - bw / 2 - 1, y - 24 * s, bw + 2, bh + 2);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x - bw / 2, y - 23 * s, bw * Math.max(0, t.hp / t.maxHp), bh);
    ctx.restore();
  }

  private drawRollingLogWarning(nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const p1 = this.worldToScreen({ u: 180, v: 300 });
    const p2 = this.worldToScreen({ u: 760, v: 300 });
    const pulse = 0.25 + Math.sin(nowSec * 14) * 0.15;

    ctx.save();
    ctx.strokeStyle = `rgba(239, 68, 68, ${pulse + 0.35})`;
    ctx.lineWidth = 48 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3 * s;
    ctx.setLineDash([12 * s, 10 * s]);
    ctx.lineDashOffset = nowSec * 60 * s;
    ctx.beginPath();
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.restore();
  }

  private drawRollingLog(log: RollingLogEntity, nowSec: number): void {
    const ctx = this.ctx;
    const sp = this.worldToScreen(log.pos);
    const s = this.transform.scale;
    const isP = this.transform.isPortrait;

    ctx.save();
    ctx.translate(sp.x, sp.y);
    if (isP) ctx.rotate(-Math.PI / 2);

    // Flaming aura
    const fl = 0.6 + Math.sin(nowSec * 22) * 0.2;
    ctx.fillStyle = `rgba(249, 115, 22, ${fl})`;
    ctx.beginPath();
    ctx.ellipse(6 * s, 0, 22 * s, 38 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Spinning timber trunk
    ctx.fillStyle = '#5c3a21';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.beginPath();
    ctx.roundRect(-12 * s, -32 * s, 24 * s, 64 * s, 8 * s);
    ctx.fill();
    ctx.stroke();

    // Rolling bark stripe animation
    const stripeOffset = ((nowSec * 65) % 16) - 8;
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(stripeOffset * s, -28 * s);
    ctx.lineTo(stripeOffset * s, 28 * s);
    ctx.stroke();
    ctx.restore();
  }

  private drawSupplyWagon(w: SupplyWagonEntity, nowSec: number): void {
    const ctx = this.ctx;
    const sp = this.worldToScreen(w.pos);
    const s = this.transform.scale;
    const bob = Math.sin(nowSec * 10) * 1.6 * s;

    ctx.save();
    ctx.translate(sp.x, sp.y + bob);

    // Golden highlight ring so player instantly spots the bonus wagon!
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.65 + Math.sin(nowSec * 7) * 0.25})`;
    ctx.lineWidth = Math.max(2, 2.5 * s);
    ctx.beginPath();
    ctx.ellipse(0, 6 * s, 26 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Wooden cart chassis
    ctx.fillStyle = w.hitFlash > 0.2 ? '#fef08a' : '#92400e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, 1.8 * s);
    ctx.beginPath();
    ctx.roundRect(-18 * s, -8 * s, 36 * s, 18 * s, 4 * s);
    ctx.fill();
    ctx.stroke();

    // Stacked golden grain sacks
    ctx.fillStyle = '#facc15';
    for (const [sx, sy] of [[-8, -10], [4, -10], [-2, -16]]) {
      ctx.beginPath();
      ctx.ellipse(sx * s, sy * s, 8 * s, 5.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Wheels
    ctx.fillStyle = '#451a03';
    for (const wx of [-11, 11]) {
      ctx.beginPath();
      ctx.arc(wx * s, 11 * s, 5.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Label & capture progress bar
    ctx.font = `900 ${Math.max(10, Math.round(11 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(15,12,8,0.9)';
    ctx.lineWidth = 2.8;
    ctx.strokeText('🚚 運糧車 +120', 0, -28 * s);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('🚚 運糧車 +120', 0, -28 * s);

    const bw = 42 * s;
    const bh = 4.5 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(-bw / 2, -22 * s, bw, bh);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-bw / 2, -22 * s, bw * Math.max(0, w.hp / w.maxHp), bh);
    ctx.restore();
  }

  private drawIronChains(engine: GameEngine, nowSec: number): void {
    const chained = engine.units.filter((u) => u.isEnemy && u.hp > 0 && u.chainedTimer > 0);
    if (chained.length === 0) return;
    const ctx = this.ctx;
    const s = this.transform.scale;

    ctx.save();
    // Draw glowing golden-iron chain links between chained enemies!
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.88)';
    ctx.lineWidth = Math.max(2, 3 * s);
    ctx.setLineDash([6 * s, 4 * s]);
    ctx.lineDashOffset = -nowSec * 24 * s;
    for (let i = 0; i < chained.length; i++) {
      const a = this.worldToScreen(chained[i].pos);
      if (i + 1 < chained.length) {
        const b = this.worldToScreen(chained[i + 1].pos);
        if (Math.hypot(b.x - a.x, b.y - a.y) <= 240 * s) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      // Glowing chain ring under each linked enemy
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(1.8, 2.4 * s);
      ctx.beginPath();
      ctx.ellipse(a.x, a.y + 3 * s, 18 * s, 9 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawEastWindStreaks(nowSec: number): void {
    const ctx = this.ctx;
    const { ox, oy, scale, isPortrait } = this.transform;
    const mapW = (isPortrait ? WORLD_WIDTH : WORLD_LENGTH) * scale;
    const mapH = (isPortrait ? WORLD_LENGTH : WORLD_WIDTH) * scale;

    ctx.save();
    ctx.strokeStyle = 'rgba(253, 186, 116, 0.34)';
    ctx.lineWidth = Math.max(1.6, 2.4 * scale);
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const prog = ((nowSec * 0.55 + i * 0.19) % 1.2) - 0.1;
      if (isPortrait) {
        const x = ox + ((i * 89 + 40) % (mapW - 40));
        const y = oy + mapH - prog * mapH;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 12 * scale, y - 35 * scale, x, y - 70 * scale);
        ctx.stroke();
      } else {
        const x = ox + prog * mapW;
        const y = oy + ((i * 73 + 35) % (mapH - 40));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 42 * scale, y - 10 * scale, x + 84 * scale, y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawBuildPads(engine: GameEngine, nowSec: number): void {
    const ctx = this.ctx;
    const { scale } = this.transform;
    const padImg = this.atlas.get('build_pad');

    for (const pad of engine.buildPads) {
      const sp = this.worldToScreen(pad.pos);
      const isSelected = engine.selectedBuildPadId === pad.id;
      const r = 28 * scale;
      ctx.save();

      if (pad.towerId) {
        // Subtle carved stone base + golden upgradeable halo under occupied outpost
        if (padImg) {
          const dh = 46 * scale;
          const dw = dh * (padImg.naturalWidth / padImg.naturalHeight);
          ctx.globalAlpha = 0.85;
          ctx.drawImage(padImg, sp.x - dw / 2, sp.y - dh * 0.45, dw, dh);
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = isSelected ? '#4ade80' : pad.level === 2 ? 'rgba(250, 204, 21, 0.82)' : 'rgba(217, 164, 65, 0.55)';
        ctx.lineWidth = Math.max(1.8, (isSelected ? 3.4 : 2.1) * scale);
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y + 4 * scale, r * 1.24, r * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Empty Build Plot — Carved Ancient BaGua Stone Foundation Sprite!
      const pulse = 0.68 + Math.sin(nowSec * 4.2 + pad.pos.u * 0.02) * 0.25;
      if (padImg) {
        const meta = SPRITE_META.build_pad!;
        const dh = meta.worldHeight * scale;
        const dw = dh * (padImg.naturalWidth / padImg.naturalHeight);
        // Soft ground shadow under stone foundation
        ctx.fillStyle = 'rgba(15, 11, 7, 0.28)';
        ctx.beginPath();
        ctx.ellipse(sp.x + 2 * scale, sp.y + 5 * scale, dw * 0.48, dh * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        if (!pad.unlocked) ctx.globalAlpha = 0.62;
        ctx.drawImage(padImg, sp.x - dw / 2, sp.y - dh * (meta.anchorY ?? 0.56), dw, dh);
        ctx.restore();

        // Pulsing golden compass rune glow ring when unlocked or selected
        if (pad.unlocked || isSelected) {
          ctx.strokeStyle = isSelected ? '#4ade80' : `rgba(250, 204, 21, ${pulse})`;
          ctx.lineWidth = Math.max(1.8, (isSelected ? 3.2 : 2.2) * scale);
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y + 1 * scale, dw * 0.44, dh * 0.3, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = pad.unlocked ? 'rgba(42, 30, 18, 0.78)' : 'rgba(28, 24, 20, 0.56)';
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y + 2 * scale, r * 1.18, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating Golden Hammer or Lock Medallion
      const floatY = pad.unlocked ? Math.sin(nowSec * 4 + pad.pos.u * 0.03) * 2.2 * scale : 0;
      ctx.fillStyle = pad.unlocked ? 'rgba(46, 28, 12, 0.88)' : 'rgba(22, 24, 30, 0.85)';
      ctx.strokeStyle = pad.unlocked ? '#facc15' : '#64748b';
      ctx.lineWidth = Math.max(1.4, 1.8 * scale);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y - 6 * scale + floatY, 11.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = `900 ${Math.max(11, Math.round(13 * scale))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pad.unlocked ? '#fef08a' : '#94a3b8';
      ctx.fillText(pad.unlocked ? '🔨' : '🔒', sp.x, sp.y - 5.5 * scale + floatY);

      // Pill caption underneath
      const txt = pad.unlocked ? `${pad.label}・可建` : `${pad.label}・推進解鎖`;
      const pw = Math.max(78, 92 * scale);
      const ph = Math.max(15, 17 * scale);
      const py = sp.y + r * 0.74;
      ctx.fillStyle = pad.unlocked ? 'rgba(28, 19, 10, 0.92)' : 'rgba(20, 20, 24, 0.82)';
      ctx.strokeStyle = pad.unlocked ? '#d9a441' : '#64748b';
      ctx.lineWidth = Math.max(1, 1.3 * scale);
      ctx.beginPath();
      ctx.roundRect(sp.x - pw / 2, py, pw, ph, 7 * scale);
      ctx.fill();
      ctx.stroke();

      ctx.font = `800 ${Math.max(8.5, Math.round(9.5 * scale))}px system-ui, sans-serif`;
      ctx.fillStyle = pad.unlocked ? '#fef08a' : '#cbd5e1';
      ctx.fillText(txt, sp.x, py + ph / 2 + 0.5);
      ctx.restore();
    }
  }

  private drawMedicTent(t: TowerEntity, h: PaintHelper, nowSec: number): void {
    const ctx = this.ctx;
    const sp = this.worldToScreen(t.pos);
    const s = h.scale;
    const isLv2 = t.level === 2;
    const x = sp.x;
    const y = sp.y;
    ctx.save();

    if (!t.alive) {
      ctx.restore();
      return;
    }

    // Soft emerald healing aura ring
    const auraR = (isLv2 ? 195 : 165) * s;
    const pulse = 0.08 + Math.sin(nowSec * 3.2) * 0.03;
    ctx.fillStyle = `rgba(74, 222, 128, ${pulse})`;
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.36)';
    ctx.lineWidth = Math.max(1.2, 1.6 * s);
    ctx.setLineDash([6 * s, 6 * s]);
    ctx.beginPath();
    ctx.arc(x, y, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Dual-layer contact shadow
    ctx.fillStyle = 'rgba(12, 9, 6, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x + 3 * s, y + 7 * s, 32 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(10, 8, 5, 0.38)';
    ctx.beginPath();
    ctx.ellipse(x, y + 5 * s, 24 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const medicImg = this.atlas.get('outpost_medic');
    let topY = y - 44 * s;
    if (medicImg) {
      const meta = SPRITE_META.outpost_medic!;
      const dh = meta.worldHeight * (isLv2 ? 1.09 : 1) * s;
      const dw = dh * (medicImg.naturalWidth / medicImg.naturalHeight);
      const ay = meta.anchorY ?? 0.8;
      ctx.drawImage(medicImg, x - dw / 2, y - dh * ay, dw, dh);
      topY = y - dh * ay - 6 * s;

      // Floating emerald healing motes rising gently from the medic tent!
      for (let i = 0; i < 3; i++) {
        const ph = (nowSec * 0.85 + i * 0.33 + t.pos.u * 0.02) % 1;
        const mx = x + Math.sin(nowSec * 2.5 + i * 2.1) * 16 * s;
        const my = y - 10 * s - ph * 34 * s;
        ctx.fillStyle = `rgba(134, 239, 172, ${(1 - ph) * 0.85})`;
        ctx.font = `900 ${Math.max(9, Math.round(11 * s))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('+', mx, my);
      }
    } else {
      ctx.fillStyle = '#ecfdf5';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, 2.2 * s);
      ctx.beginPath();
      ctx.roundRect(x - 19 * s, y - 16 * s, 38 * s, 22 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
    }

    // Label + HP bar
    const lvLabel = `${t.label}${isLv2 ? ' ★2' : ''}`;
    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeText(lvLabel, x, y + 19 * s);
    ctx.fillStyle = isLv2 ? '#fde047' : '#86efac';
    ctx.fillText(lvLabel, x, y + 19 * s);

    const bw = 44 * s;
    const bh = 5 * s;
    ctx.fillStyle = 'rgba(15, 12, 8, 0.85)';
    ctx.fillRect(x - bw / 2 - 1, topY - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x - bw / 2, topY, bw * Math.max(0, t.hp / t.maxHp), bh);
    ctx.restore();
  }

  private drawSiegeUnit(u: UnitEntity, isSelected: boolean, h: PaintHelper, nowSec: number): void {
    const ctx = this.ctx;
    const sp = this.worldToScreen(u.pos);
    const s = h.scale;
    const isRam = u.kind === 'ram';
    const ramThrust = isRam && u.attackAnim > 0 ? Math.sin(u.attackAnim * Math.PI) * 11 * s : 0;
    const wobble = Math.sin(nowSec * 7.5 + u.id) * 1.5 * s;
    const rock = Math.sin(nowSec * 7.5 + u.id) * 0.028;
    const x = sp.x + (h.isPortrait ? 0 : ramThrust);
    const y = sp.y - (h.isPortrait ? ramThrust : 0) + wobble;

    ctx.save();
    // Siege Tower arrow-cover aura ring!
    if (!isRam) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.52)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
      ctx.lineWidth = Math.max(1.4, 1.8 * s);
      ctx.setLineDash([6 * s, 5 * s]);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 105 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Selection halo
    if (isSelected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.lineWidth = Math.max(2, 2.8 * s);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4 * s, 32 * s, 18 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Rolling wheel dust trail behind heavy wooden siege machine
    if (u.stunTimer <= 0 && u.attackAnim <= 0.05) {
      for (let i = 0; i < 2; i++) {
        const dp = (nowSec * 2.2 + i * 0.5 + u.id * 0.3) % 1;
        const dx = sp.x - (18 + dp * 22) * s;
        const dy = sp.y + (4 - dp * 8) * s + (i === 0 ? -4 : 5) * s;
        ctx.fillStyle = `rgba(214, 193, 152, ${(1 - dp) * 0.42})`;
        ctx.beginPath();
        ctx.arc(dx, dy, (3.2 + dp * 5.2) * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Dual-layer heavy contact shadow
    ctx.fillStyle = 'rgba(12, 9, 6, 0.24)';
    ctx.beginPath();
    ctx.ellipse(sp.x + 3 * s, sp.y + 8 * s, 32 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(10, 7, 4, 0.44)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 6 * s, 24 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const spriteKey: SpriteKey = isRam ? 'ram' : 'siege_tower';
    const img = this.atlas.get(spriteKey);
    const meta = SPRITE_META[spriteKey];
    let topY = isRam ? y - 34 * s : y - 58 * s;

    if (img && meta) {
      const dh = meta.worldHeight * s;
      const dw = dh * (img.naturalWidth / img.naturalHeight);
      const ay = meta.anchorY ?? 0.82;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock);
      ctx.drawImage(img, -dw / 2, -dh * ay, dw, dh);
      ctx.restore();
      topY = y - dh * ay - 6 * s;
    } else {
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, 2.2 * s);
      ctx.beginPath();
      ctx.roundRect(x - 18 * s, y - 22 * s, 36 * s, 26 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
    }

    // Hit flash spark
    if (u.hitFlash > 0.35) {
      ctx.fillStyle = `rgba(255, 250, 235, ${u.hitFlash * 0.48})`;
      ctx.beginPath();
      ctx.arc(x, y - 16 * s, 22 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nameplate & HP bar
    const bw = 50 * s;
    const bh = 5.5 * s;
    ctx.fillStyle = 'rgba(15, 12, 8, 0.88)';
    ctx.fillRect(x - bw / 2 - 1, topY - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x - bw / 2, topY, bw * Math.max(0, u.hp / u.maxHp), bh);

    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    const lbl = isRam ? '衝城車' : '井闌車';
    ctx.strokeText(lbl, x, topY - 6 * s);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(lbl, x, topY - 6 * s);

    ctx.restore();
  }

  private drawHeroAimOverlay(engine: GameEngine, nowSec: number): void {
    const hero = engine.getFocusedHero();
    if (!hero || !engine.armedHeroAction) return;
    const ctx = this.ctx;
    const { scale, ox, oy, isPortrait } = this.transform;
    const mapW = (isPortrait ? WORLD_WIDTH : WORLD_LENGTH) * scale;
    const isDash = engine.armedHeroAction === 'dash';
    const maxRange = isDash ? 172 : 245;

    ctx.save();
    // Top instruction banner
    ctx.fillStyle = 'rgba(20, 16, 12, 0.92)';
    const hintW = Math.min(mapW - 20, 360);
    const hintX = ox + (mapW - hintW) / 2;
    const hintY = oy + 56;
    ctx.beginPath();
    ctx.roundRect(hintX, hintY, hintW, 30, 15);
    ctx.fill();
    ctx.strokeStyle = isDash ? '#38bdf8' : '#fde047';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = isDash ? '#bae6fd' : '#fef08a';
    ctx.font = '900 12.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hName = UNITS[hero.kind].name;
    const uName = UNITS[hero.kind].ultimateName ?? '無雙';
    ctx.fillText(
      isDash ? `💨 點擊方向：【${hName}】瞬步突進無敵閃避！` : `⚡ 點擊目標方向施放【${hName}・${uName}】！`,
      ox + mapW / 2,
      hintY + 15
    );

    const hScreen = this.worldToScreen(hero.pos);
    // Range ring around focused Hero
    ctx.strokeStyle = isDash ? 'rgba(56, 189, 248, 0.72)' : 'rgba(250, 204, 21, 0.78)';
    ctx.fillStyle = isDash ? 'rgba(56, 189, 248, 0.08)' : 'rgba(250, 204, 21, 0.09)';
    ctx.lineWidth = Math.max(2, 2.6 * scale);
    ctx.setLineDash([8 * scale, 6 * scale]);
    ctx.lineDashOffset = -nowSec * 30 * scale;
    ctx.beginPath();
    ctx.arc(hScreen.x, hScreen.y, maxRange * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    if (this.pointerWorldPos) {
      const du = this.pointerWorldPos.u - hero.pos.u;
      const dv = this.pointerWorldPos.v - hero.pos.v;
      const rawD = Math.hypot(du, dv);
      const ang = rawD > 1 ? Math.atan2(dv, du) : hero.facingAngle;
      const len = Math.min(maxRange, Math.max(70, rawD));
      const destW = { u: hero.pos.u + Math.cos(ang) * len, v: hero.pos.v + Math.sin(ang) * len };
      const dScreen = this.worldToScreen(destW);

      ctx.strokeStyle = isDash ? '#38bdf8' : '#fde047';
      ctx.lineWidth = Math.max(3, 5 * scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hScreen.x, hScreen.y);
      ctx.lineTo(dScreen.x, dScreen.y);
      ctx.stroke();

      ctx.fillStyle = isDash ? 'rgba(56, 189, 248, 0.25)' : 'rgba(250, 204, 21, 0.28)';
      ctx.beginPath();
      ctx.arc(dScreen.x, dScreen.y, (isDash ? 34 : 82) * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTerrainBarriersAndZones(engine: GameEngine, nowSec: number): void {
    const ctx = this.ctx;
    const { scale } = this.transform;

    // 1. Interactive Micro-Terrain Zones (Forest Stealth / Highland Range / Shallow Mud)
    for (const z of engine.terrainZones) {
      const sp = this.worldToScreen(z.pos);
      const rx = z.rx * scale;
      const ry = z.ry * scale;
      ctx.save();

      if (z.kind === 'forest') {
        const burning = Boolean(z.burningTimer && z.burningTimer > 0);
        // Deep lush woodland floor wash + leafy canopy border
        const grad = ctx.createRadialGradient(sp.x, sp.y, rx * 0.1, sp.x, sp.y, rx);
        if (burning) {
          grad.addColorStop(0, 'rgba(249, 115, 22, 0.42)');
          grad.addColorStop(0.7, 'rgba(220, 38, 38, 0.25)');
          grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        } else {
          grad.addColorStop(0, 'rgba(20, 83, 45, 0.34)');
          grad.addColorStop(0.75, 'rgba(22, 101, 52, 0.22)');
          grad.addColorStop(1, 'rgba(22, 101, 52, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rx * 1.12, ry * 1.12, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = burning ? 'rgba(251, 146, 60, 0.85)' : 'rgba(74, 222, 128, 0.52)';
        ctx.lineWidth = Math.max(1.4, 2 * scale);
        ctx.setLineDash([5 * scale, 4 * scale]);
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Perimeter hand-inked bush/pine tufts (leaving center clear for units!)
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          const bx = sp.x + Math.cos(a) * rx * 0.86;
          const by = sp.y + Math.sin(a) * ry * 0.82;
          ctx.fillStyle = burning ? '#b91c1c' : i % 2 === 0 ? '#166534' : '#15803d';
          ctx.strokeStyle = INK;
          ctx.lineWidth = Math.max(1, 1.5 * scale);
          ctx.beginPath();
          ctx.arc(bx, by, 8.5 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (z.kind === 'highland') {
        // Raised sunlit stone/earth plateau with crisp rim shadow
        ctx.fillStyle = 'rgba(28, 19, 10, 0.36)';
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y + 6 * scale, rx * 1.03, ry * 1.02, 0, 0, Math.PI * 2);
        ctx.fill();

        const grad = ctx.createRadialGradient(sp.x - rx * 0.2, sp.y - ry * 0.2, 4, sp.x, sp.y, rx);
        grad.addColorStop(0, 'rgba(234, 179, 8, 0.28)');
        grad.addColorStop(0.75, 'rgba(161, 98, 7, 0.22)');
        grad.addColorStop(1, 'rgba(120, 53, 15, 0.32)');
        ctx.fillStyle = grad;
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
        ctx.lineWidth = Math.max(1.6, 2.2 * scale);
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (z.kind === 'shallow') {
        // Muddy turquoise shallow bog with soft animated ripples
        ctx.fillStyle = 'rgba(14, 116, 144, 0.28)';
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.56)';
        ctx.lineWidth = Math.max(1.3, 1.8 * scale);
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const rip = (nowSec * 0.7) % 1;
        ctx.strokeStyle = `rgba(224, 242, 254, ${(1 - rip) * 0.45})`;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rx * (0.35 + rip * 0.55), ry * (0.35 + rip * 0.55), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Clean micro-terrain label pill
      const lbl = z.kind === 'forest' && z.burningTimer && z.burningTimer > 0 ? '🔥 密林起火!' : z.label;
      ctx.font = `800 ${Math.max(8.5, Math.round(9.5 * scale))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.strokeText(lbl, sp.x, sp.y + ry + 9 * scale);
      ctx.fillStyle = z.kind === 'highland' ? '#fde047' : z.kind === 'shallow' ? '#bae6fd' : '#bbf7d0';
      ctx.fillText(lbl, sp.x, sp.y + ry + 9 * scale);
      ctx.restore();
    }

    // 2. Physical Impassable Barriers (Cliffs / Rivers / Stone City Walls!)
    const barriers = engine.stage.barriers ?? [];
    for (const b of barriers) {
      const p1 = this.worldToScreen({ u: b.uMin, v: b.vMin });
      const p2 = this.worldToScreen({ u: b.uMax, v: b.vMax });
      const x = Math.min(p1.x, p2.x);
      const y = Math.min(p1.y, p2.y);
      const w = Math.abs(p2.x - p1.x);
      const h = Math.abs(p2.y - p1.y);
      const solid = engine.isBarrierSolid(b);

      ctx.save();
      if (b.kind === 'cliff') {
        // Layered Kingdom Rush hand-inked craggy canyon mountain ridge!
        const isTop = b.vMin <= 10;
        const seed = b.id.charCodeAt(b.id.length - 1) || 7;
        const jaggedPoly = (padX: number, padY: number, jitterAmp: number) => {
          const left = x + padX;
          const right = x + w - padX;
          const top = y + padY;
          const bot = y + h - padY;
          const stepsX = 7;
          const stepsY = 4;
          ctx.beginPath();
          // Top edge
          for (let i = 0; i <= stepsX; i++) {
            const t = i / stepsX;
            const px = left + (right - left) * t;
            const edgeFactor = i === 0 || i === stepsX ? 0 : 1;
            const py = top + (isTop ? 0 : Math.sin(seed + i * 2.3) * jitterAmp * edgeFactor);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          // Right edge
          for (let i = 1; i <= stepsY; i++) {
            const t = i / stepsY;
            const py = top + (bot - top) * t;
            const edgeFactor = i === stepsY ? 0 : 1;
            const px = right + Math.cos(seed + i * 2.7) * jitterAmp * edgeFactor;
            ctx.lineTo(px, py);
          }
          // Bottom edge
          for (let i = stepsX - 1; i >= 0; i--) {
            const t = i / stepsX;
            const px = left + (right - left) * t;
            const edgeFactor = i === 0 ? 0 : 1;
            const py = bot + (!isTop ? 0 : Math.sin(seed * 1.4 + i * 2.1) * jitterAmp * edgeFactor);
            ctx.lineTo(px, py);
          }
          // Left edge
          for (let i = stepsY - 1; i >= 1; i--) {
            const t = i / stepsY;
            const py = top + (bot - top) * t;
            const px = left + Math.sin(seed * 2.1 + i * 2.5) * jitterAmp;
            ctx.lineTo(px, py);
          }
          ctx.closePath();
        };

        // 1) Cast drop shadow onto canyon road
        ctx.fillStyle = 'rgba(18, 13, 8, 0.42)';
        ctx.save();
        ctx.translate(4 * scale, (isTop ? 9 : -4) * scale);
        jaggedPoly(2 * scale, 2 * scale, 8 * scale);
        ctx.fill();
        ctx.restore();

        // 2) Stratified granite & warm ochre cliff wall body
        const cliffGrad = ctx.createLinearGradient(x, y, x, y + h);
        cliffGrad.addColorStop(0, '#78716c');
        cliffGrad.addColorStop(0.55, '#57534e');
        cliffGrad.addColorStop(1, '#3b332d');
        ctx.fillStyle = cliffGrad;
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(2, 2.8 * scale);
        jaggedPoly(2 * scale, 2 * scale, 8 * scale);
        ctx.fill();
        ctx.stroke();

        // 3) Vertical rock fracture lines along exposed cliff face
        ctx.strokeStyle = 'rgba(28, 22, 18, 0.52)';
        ctx.lineWidth = Math.max(1.2, 1.8 * scale);
        for (let i = 1; i <= 6; i++) {
          const fx = x + (w * i) / 7 + Math.sin(seed + i * 3) * 6 * scale;
          const fy1 = isTop ? y + h - 38 * scale : y + 8 * scale;
          const fy2 = isTop ? y + h - 6 * scale : y + 38 * scale;
          ctx.beginPath();
          ctx.moveTo(fx, fy1);
          ctx.lineTo(fx + Math.sin(i * 4) * 5 * scale, (fy1 + fy2) * 0.5);
          ctx.lineTo(fx - 2 * scale, fy2);
          ctx.stroke();
        }

        // 4) Sunlit mossy plateau cap
        const capGrad = ctx.createLinearGradient(x, y, x, y + h);
        capGrad.addColorStop(0, '#4d7c3f');
        capGrad.addColorStop(0.6, '#365e2d');
        capGrad.addColorStop(1, '#264421');
        ctx.fillStyle = capGrad;
        ctx.strokeStyle = 'rgba(20, 32, 16, 0.72)';
        ctx.lineWidth = Math.max(1.4, 2 * scale);
        jaggedPoly(12 * scale, isTop ? 4 * scale : 24 * scale, 6 * scale);
        ctx.fill();
        ctx.stroke();

        // 5) Hand-inked pine trees & highland boulders perched on top of the cliff
        const treeCount = Math.max(4, Math.floor(w / (62 * scale)));
        for (let i = 0; i < treeCount; i++) {
          const tx = x + 28 * scale + ((w - 56 * scale) * i) / Math.max(1, treeCount - 1);
          const ty = y + h * (isTop ? 0.36 : 0.64) + Math.sin(seed + i * 2.9) * (h * 0.16);
          const tr = (11 + (i % 3) * 2.5) * scale;
          // Tree shadow
          ctx.fillStyle = 'rgba(12, 18, 10, 0.38)';
          ctx.beginPath();
          ctx.ellipse(tx + 3 * scale, ty + 6 * scale, tr * 0.9, tr * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
          // Layered pine canopy
          ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
          ctx.strokeStyle = INK;
          ctx.lineWidth = Math.max(1.2, 1.6 * scale);
          ctx.beginPath();
          ctx.moveTo(tx, ty - tr * 1.45);
          ctx.lineTo(tx + tr * 0.95, ty + tr * 0.45);
          ctx.lineTo(tx - tr * 0.95, ty + tr * 0.45);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Sunlit crown highlight
          ctx.fillStyle = '#4ade80';
          ctx.globalAlpha = 0.38;
          ctx.beginPath();
          ctx.moveTo(tx, ty - tr * 1.35);
          ctx.lineTo(tx + tr * 0.45, ty - tr * 0.1);
          ctx.lineTo(tx - tr * 0.15, ty - tr * 0.1);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Crisp readable canyon rim badge
        ctx.font = `900 ${Math.max(10, Math.round(11.5 * scale))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.2;
        const lblY = isTop ? y + h - 18 * scale : y + 18 * scale;
        ctx.strokeText('⛰ 險峻懸崖 (無法通行)', x + w * 0.5, lblY);
        ctx.fillStyle = '#fef3c7';
        ctx.fillText('⛰ 險峻懸崖 (無法通行)', x + w * 0.5, lblY);
      } else if (b.kind === 'river') {
        // Flowing cerulean-jade river channel for Three-Lane stages!
        const rGrad = ctx.createLinearGradient(x, y, x + w, y);
        rGrad.addColorStop(0, '#0c4a6e');
        rGrad.addColorStop(0.3, '#0284c7');
        rGrad.addColorStop(0.7, '#0369a1');
        rGrad.addColorStop(1, '#0c4a6e');
        ctx.fillStyle = rGrad;
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = Math.max(2, 3 * scale);
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);

        // Animated water current streaks
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
        ctx.lineWidth = Math.max(1.2, 1.8 * scale);
        for (let i = 0; i < 4; i++) {
          const rx = x + w * (0.24 + i * 0.18);
          const ry = y + ((nowSec * 36 + i * 28) % Math.max(20, h));
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx, Math.min(y + h - 4, ry + 16 * scale));
          ctx.stroke();
        }
      } else if (b.kind === 'city_wall') {
        if (!solid) {
          // Breached rubble archway!
          ctx.fillStyle = 'rgba(68, 64, 60, 0.35)';
          ctx.fillRect(x, y, w, h);
        } else {
          // Ancient Han stone battlement wall!
          const wGrad = ctx.createLinearGradient(x, y, x + w, y);
          wGrad.addColorStop(0, '#57534e');
          wGrad.addColorStop(0.45, '#a8a29e');
          wGrad.addColorStop(1, '#44403c');
          ctx.fillStyle = wGrad;
          ctx.strokeStyle = INK;
          ctx.lineWidth = Math.max(2, 2.6 * scale);
          ctx.fillRect(x, y, w, h);
          ctx.strokeRect(x, y, w, h);

          // Stone crenellation blocks along wall height
          ctx.fillStyle = '#78716c';
          const step = Math.max(14, 18 * scale);
          for (let cy = y + 4; cy < y + h - 8; cy += step) {
            ctx.fillRect(x + 2, cy, Math.max(4, w * 0.28), step * 0.55);
            ctx.strokeRect(x + 2, cy, Math.max(4, w * 0.28), step * 0.55);
          }
        }
      }
      ctx.restore();
    }

    // 3. Timber Bridges & Pass Signs at Crossings!
    if (engine.stage.terrainArchetype === 'three_lanes') {
      for (const c of engine.stage.crossings ?? []) {
        const sp = this.worldToScreen({ u: c.u, v: c.v });
        const bw = 74 * scale;
        const bh = c.width * 0.92 * scale;
        ctx.save();
        ctx.fillStyle = '#92400e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(1.8, 2.4 * scale);
        ctx.beginPath();
        ctx.roundRect(sp.x - bw / 2, sp.y - bh / 2, bw, bh, 5 * scale);
        ctx.fill();
        ctx.stroke();

        // Wooden plank lines
        ctx.strokeStyle = 'rgba(45, 22, 8, 0.55)';
        ctx.lineWidth = Math.max(1, 1.4 * scale);
        for (let px = sp.x - bw / 2 + 8 * scale; px < sp.x + bw / 2 - 4; px += 10 * scale) {
          ctx.beginPath();
          ctx.moveTo(px, sp.y - bh / 2 + 3);
          ctx.lineTo(px, sp.y + bh / 2 - 3);
          ctx.stroke();
        }
        // Top & bottom bridge guardrails
        ctx.fillStyle = '#d97706';
        ctx.fillRect(sp.x - bw / 2, sp.y - bh / 2 - 2 * scale, bw, 4.5 * scale);
        ctx.fillRect(sp.x - bw / 2, sp.y + bh / 2 - 2.5 * scale, bw, 4.5 * scale);

        if (c.label) {
          ctx.font = `800 ${Math.max(8, Math.round(9 * scale))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.4;
          ctx.strokeText(c.label, sp.x, sp.y);
          ctx.fillStyle = '#fef3c7';
          ctx.fillText(c.label, sp.x, sp.y);
        }
        ctx.restore();
      }
    }
  }

  private drawOuterGate(t: TowerEntity, h: PaintHelper, nowSec: number): void {
    const ctx = this.ctx;
    const sp = this.worldToScreen(t.pos);
    const s = h.scale;
    ctx.save();
    if (!t.alive) {
      // Shattered gate archway rubble
      ctx.fillStyle = 'rgba(42, 34, 26, 0.65)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 26 * s, 46 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const shake = t.hitFlash > 0.2 ? (Math.random() - 0.5) * 5 * s : 0;
    const x = sp.x + shake;
    const y = sp.y;

    // Massive iron-studded fortress gatehouse spanning the city wall gap
    ctx.fillStyle = 'rgba(12, 9, 6, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x + 4 * s, y + 8 * s, 32 * s, 54 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5c2d16';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, 2.8 * s);
    ctx.beginPath();
    ctx.roundRect(x - 22 * s, y - 54 * s, 44 * s, 108 * s, 6 * s);
    ctx.fill();
    ctx.stroke();

    // Heavy iron horizontal bands & bronze studs
    ctx.fillStyle = '#334155';
    for (const dy of [-34, -10, 14, 36]) {
      ctx.fillRect(x - 20 * s, y + dy * s, 40 * s, 6 * s);
    }
    ctx.fillStyle = '#facc15';
    for (const dy of [-31, -7, 17, 39]) {
      ctx.beginPath();
      ctx.arc(x - 11 * s, y + dy * s, 2.4 * s, 0, Math.PI * 2);
      ctx.arc(x + 11 * s, y + dy * s, 2.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Twin red gatehouse banners fluttering
    const wave = Math.sin(nowSec * 6) * 3 * s;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(x - 14 * s, y - 54 * s);
    ctx.lineTo(x - 14 * s, y - 74 * s);
    ctx.lineTo(x + 4 * s, y - 66 * s + wave);
    ctx.lineTo(x - 14 * s, y - 58 * s);
    ctx.fill();
    ctx.stroke();

    // Prominent HP bar & Gate Label
    const bw = 68 * s;
    const bh = 7 * s;
    const by = y - 68 * s;
    ctx.fillStyle = 'rgba(15, 12, 8, 0.9)';
    ctx.fillRect(x - bw / 2 - 1.5, by - 1.5, bw + 3, bh + 3);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(x - bw / 2, by, bw * Math.max(0, t.hp / t.maxHp), bh);

    ctx.font = `900 ${Math.max(10, Math.round(11.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeText(`🏯 外城巨門 ${Math.ceil(t.hp)}`, x, by - 7 * s);
    ctx.fillStyle = '#fde047';
    ctx.fillText(`🏯 外城巨門 ${Math.ceil(t.hp)}`, x, by - 7 * s);
    ctx.restore();
  }

  private drawEnemyBeacon(t: TowerEntity, h: PaintHelper, nowSec: number, beaconTimer: number): void {
    const ctx = this.ctx;
    const sp = this.worldToScreen(t.pos);
    const s = h.scale;
    ctx.save();
    if (!t.alive) {
      ctx.restore();
      return;
    }
    const x = sp.x;
    const y = sp.y;

    // Ground shadow
    ctx.fillStyle = 'rgba(12, 9, 6, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6 * s, 24 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone Beacon Tower body
    ctx.fillStyle = '#57534e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.8, 2.4 * s);
    ctx.beginPath();
    ctx.moveTo(x - 18 * s, y + 6 * s);
    ctx.lineTo(x - 12 * s, y - 34 * s);
    ctx.lineTo(x + 12 * s, y - 34 * s);
    ctx.lineTo(x + 18 * s, y + 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Blazing signal brazier on top!
    const flick = 0.85 + Math.sin(nowSec * 14) * 0.2;
    const fg = ctx.createRadialGradient(x, y - 40 * s, 2 * s, x, y - 40 * s, 22 * s * flick);
    fg.addColorStop(0, '#fef08a');
    fg.addColorStop(0.5, 'rgba(249, 115, 22, 0.85)');
    fg.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(x, y - 40 * s, 22 * s * flick, 0, Math.PI * 2);
    ctx.fill();

    // HP Bar + Urgent Countdown Pill
    const bw = 48 * s;
    const bh = 5.5 * s;
    const by = y - 58 * s;
    ctx.fillStyle = 'rgba(15, 12, 8, 0.88)';
    ctx.fillRect(x - bw / 2 - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x - bw / 2, by, bw * Math.max(0, t.hp / t.maxHp), bh);

    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    const txt = `🔥 烽火援軍 ${Math.ceil(beaconTimer)}s`;
    ctx.strokeText(txt, x, y + 20 * s);
    ctx.fillStyle = beaconTimer <= 15 ? '#fca5a5' : '#fde047';
    ctx.fillText(txt, x, y + 20 * s);
    ctx.restore();
  }

  private drawActiveDuel(engine: GameEngine, nowSec: number): void {
    const duel = engine.activeDuel;
    if (!duel) return;
    const ctx = this.ctx;
    const { scale } = this.transform;
    const sp = this.worldToScreen(duel.center);
    const r = duel.radius * scale;
    const isWindow = duel.clashWindowTimer > 0;

    ctx.save();
    // Radiant Golden 1v1 Duel Arena Circle
    const grad = ctx.createRadialGradient(sp.x, sp.y, r * 0.2, sp.x, sp.y, r);
    grad.addColorStop(0, isWindow ? 'rgba(250, 204, 21, 0.28)' : 'rgba(250, 204, 21, 0.12)');
    grad.addColorStop(1, isWindow ? 'rgba(234, 88, 12, 0.42)' : 'rgba(217, 119, 6, 0.22)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating golden double border
    ctx.strokeStyle = isWindow ? '#ffffff' : '#fde047';
    ctx.lineWidth = Math.max(2.6, (isWindow ? 4.8 : 3.2) * scale);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(nowSec * (isWindow ? 3.5 : 1.4));
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = Math.max(1.8, 2.2 * scale);
    ctx.setLineDash([12 * scale, 10 * scale]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Dramatic top callout during QTE clash window!
    ctx.font = `900 ${Math.max(12, Math.round(14 * scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    const callout = isWindow ? '⚡ 金光一閃！立即按【破招斬擊】！' : `⚔ 一騎討對決中 (${duel.remaining.toFixed(1)}s)`;
    ctx.strokeText(callout, sp.x, sp.y - r - 12 * scale);
    ctx.fillStyle = isWindow ? '#fef08a' : '#fde68a';
    ctx.fillText(callout, sp.x, sp.y - r - 12 * scale);
    ctx.restore();
  }

  private drawMiniMap(engine: GameEngine): void {
    const { isPortrait, scale, ox, oy, cssWidth, cssHeight } = this.transform;
    const mapW = WORLD_LENGTH * scale;
    const mapH = WORLD_WIDTH * scale;
    const scrollable = !isPortrait && (mapW > cssWidth + 14 || mapH > cssHeight + 14);
    if (!scrollable) {
      this.miniMapRect = null;
      return;
    }

    const ctx = this.ctx;
    const mw = Math.min(156, Math.max(118, cssWidth * 0.14));
    const mh = mw * (WORLD_WIDTH / WORLD_LENGTH);
    const mx = 10;
    const my = 52;
    this.miniMapRect = { x: mx, y: my, w: mw, h: mh };

    ctx.save();
    ctx.fillStyle = 'rgba(20, 14, 9, 0.84)';
    ctx.strokeStyle = 'rgba(217, 164, 65, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 8);
    ctx.fill();
    ctx.stroke();

    const toM = (p: Vec2) => ({
      x: mx + (p.u / WORLD_LENGTH) * mw,
      y: my + (p.v / WORLD_WIDTH) * mh,
    });

    // Capture points
    for (const cp of engine.capturePoints) {
      const m = toM(cp.pos);
      ctx.fillStyle = cp.owner === 'player' ? '#4ade80' : cp.owner === 'enemy' ? '#facc15' : '#e5e7eb';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Towers & Camps
    for (const t of engine.towers) {
      if (!t.alive) continue;
      const m = toM(t.pos);
      ctx.fillStyle = t.team === 'player' ? '#22c55e' : '#ef4444';
      const sz = t.kind === 'player_camp' || t.kind === 'enemy_camp' ? 5.5 : 3;
      ctx.fillRect(m.x - sz / 2, m.y - sz / 2, sz, sz);
    }

    // Units
    for (const u of engine.units) {
      if (u.hp <= 0) continue;
      const m = toM(u.pos);
      ctx.fillStyle = u.isEnemy ? (u.isHero ? '#fb7185' : '#f87171') : u.isHero || u.isSiege ? '#fde047' : '#86efac';
      ctx.beginPath();
      ctx.arc(m.x, m.y, u.isHero || u.isSiege ? 2.8 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemy telegraphs
    for (const tg of engine.enemyTelegraphs) {
      const m = toM(tg.pos);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(m.x, m.y, (tg.radius / WORLD_LENGTH) * mw, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Current visible camera viewport box
    const visU0 = Math.max(0, -ox / scale);
    const visV0 = Math.max(0, -oy / scale);
    const visUW = Math.min(WORLD_LENGTH, cssWidth / scale);
    const visVH = Math.min(WORLD_WIDTH, cssHeight / scale);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      mx + (visU0 / WORLD_LENGTH) * mw,
      my + (visV0 / WORLD_WIDTH) * mh,
      (visUW / WORLD_LENGTH) * mw,
      (visVH / WORLD_WIDTH) * mh
    );

    ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('🗺 點擊跳轉視角', mx + 5, my + mh - 4);
    ctx.restore();
  }
}
