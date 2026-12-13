import { UNITS } from '../data/units';
import type { CapturePointState, ScenicProp, TowerEntity, UnitEntity, Vec2 } from '../types';

export interface PaintHelper {
  worldToScreen: (p: Vec2) => { x: number; y: number };
  scale: number;
  isPortrait: boolean;
  ox: number;
  oy: number;
  mapW: number;
  mapH: number;
}

const INK = '#1c1917';

/** Deterministic pseudo-random helper for repeatable grass tufts & pebbles */
function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Draw rich sunlit Three Kingdoms open-field terrain with dirt roads, grass tufts, and flowers */
export function paintBattlefieldTerrain(
  ctx: CanvasRenderingContext2D,
  h: PaintHelper,
  nowSec: number
): void {
  const { ox, oy, mapW, mapH, scale, isPortrait } = h;

  // 1. Sunlit warm meadow gradient (emerald-olive west -> sunlit plains center -> arid yellow-earth east)
  const bgGrad = ctx.createLinearGradient(
    ox,
    isPortrait ? oy + mapH : oy,
    isPortrait ? ox : ox + mapW,
    isPortrait ? oy : oy + mapH
  );
  bgGrad.addColorStop(0, '#4f7a38');
  bgGrad.addColorStop(0.28, '#668d41');
  bgGrad.addColorStop(0.5, '#7c9449');
  bgGrad.addColorStop(0.75, '#828148');
  bgGrad.addColorStop(1, '#7c6540');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(ox, oy, mapW, mapH);

  // 2. Layered hand-painted rolling grass contours
  const patches: Array<{ u: number; v: number; ru: number; rv: number; color: string }> = [
    { u: 160, v: 130, ru: 165, rv: 95, color: 'rgba(130, 178, 74, 0.28)' },
    { u: 180, v: 470, ru: 170, rv: 90, color: 'rgba(65, 114, 44, 0.25)' },
    { u: 490, v: 85, ru: 245, rv: 75, color: 'rgba(56, 98, 39, 0.30)' },
    { u: 510, v: 515, ru: 245, rv: 75, color: 'rgba(56, 98, 39, 0.30)' },
    { u: 830, v: 140, ru: 155, rv: 95, color: 'rgba(162, 126, 72, 0.26)' },
    { u: 840, v: 465, ru: 155, rv: 95, color: 'rgba(148, 108, 60, 0.28)' },
    { u: 500, v: 300, ru: 255, rv: 165, color: 'rgba(196, 172, 118, 0.24)' },
  ];
  for (const p of patches) {
    const sp = h.worldToScreen({ u: p.u, v: p.v });
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(
      sp.x,
      sp.y,
      (isPortrait ? p.rv : p.ru) * scale,
      (isPortrait ? p.ru : p.rv) * scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // 3. Worn sunlit dirt battle road connecting Shu Camp -> Midfield Granary -> Enemy Camp + flanking paths
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawRoadPath = (pts: Vec2[], width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * scale;
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const s = h.worldToScreen(pt);
      if (idx === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
  };

  // Main central imperial road (dark border + warm sandy ochre fill + sunlit center strip)
  const mainRoad: Vec2[] = [
    { u: 90, v: 300 },
    { u: 280, v: 292 },
    { u: 500, v: 300 },
    { u: 720, v: 308 },
    { u: 910, v: 300 },
  ];
  drawRoadPath(mainRoad, 74, 'rgba(104, 83, 52, 0.34)');
  drawRoadPath(mainRoad, 60, 'rgba(198, 168, 114, 0.42)');
  drawRoadPath(mainRoad, 32, 'rgba(222, 197, 146, 0.26)');

  // North & South flanking dirt tracks
  const northFlank: Vec2[] = [
    { u: 165, v: 265 },
    { u: 255, v: 155 },
    { u: 525, v: 155 },
    { u: 745, v: 158 },
    { u: 845, v: 265 },
  ];
  const southFlank: Vec2[] = [
    { u: 165, v: 335 },
    { u: 255, v: 445 },
    { u: 475, v: 445 },
    { u: 745, v: 442 },
    { u: 845, v: 335 },
  ];
  drawRoadPath(northFlank, 28, 'rgba(179, 151, 102, 0.22)');
  drawRoadPath(southFlank, 28, 'rgba(179, 151, 102, 0.22)');
  ctx.restore();

  // 4. Camp territory earth pads
  const shuPad = h.worldToScreen({ u: 112, v: 300 });
  ctx.fillStyle = 'rgba(164, 142, 96, 0.34)';
  ctx.beginPath();
  ctx.ellipse(shuPad.x, shuPad.y, (isPortrait ? 132 : 84) * scale, (isPortrait ? 84 : 132) * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const ytPad = h.worldToScreen({ u: 888, v: 300 });
  ctx.fillStyle = 'rgba(130, 88, 55, 0.36)';
  ctx.beginPath();
  ctx.ellipse(ytPad.x, ytPad.y, (isPortrait ? 138 : 88) * scale, (isPortrait ? 88 : 138) * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 5. Hand-drawn grass tufts, small pebbles, and tiny wildflowers across the plains
  ctx.save();
  for (let i = 0; i < 64; i++) {
    const u = 55 + hash01(i * 3.1 + 1) * 890;
    const v = 35 + hash01(i * 7.3 + 2) * 530;
    // Skip right on top of the center stone plaza
    if (Math.hypot(u - 500, v - 300) < 88) continue;
    const sp = h.worldToScreen({ u, v });
    const sway = Math.sin(nowSec * 2.2 + i) * 1.1 * scale;

    if (i % 5 === 0) {
      // Tiny sunlit wildflower dot
      ctx.fillStyle = i % 10 === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 1.8 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else if (i % 7 === 0) {
      // Tiny road pebble
      ctx.fillStyle = 'rgba(87, 83, 78, 0.36)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 2.6 * scale, 1.7 * scale, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 3-blade stylized grass tuft
      ctx.strokeStyle = u < 620 ? 'rgba(54, 95, 38, 0.48)' : 'rgba(104, 88, 46, 0.44)';
      ctx.lineWidth = Math.max(1, 1.3 * scale);
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - 3 * scale + sway, sp.y - 5 * scale);
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x + sway, sp.y - 6.5 * scale);
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x + 3.2 * scale + sway, sp.y - 4.5 * scale);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 6. Subtle warm vignette along the outer map edges for storybook depth
  const vig = ctx.createRadialGradient(
    ox + mapW * 0.5,
    oy + mapH * 0.5,
    Math.min(mapW, mapH) * 0.35,
    ox + mapW * 0.5,
    oy + mapH * 0.5,
    Math.max(mapW, mapH) * 0.68
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(18, 24, 14, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(ox, oy, mapW, mapH);
}

/** Paint midfield Zhuojun Granary pavilion, stone plaza, grain sacks, flag, and protection shield dome */
export function paintCaptureGranary(
  ctx: CanvasRenderingContext2D,
  cp: CapturePointState,
  h: PaintHelper,
  nowSec: number
): void {
  const sp = h.worldToScreen(cp.pos);
  const { scale } = h;
  const r = cp.radius * scale;
  const isLocked = cp.lockTimer > 0;

  ctx.save();

  // 1. Stone-paved courtyard base
  ctx.fillStyle = 'rgba(142, 134, 118, 0.45)';
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Subtle concentric cobblestone ring pattern
  ctx.strokeStyle = 'rgba(235, 224, 198, 0.25)';
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, r * 0.68, 0, Math.PI * 2);
  ctx.stroke();

  // Team territory tint wash
  const tint =
    cp.owner === 'player'
      ? 'rgba(34, 197, 94, 0.20)'
      : cp.owner === 'enemy'
        ? 'rgba(234, 179, 8, 0.22)'
        : 'rgba(226, 232, 240, 0.08)';
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Outer dashed or solid shield boundary
  if (isLocked) {
    const pulse = 0.72 + Math.sin(nowSec * 6) * 0.2;
    const shieldCol = cp.owner === 'player' ? `rgba(56, 189, 248, ${pulse})` : `rgba(251, 191, 36, ${pulse})`;
    ctx.strokeStyle = shieldCol;
    ctx.lineWidth = Math.max(2.5, 4 * scale);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r + 2 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Inner translucent dome glow
    const domeGrad = ctx.createRadialGradient(sp.x, sp.y - 8 * scale, r * 0.15, sp.x, sp.y, r);
    domeGrad.addColorStop(0, cp.owner === 'player' ? 'rgba(56, 189, 248, 0.06)' : 'rgba(251, 191, 36, 0.06)');
    domeGrad.addColorStop(1, cp.owner === 'player' ? 'rgba(56, 189, 248, 0.24)' : 'rgba(251, 191, 36, 0.22)');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Protection countdown arc draining clockwise
    const lockPct = Math.max(0, Math.min(1, cp.lockTimer / Math.max(1, cp.lockDuration)));
    ctx.strokeStyle = cp.owner === 'player' ? '#7dd3fc' : '#fde047';
    ctx.lineWidth = Math.max(3, 5 * scale);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r - 5 * scale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lockPct);
    ctx.stroke();
  } else {
    ctx.strokeStyle =
      cp.owner === 'player'
        ? 'rgba(74, 222, 128, 0.9)'
        : cp.owner === 'enemy'
          ? 'rgba(250, 204, 21, 0.9)'
          : 'rgba(241, 245, 249, 0.6)';
    ctx.lineWidth = Math.max(1.8, 2.5 * scale);
    ctx.setLineDash([8 * scale, 6 * scale]);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Radial capture progress arc
    const pct = Math.abs(cp.progress) / 100;
    if (pct > 0.02) {
      ctx.strokeStyle = cp.progress > 0 ? '#4ade80' : '#f59e0b';
      ctx.lineWidth = Math.max(3, 5.2 * scale);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r - 4.5 * scale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.stroke();
    }
  }

  // 2. Illustrated Mini Granary Storehouse in the center
  const gx = sp.x;
  const gy = sp.y - 4 * scale;

  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(gx + 3 * scale, gy + 11 * scale, 26 * scale, 11 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Golden grain sacks stacked on left/right
  const drawSack = (sx: number, sy: number) => {
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, 1.3 * scale);
    ctx.beginPath();
    ctx.ellipse(sx, sy, 6.5 * scale, 5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sx - 1.5 * scale, sy - 1.2 * scale, 2 * scale, 0, Math.PI * 2);
    ctx.fill();
  };
  drawSack(gx - 21 * scale, gy + 6 * scale);
  drawSack(gx - 15 * scale, gy + 9 * scale);
  drawSack(gx + 21 * scale, gy + 6 * scale);

  // Wooden granary walls
  ctx.fillStyle = '#d6b47c';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, 1.6 * scale);
  ctx.beginPath();
  ctx.roundRect(gx - 17 * scale, gy - 6 * scale, 34 * scale, 18 * scale, 3 * scale);
  ctx.fill();
  ctx.stroke();

  // Dark wooden door
  ctx.fillStyle = '#6b4226';
  ctx.fillRect(gx - 5 * scale, gy + 1 * scale, 10 * scale, 11 * scale);
  ctx.strokeRect(gx - 5 * scale, gy + 1 * scale, 10 * scale, 11 * scale);

  // Curved Chinese tiled granary roof (tints with owner!)
  const roofFill = cp.owner === 'player' ? '#1f7a4c' : cp.owner === 'enemy' ? '#b45309' : '#64748b';
  const roofRidge = cp.owner === 'player' ? '#86efac' : cp.owner === 'enemy' ? '#fde047' : '#cbd5e1';
  ctx.fillStyle = roofFill;
  ctx.beginPath();
  ctx.moveTo(gx - 24 * scale, gy - 4 * scale);
  ctx.quadraticCurveTo(gx - 12 * scale, gy - 14 * scale, gx, gy - 19 * scale);
  ctx.quadraticCurveTo(gx + 12 * scale, gy - 14 * scale, gx + 24 * scale, gy - 4 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Roof ridge highlight
  ctx.strokeStyle = roofRidge;
  ctx.lineWidth = Math.max(1.2, 1.8 * scale);
  ctx.beginPath();
  ctx.moveTo(gx - 11 * scale, gy - 14 * scale);
  ctx.lineTo(gx + 11 * scale, gy - 14 * scale);
  ctx.stroke();

  // Fluttering War Banner on top
  const wave = Math.sin(nowSec * 5.5) * 3 * scale;
  const flagCol = cp.owner === 'player' ? '#16a34a' : cp.owner === 'enemy' ? '#ca8a04' : '#94a3b8';
  ctx.fillStyle = flagCol;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, 1.2 * scale);
  ctx.beginPath();
  ctx.moveTo(gx, gy - 38 * scale);
  ctx.lineTo(gx + 22 * scale, gy - 32 * scale + wave);
  ctx.lineTo(gx, gy - 23 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = Math.max(1.5, 2.2 * scale);
  ctx.beginPath();
  ctx.moveTo(gx, gy - 40 * scale);
  ctx.lineTo(gx, gy - 16 * scale);
  ctx.stroke();

  // 3. Crisp status badge pill underneath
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

  const pw = Math.max(96, 118 * scale);
  const ph = 19 * scale;
  ctx.fillStyle = 'rgba(20, 18, 15, 0.88)';
  ctx.beginPath();
  ctx.roundRect(sp.x - pw / 2, sp.y + 18 * scale, pw, ph, 9.5 * scale);
  ctx.fill();
  ctx.strokeStyle = isLocked
    ? '#38bdf8'
    : cp.owner === 'player'
      ? '#4ade80'
      : cp.owner === 'enemy'
        ? '#facc15'
        : '#94a3b8';
  ctx.lineWidth = Math.max(1.2, 1.6 * scale);
  ctx.stroke();

  ctx.fillStyle = isLocked
    ? '#bae6fd'
    : cp.owner === 'player'
      ? '#bbf7d0'
      : cp.owner === 'enemy'
        ? '#fef08a'
        : '#f1f5f9';
  ctx.font = `800 ${Math.max(9, Math.round(10.5 * scale))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelText, sp.x, sp.y + 27.5 * scale);

  ctx.restore();
}

/** Paint Kingdom Rush style layered pine/cypress trees & war tents */
export function paintScenicProp(
  ctx: CanvasRenderingContext2D,
  prop: ScenicProp,
  h: PaintHelper,
  nowSec: number
): void {
  const sp = h.worldToScreen(prop.pos);
  const s = (prop.scale ?? 1) * h.scale;

  ctx.save();
  if (prop.kind === 'tree') {
    const sway = Math.sin(nowSec * 2 + prop.pos.u * 0.03) * 1.4 * s;
    // Soft ground shadow
    ctx.fillStyle = 'rgba(15, 23, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(sp.x + 5 * s, sp.y + 8 * s, 21 * s, 14 * s, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Trunk stump
    ctx.fillStyle = '#5c3a21';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.fillRect(sp.x - 4 * s, sp.y + 4 * s, 8 * s, 10 * s);
    ctx.strokeRect(sp.x - 4 * s, sp.y + 4 * s, 8 * s, 10 * s);

    // 3-lobe storybook foliage crown
    const drawCanopy = (dx: number, dy: number, rad: number, fill: string, stroke = true) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(sp.x + dx + sway, sp.y + dy, rad * s, 0, Math.PI * 2);
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = '#1b3518';
        ctx.lineWidth = Math.max(1, 1.5 * s);
        ctx.stroke();
      }
    };
    drawCanopy(-7 * s, 2 * s, 13.5, '#255220');
    drawCanopy(8 * s, 3 * s, 13, '#21491c');
    drawCanopy(0, -6 * s, 15.5, '#2f6b28');
    // Sunlit top-left highlights
    drawCanopy(-4 * s, -9 * s, 9.5, '#4b9234', false);
    drawCanopy(-6 * s, -11 * s, 5.2, '#78b845', false);
  } else if (prop.kind === 'tent') {
    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(sp.x + 3 * s, sp.y + 11 * s, 20 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shu military war tent (warm canvas + emerald trim + gold finial)
    ctx.fillStyle = '#e7dec8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y - 18 * s);
    ctx.lineTo(sp.x + 18 * s, sp.y + 10 * s);
    ctx.lineTo(sp.x - 18 * s, sp.y + 10 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Emerald awning stripe
    ctx.fillStyle = '#166534';
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y - 18 * s);
    ctx.lineTo(sp.x + 10 * s, sp.y - 3 * s);
    ctx.lineTo(sp.x - 10 * s, sp.y - 3 * s);
    ctx.closePath();
    ctx.fill();

    // Tent entrance
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y - 1 * s);
    ctx.lineTo(sp.x + 5 * s, sp.y + 10 * s);
    ctx.lineTo(sp.x - 5 * s, sp.y + 10 * s);
    ctx.closePath();
    ctx.fill();

    // Gold spear finial on top
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y - 19 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Paint multi-faceted hand-shaded mossy boulders */
export function paintObstacleRock(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  radius: number,
  h: PaintHelper
): void {
  const sp = h.worldToScreen(pos);
  const r = radius * h.scale;
  const s = h.scale;

  ctx.save();
  // Drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(sp.x + 5 * s, sp.y + 8 * s, r * 1.06, r * 0.82, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Main polygonal boulder body
  ctx.fillStyle = '#6c665d';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.beginPath();
  ctx.moveTo(sp.x - r * 0.92, sp.y + r * 0.15);
  ctx.lineTo(sp.x - r * 0.65, sp.y - r * 0.62);
  ctx.lineTo(sp.x + r * 0.15, sp.y - r * 0.84);
  ctx.lineTo(sp.x + r * 0.88, sp.y - r * 0.35);
  ctx.lineTo(sp.x + r * 0.95, sp.y + r * 0.38);
  ctx.lineTo(sp.x + r * 0.28, sp.y + r * 0.78);
  ctx.lineTo(sp.x - r * 0.58, sp.y + r * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sunlit top-left stone facet
  ctx.fillStyle = '#9a9387';
  ctx.beginPath();
  ctx.moveTo(sp.x - r * 0.72, sp.y + r * 0.05);
  ctx.lineTo(sp.x - r * 0.55, sp.y - r * 0.52);
  ctx.lineTo(sp.x + r * 0.12, sp.y - r * 0.72);
  ctx.lineTo(sp.x + r * 0.35, sp.y - r * 0.12);
  ctx.lineTo(sp.x - r * 0.22, sp.y + r * 0.22);
  ctx.closePath();
  ctx.fill();

  // Shaded lower-right stone facet
  ctx.fillStyle = '#4f4a43';
  ctx.beginPath();
  ctx.moveTo(sp.x + r * 0.35, sp.y - r * 0.12);
  ctx.lineTo(sp.x + r * 0.86, sp.y + r * 0.34);
  ctx.lineTo(sp.x + r * 0.26, sp.y + r * 0.72);
  ctx.lineTo(sp.x - r * 0.22, sp.y + r * 0.22);
  ctx.closePath();
  ctx.fill();

  // Moss patches
  ctx.fillStyle = '#4d7c2e';
  ctx.beginPath();
  ctx.ellipse(sp.x - r * 0.32, sp.y - r * 0.44, r * 0.26, r * 0.14, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(sp.x + r * 0.45, sp.y + r * 0.32, r * 0.18, r * 0.1, 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Paint illustrated Three Kingdoms Main Camps, Watchtowers, and Catapults */
export function paintIllustratedTower(
  ctx: CanvasRenderingContext2D,
  t: TowerEntity,
  h: PaintHelper,
  nowSec: number
): void {
  const sp = h.worldToScreen(t.pos);
  const s = h.scale;
  const isCamp = t.kind === 'player_camp' || t.kind === 'enemy_camp';

  ctx.save();
  if (!t.alive) {
    // Scorched rubble crater
    const rad = (isCamp ? 42 : 20) * s;
    ctx.fillStyle = 'rgba(41, 37, 36, 0.65)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, rad, rad * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#57534e';
    for (let i = 0; i < 5; i++) {
      const a = i * 1.25;
      ctx.fillRect(sp.x + Math.cos(a) * rad * 0.45 - 4 * s, sp.y + Math.sin(a) * rad * 0.3, 8 * s, 5 * s);
    }
    ctx.restore();
    return;
  }

  const shake = t.hitFlash > 0.2 ? (Math.random() - 0.5) * 3.5 * s : 0;
  const recoil = t.fireAnim > 0 ? Math.sin(t.fireAnim * Math.PI) * 2.5 * s : 0;
  const x = sp.x + shake;
  const y = sp.y + shake - recoil * 0.4;

  if (isCamp) {
    const isPlayer = t.team === 'player';

    // Ground aura + drop shadow
    ctx.fillStyle = isPlayer ? 'rgba(22, 163, 74, 0.22)' : 'rgba(185, 28, 28, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6 * s, 54 * s, 44 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(x + 4 * s, y + 26 * s, 44 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone / Palisade base bastion
    ctx.fillStyle = t.hitFlash > 0.35 ? '#fecaca' : isPlayer ? '#a8a29e' : '#78350f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.8, 2.2 * s);
    ctx.beginPath();
    ctx.roundRect(x - 36 * s, y - 10 * s, 72 * s, 38 * s, 6 * s);
    ctx.fill();
    ctx.stroke();

    // Timber log texture or stone brickwork
    ctx.strokeStyle = isPlayer ? 'rgba(68, 64, 60, 0.45)' : 'rgba(28, 25, 23, 0.45)';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    for (let dx = -24; dx <= 24; dx += 12) {
      ctx.beginPath();
      ctx.moveTo(x + dx * s, y - 10 * s);
      ctx.lineTo(x + dx * s, y + 28 * s);
      ctx.stroke();
    }

    // Arched Wooden Fortress Gate
    ctx.fillStyle = '#451a03';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = Math.max(1.2, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(x - 12 * s, y + 28 * s);
    ctx.lineTo(x - 12 * s, y + 10 * s);
    ctx.arc(x, y + 10 * s, 12 * s, Math.PI, 0);
    ctx.lineTo(x + 12 * s, y + 28 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Curved Chinese Pagoda Command Roof!
    const roofMain = t.hitFlash > 0.35 ? '#fca5a5' : isPlayer ? '#15803d' : '#991b1b';
    const roofTrim = isPlayer ? '#facc15' : '#fbbf24';
    ctx.fillStyle = roofMain;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.6, 2.1 * s);
    ctx.beginPath();
    ctx.moveTo(x - 44 * s, y - 6 * s);
    ctx.quadraticCurveTo(x - 24 * s, y - 18 * s, x - 18 * s, y - 30 * s);
    ctx.lineTo(x + 18 * s, y - 30 * s);
    ctx.quadraticCurveTo(x + 24 * s, y - 18 * s, x + 44 * s, y - 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Upturned golden roof ridge & eaves
    ctx.strokeStyle = roofTrim;
    ctx.lineWidth = Math.max(1.6, 2.3 * s);
    ctx.beginPath();
    ctx.moveTo(x - 22 * s, y - 30 * s);
    ctx.lineTo(x + 22 * s, y - 30 * s);
    ctx.stroke();

    // Corner lanterns / braziers
    const glow = 0.65 + Math.sin(nowSec * 9 + (isPlayer ? 0 : 2)) * 0.25;
    ctx.fillStyle = isPlayer ? `rgba(250, 204, 21, ${glow})` : `rgba(249, 115, 22, ${glow})`;
    ctx.beginPath();
    ctx.arc(x - 32 * s, y - 2 * s, 4 * s, 0, Math.PI * 2);
    ctx.arc(x + 32 * s, y - 2 * s, 4 * s, 0, Math.PI * 2);
    ctx.fill();

    // Tall Fluttering War Banner
    const wave = Math.sin(nowSec * 5.2) * 3.5 * s;
    ctx.fillStyle = isPlayer ? '#16a34a' : '#ca8a04';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(x, y - 54 * s);
    ctx.lineTo(x + 30 * s, y - 47 * s + wave);
    ctx.lineTo(x, y - 35 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.8, 2.4 * s);
    ctx.beginPath();
    ctx.moveTo(x, y - 56 * s);
    ctx.lineTo(x, y - 28 * s);
    ctx.stroke();

    // Crisp faction emblem on roof center
    ctx.fillStyle = '#fef9c3';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.font = `900 ${Math.max(11, Math.round(13.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(t.label, x, y - 16 * s);
    ctx.fillText(t.label, x, y - 16 * s);
  } else if (t.kind === 'arrow_tower') {
    const isPlayer = t.team === 'player';

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(x + 3 * s, y + 15 * s, 21 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden stilts / timber base
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, 1.8 * s);
    ctx.fillRect(x - 14 * s, y - 4 * s, 28 * s, 19 * s);
    ctx.strokeRect(x - 14 * s, y - 4 * s, 28 * s, 19 * s);

    // Cross-bracing
    ctx.strokeStyle = '#451a03';
    ctx.beginPath();
    ctx.moveTo(x - 13 * s, y - 3 * s);
    ctx.lineTo(x + 13 * s, y + 14 * s);
    ctx.moveTo(x + 13 * s, y - 3 * s);
    ctx.lineTo(x - 13 * s, y + 14 * s);
    ctx.stroke();

    // Battlement deck
    ctx.fillStyle = t.hitFlash > 0.3 ? '#fed7aa' : '#b45309';
    ctx.strokeStyle = INK;
    ctx.fillRect(x - 18 * s, y - 11 * s, 36 * s, 9 * s);
    ctx.strokeRect(x - 18 * s, y - 11 * s, 36 * s, 9 * s);

    // Roof canopy
    ctx.fillStyle = t.hitFlash > 0.3 ? '#fef08a' : isPlayer ? '#166534' : '#991b1b';
    ctx.beginPath();
    ctx.moveTo(x - 22 * s, y - 10 * s);
    ctx.lineTo(x, y - 27 * s);
    ctx.lineTo(x + 22 * s, y - 10 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Accent trim
    ctx.strokeStyle = isPlayer ? '#4ade80' : '#facc15';
    ctx.lineWidth = Math.max(1.2, 1.8 * s);
    ctx.beginPath();
    ctx.moveTo(x - 20 * s, y - 10 * s);
    ctx.lineTo(x + 20 * s, y - 10 * s);
    ctx.stroke();

    // Mini label
    ctx.fillStyle = '#fef9c3';
    ctx.font = `800 ${Math.max(9, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isPlayer ? '蜀哨' : '箭樓', x, y - 15 * s);
  } else if (t.kind === 'catapult') {
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(x + 3 * s, y + 11 * s, 23 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden wheeled siege chassis
    ctx.fillStyle = t.hitFlash > 0.3 ? '#fecaca' : '#713f12';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, 1.8 * s);
    ctx.beginPath();
    ctx.roundRect(x - 19 * s, y - 9 * s, 38 * s, 20 * s, 4 * s);
    ctx.fill();
    ctx.stroke();

    // 4 Iron-rimmed wooden wheels
    ctx.fillStyle = '#451a03';
    for (const wx of [-13, 13]) {
      for (const wy of [-10, 10]) {
        ctx.beginPath();
        ctx.ellipse(x + wx * s, y + wy * s, 5.5 * s, 3.2 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Animated throwing arm
    const armAngle = -0.35 - (t.fireAnim > 0 ? Math.sin(t.fireAnim * Math.PI) * 1.15 : 0);
    ctx.save();
    ctx.translate(x + 4 * s, y);
    ctx.rotate(armAngle);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = Math.max(3, 4.5 * s);
    ctx.beginPath();
    ctx.moveTo(14 * s, 0);
    ctx.lineTo(-18 * s, -8 * s);
    ctx.stroke();
    // Glowing fire pot when loaded
    if (t.fireAnim <= 0.1) {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(-18 * s, -8 * s, 5.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-19 * s, -9 * s, 2.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.font = `800 ${Math.max(9, Math.round(10 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeText('投石車', x, y + 20 * s);
    ctx.fillText('投石車', x, y + 20 * s);
  }

  // Burning overlay
  if (t.burnTimer > 0) {
    const fl = 0.4 + Math.sin(nowSec * 16) * 0.2;
    ctx.fillStyle = `rgba(249, 115, 22, ${fl})`;
    ctx.beginPath();
    ctx.arc(x, y - 4 * s, (isCamp ? 38 : 20) * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stunned indicator
  if (t.stunTimer > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.font = `800 ${Math.max(10, Math.round(11 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeText('★ 暈眩', x, y - (isCamp ? 60 : 35) * s);
    ctx.fillText('★ 暈眩', x, y - (isCamp ? 60 : 35) * s);
  }

  // Crisp HP bar
  const barW = (isCamp ? 78 : 44) * s;
  const barH = (isCamp ? 7 : 5) * s;
  const barY = y + (isCamp ? 35 : -33) * s;
  ctx.fillStyle = 'rgba(12, 10, 9, 0.8)';
  ctx.beginPath();
  ctx.roundRect(x - barW / 2 - 1, barY - 1, barW + 2, barH + 2, 3);
  ctx.fill();
  const ratio = Math.max(0, t.hp / t.maxHp);
  ctx.fillStyle = t.team === 'player' ? '#22c55e' : '#ef4444';
  ctx.fillRect(x - barW / 2, barY, Math.max(0, barW * ratio), barH);

  ctx.restore();
}

/** Convert world facingAngle into screen-space facing angle (handles Portrait rotation seamlessly!) */
function toScreenAngle(worldAngle: number, isPortrait: boolean): number {
  return isPortrait ? Math.atan2(-Math.cos(worldAngle), Math.sin(worldAngle)) : worldAngle;
}

/** Paint Kingdom Rush style chibi-tactical illustrated Three Kingdoms Soldier or Hero! */
export function paintIllustratedUnit(
  ctx: CanvasRenderingContext2D,
  u: UnitEntity,
  isSelected: boolean,
  h: PaintHelper,
  nowSec: number
): void {
  const def = UNITS[u.kind];
  const sp = h.worldToScreen(u.pos);
  const s = h.scale;
  const r = def.radius * s;
  const screenAng = toScreenAngle(u.facingAngle, h.isPortrait);
  const facingLeft = Math.cos(screenAng) < -0.15;
  const dirX = facingLeft ? -1 : 1;

  // Walk cycle bob & attack lunge
  const walkBob = u.stunTimer > 0 ? 0 : Math.abs(Math.sin(nowSec * (u.kind.includes('cavalry') ? 13 : 8.5) + u.id * 1.7)) * 2.2 * s;
  const attackPunch = u.attackAnim > 0 ? Math.sin(u.attackAnim * Math.PI) : 0;
  const x = sp.x + Math.cos(screenAng) * attackPunch * 4.5 * s;
  const y = sp.y + Math.sin(screenAng) * attackPunch * 4.5 * s - walkBob;

  ctx.save();

  // 1. Tactical Selection Ring / Hero Halo / Haste Ring
  if (isSelected) {
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = Math.max(2, 2.6 * s);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, r + 7 * s + Math.sin(nowSec * 9) * 1.4 * s, (r + 5 * s) * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (u.isHero) {
    const haloCol = u.isEnemy ? 'rgba(239, 68, 68, 0.85)' : 'rgba(250, 204, 21, 0.9)';
    const haloFill = u.isEnemy ? 'rgba(220, 38, 38, 0.22)' : 'rgba(250, 204, 21, 0.2)';
    ctx.fillStyle = haloFill;
    ctx.strokeStyle = haloCol;
    ctx.lineWidth = Math.max(2, 2.5 * s);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 5 * s, r * 1.15, r * 0.66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (u.hasteTimer > 0) {
    ctx.strokeStyle = u.isEnemy ? 'rgba(250, 204, 21, 0.85)' : 'rgba(74, 222, 128, 0.9)';
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 5 * s, r * 1.05, r * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (u.chargeReady && (u.kind === 'cavalry' || u.kind === 'yellow_cavalry')) {
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.82)';
    ctx.lineWidth = Math.max(1.4, 2 * s);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 5 * s, r * 1.18, r * 0.68, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(sp.x + 1.5 * s, sp.y + r * 0.68, r * 0.92, r * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();

  const flash = u.hitFlash > 0.35;

  // 2. Draw Character Artwork by UnitKind
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = Math.max(1.2, 1.6 * s);
  ctx.strokeStyle = INK;

  if (u.kind === 'cavalry' || u.kind === 'yellow_cavalry') {
    const isEnemy = u.kind === 'yellow_cavalry';
    const horseCol = flash ? '#ffffff' : isEnemy ? '#57534e' : '#9a5828';
    const riderCol = flash ? '#ffffff' : isEnemy ? '#a16207' : '#d97706';

    // Warhorse body
    ctx.fillStyle = horseCol;
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, 11.5 * s, 6.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Horse neck & head
    ctx.beginPath();
    ctx.ellipse(dirX * 9.5 * s, -3 * s, 4.8 * s, 3.6 * s, dirX * -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Flowing tail
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = Math.max(1.5, 2.2 * s);
    ctx.beginPath();
    ctx.moveTo(-dirX * 10 * s, 1 * s);
    ctx.lineTo(-dirX * 14.5 * s, 4.5 * s);
    ctx.stroke();

    // Armored Rider torso
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.fillStyle = riderCol;
    ctx.beginPath();
    ctx.roundRect(-4.5 * s, -9.5 * s, 9 * s, 9 * s, 3 * s);
    ctx.fill();
    ctx.stroke();

    // Rider head + helmet or yellow turban
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -12 * s, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isEnemy ? '#facc15' : '#b45309';
    ctx.beginPath();
    ctx.arc(0, -13.5 * s, 4.4 * s, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Raised cavalry lance/saber
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.6, 2.2 * s);
    ctx.beginPath();
    ctx.moveTo(dirX * 3 * s, -6 * s);
    ctx.lineTo(dirX * (13 + attackPunch * 5) * s, (-12 + attackPunch * 6) * s);
    ctx.stroke();
  } else if (u.kind === 'guanyu') {
    // === GUAN YU (Emerald Robes, Long Beard, Green Dragon Crescent Blade) ===
    const robe = flash ? '#ffffff' : '#15803d';
    // Flowing green cloak
    ctx.fillStyle = flash ? '#ffffff' : '#166534';
    ctx.beginPath();
    ctx.moveTo(-dirX * 4 * s, -10 * s);
    ctx.lineTo(-dirX * 16 * s, 10 * s);
    ctx.lineTo(dirX * 6 * s, 10 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tall armored emerald body
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.roundRect(-9.5 * s, -11 * s, 19 * s, 21 * s, 6 * s);
    ctx.fill();
    ctx.stroke();

    // Gold chestplate trim
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-5 * s, -7 * s, 10 * s, 6 * s);

    // Iconic crimson face + flowing black beard
    ctx.fillStyle = '#dc7062';
    ctx.beginPath();
    ctx.arc(0, -16 * s, 7.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(-4 * s, -12 * s);
    ctx.lineTo(4 * s, -12 * s);
    ctx.lineTo(0, -1 * s);
    ctx.closePath();
    ctx.fill();

    // Emerald general cap with gold band
    ctx.fillStyle = '#14532d';
    ctx.beginPath();
    ctx.arc(0, -18.5 * s, 7.8 * s, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.beginPath();
    ctx.moveTo(-7 * s, -18.5 * s);
    ctx.lineTo(7 * s, -18.5 * s);
    ctx.stroke();

    // Green Dragon Crescent Blade (青龍偃月刀)
    ctx.save();
    ctx.translate(dirX * 8 * s, -4 * s);
    ctx.rotate(dirX * (-0.35 + attackPunch * 1.45));
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = Math.max(2, 2.8 * s);
    ctx.beginPath();
    ctx.moveTo(0, 14 * s);
    ctx.lineTo(0, -22 * s);
    ctx.stroke();
    // Crescent blade
    ctx.fillStyle = '#86efac';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(0, -18 * s);
    ctx.quadraticCurveTo(dirX * 11 * s, -22 * s, dirX * 5 * s, -32 * s);
    ctx.quadraticCurveTo(dirX * 2 * s, -24 * s, 0, -25 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (u.kind === 'zhangfei') {
    // === ZHANG FEI (Heavy Obsidian/Crimson Armor, Plume Helmet, Serpent Spear) ===
    const armor = flash ? '#ffffff' : '#451a03';
    // Broad powerful torso
    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.roundRect(-11 * s, -11 * s, 22 * s, 21 * s, 6 * s);
    ctx.fill();
    ctx.stroke();

    // Gold-crimson breastplate & pauldrons
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.arc(-10 * s, -7 * s, 5 * s, 0, Math.PI * 2);
    ctx.arc(10 * s, -7 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-6 * s, -6 * s, 12 * s, 7 * s);

    // Fierce bearded head
    ctx.fillStyle = '#b47b56';
    ctx.beginPath();
    ctx.arc(0, -16 * s, 7.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(0, -12.5 * s, 6.5 * s, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.fill();

    // Helmet + Crimson plume
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.arc(0, -18.5 * s, 7.8 * s, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(0, -26 * s, 3.5 * s, 6 * s, -dirX * 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Serpent Spear (丈八蛇矛)
    ctx.save();
    ctx.translate(dirX * 9 * s, -3 * s);
    ctx.rotate(dirX * (0.25 + attackPunch * 0.8));
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(2, 2.8 * s);
    ctx.beginPath();
    ctx.moveTo(0, 14 * s);
    ctx.lineTo(0, -24 * s);
    ctx.stroke();
    // Wavy serpent blade
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(2.2, 3 * s);
    ctx.beginPath();
    ctx.moveTo(0, -22 * s);
    ctx.quadraticCurveTo(dirX * 4 * s, -26 * s, 0, -29 * s);
    ctx.quadraticCurveTo(-dirX * 3.5 * s, -32 * s, 0, -35 * s);
    ctx.stroke();
    ctx.restore();
  } else if (u.kind === 'dengmao' || u.kind === 'chengyuanzhi') {
    // === ENEMY GENERALS (Deng Mao / Cheng Yuanzhi — Boss Silhouettes) ===
    const isBoss = u.kind === 'chengyuanzhi';
    const bodyCol = flash ? '#ffffff' : isBoss ? '#7f1d1d' : '#991b1b';

    // Spiked dark-gold cloak
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.moveTo(-dirX * 6 * s, -10 * s);
    ctx.lineTo(-dirX * 17 * s, 11 * s);
    ctx.lineTo(dirX * 8 * s, 11 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bulky boss torso
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.roundRect(-10.5 * s, -11 * s, 21 * s, 21 * s, 5 * s);
    ctx.fill();
    ctx.stroke();

    // Golden-yellow chest sash & spiked pauldrons
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(-10.5 * s, -7 * s, 5.2 * s, 0, Math.PI * 2);
    ctx.arc(10.5 * s, -7 * s, 5.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head + Grand Yellow Turban Crown
    ctx.fillStyle = '#d6a276';
    ctx.beginPath();
    ctx.arc(0, -16 * s, 7.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -18.5 * s, 8.2 * s, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Boss Weapon (Giant Battle Axe or Heavy Halberd)
    ctx.save();
    ctx.translate(dirX * 9 * s, -4 * s);
    ctx.rotate(dirX * (-0.3 + attackPunch * 1.4));
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = Math.max(2.2, 3 * s);
    ctx.beginPath();
    ctx.moveTo(0, 14 * s);
    ctx.lineTo(0, -25 * s);
    ctx.stroke();
    ctx.fillStyle = isBoss ? '#fde047' : '#cbd5e1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(0, -17 * s);
    ctx.lineTo(dirX * 11 * s, -22 * s);
    ctx.lineTo(dirX * 9 * s, -30 * s);
    ctx.lineTo(0, -26 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    // === FOOT SOLDIERS (Shield, Spear, Archer, Yellow Turban Infantry & Archer) ===
    const isEnemy = u.isEnemy;
    const bodyFill = flash ? '#ffffff' : def.color;

    // Chibi armored body
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.roundRect(-6.5 * s, -5.5 * s, 13 * s, 12.5 * s, 4 * s);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = '#fcd5a5';
    ctx.beginPath();
    ctx.arc(0, -9.5 * s, 5.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isEnemy) {
      // Iconic Yellow Turban cloth wrap + fluttering knot tails!
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -11.2 * s, 5.5 * s, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(1.5, 2 * s);
      ctx.beginPath();
      ctx.moveTo(-dirX * 4.5 * s, -11 * s);
      ctx.lineTo(-dirX * 9 * s, -8.5 * s);
      ctx.stroke();
    } else {
      // Shu bronze/steel helmet
      ctx.fillStyle = u.kind === 'shield' ? '#166534' : u.kind === 'spear' ? '#1d4ed8' : '#0f766e';
      ctx.beginPath();
      ctx.arc(0, -11.4 * s, 5.5 * s, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-1.2 * s, -17.5 * s, 2.4 * s, 3 * s);
    }

    // Distinct Weapon Silhouette per Soldier Class
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    if (u.kind === 'shield') {
      // Large Emerald-Gold Tower Shield held in front!
      ctx.fillStyle = flash ? '#ffffff' : '#15803d';
      ctx.beginPath();
      ctx.roundRect(dirX * 3.5 * s - 4 * s, -6.5 * s, 8 * s, 14 * s, 3 * s);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(1, 1.4 * s);
      ctx.strokeRect(dirX * 3.5 * s - 2.3 * s, -4.5 * s, 4.6 * s, 10 * s);
    } else if (u.kind === 'spear') {
      // Long gleaming Spear with red silk tassel
      const thrust = attackPunch * 6 * s;
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = Math.max(1.6, 2.1 * s);
      ctx.beginPath();
      ctx.moveTo(-dirX * 4 * s, 2 * s);
      ctx.lineTo(dirX * (14 * s + thrust), -6 * s);
      ctx.stroke();
      // Red tassel
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(dirX * (11 * s + thrust), -4.5 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
      // Steel spearhead
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(dirX * (13 * s + thrust), -5.5 * s);
      ctx.lineTo(dirX * (19 * s + thrust), -8.5 * s);
      ctx.lineTo(dirX * (14.5 * s + thrust), -3 * s);
      ctx.closePath();
      ctx.fill();
    } else if (u.kind === 'archer' || u.kind === 'yellow_archer') {
      // Curved recurve bow held forward
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = Math.max(1.6, 2.1 * s);
      ctx.beginPath();
      ctx.arc(dirX * 5 * s, -2 * s, 7.5 * s, facingLeft ? Math.PI * 0.65 : -Math.PI * 0.35, facingLeft ? Math.PI * 1.35 : Math.PI * 0.35);
      ctx.stroke();
      // Bowstring
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = Math.max(0.8, 1 * s);
      ctx.beginPath();
      ctx.moveTo(dirX * 7.5 * s, -8.5 * s);
      ctx.lineTo(dirX * 7.5 * s, 4.5 * s);
      ctx.stroke();
    } else {
      // Yellow Turban curved broadsword
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = Math.max(1.8, 2.3 * s);
      ctx.beginPath();
      ctx.moveTo(dirX * 5 * s, -1 * s);
      ctx.lineTo(dirX * (12 + attackPunch * 4) * s, (-8 + attackPunch * 7) * s);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 3. Stun badge
  if (u.stunTimer > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.font = `800 ${Math.max(9, Math.round(10 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeText('★暈', x, y - r - 18 * s);
    ctx.fillText('★暈', x, y - r - 18 * s);
  }

  // 4. Clean HP bar
  if (u.isHero || u.hp < u.maxHp) {
    const bw = Math.max(20, r * 2.1);
    const bh = Math.max(3, (u.isHero ? 5 : 3.4) * s);
    const by = y - (u.isHero ? 30 : 19) * s;
    ctx.fillStyle = 'rgba(12, 10, 9, 0.78)';
    ctx.fillRect(x - bw / 2 - 0.5, by - 0.5, bw + 1, bh + 1);
    ctx.fillStyle = u.isEnemy ? (u.isHero ? '#ef4444' : '#facc15') : u.isHero ? '#4ade80' : '#22c55e';
    ctx.fillRect(x - bw / 2, by, Math.max(0, bw * (u.hp / u.maxHp)), bh);
  }

  // 5. Hero Name Banner (super crisp & royal!)
  if (u.isHero) {
    ctx.font = `900 ${Math.max(10, Math.round(11.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ny = y - 39 * s;
    ctx.strokeStyle = 'rgba(12, 10, 9, 0.9)';
    ctx.lineWidth = 3;
    ctx.strokeText(def.name, x, ny);
    ctx.fillStyle = u.isEnemy ? '#fca5a5' : '#fef08a';
    ctx.fillText(def.name, x, ny);
  }

  ctx.restore();
}
