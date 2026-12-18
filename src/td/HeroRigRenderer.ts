import type { HeroInstance, TdHeroKind } from './types';

const INK = '#0a070f';

interface HeroPalette {
  skinLight: string;
  skinMid: string;
  skinDark: string;
  armorSpec: string;
  armorTop: string;
  armorMid: string;
  armorBot: string;
  clothLight: string;
  clothMain: string;
  clothDark: string;
  sashCol: string;
  trimLv1: string;
  trimLv2: string;
  trimLv3: string;
  capeTop: string;
  capeMid: string;
  capeDark: string;
  capeLine: string;
  capeTrim: string;
  bladeLv1: string;
  bladeLv2: string;
  bladeLv3: string;
}

const PALETTES: Record<TdHeroKind, HeroPalette> = {
  guanyu: {
    // Martial Saint: Crimson-flushed face (棗紅面), Emerald brocade war-robe over antique bronze-gold dragon armor
    skinLight: '#e08064',
    skinMid: '#b6523c',
    skinDark: '#74281c',
    armorSpec: '#f6d884',
    armorTop: '#2f8258',
    armorMid: '#195437',
    armorBot: '#0c291b',
    clothLight: '#288a4e',
    clothMain: '#166034',
    clothDark: '#092d17',
    sashCol: '#b85a12',
    trimLv1: '#c69938',
    trimLv2: '#eab308',
    trimLv3: '#fef08a',
    capeTop: '#1c6b3a',
    capeMid: '#104424',
    capeDark: '#061f10',
    capeLine: '#381512',
    capeTrim: '#eab308',
    bladeLv1: '#cbd5e1',
    bladeLv2: '#34d399',
    bladeLv3: '#6ee7b7',
  },
  zhangfei: {
    // Peerless Warrior: Warm weathered bronze skin, Obsidian-iron Ming-guang armor, Blazing crimson war-scarf
    skinLight: '#df9f74',
    skinMid: '#ad704a',
    skinDark: '#693c23',
    armorSpec: '#94a3b8',
    armorTop: '#525f70',
    armorMid: '#2a2c37',
    armorBot: '#13131b',
    clothLight: '#b91c1c',
    clothMain: '#841919',
    clothDark: '#3f0a0a',
    sashCol: '#c22020',
    trimLv1: '#a86e18',
    trimLv2: '#d97706',
    trimLv3: '#fbbf24',
    capeTop: '#a61c1c',
    capeMid: '#6b1111',
    capeDark: '#2e0707',
    capeLine: '#1b1118',
    capeTrim: '#f59e0b',
    bladeLv1: '#cbd5e1',
    bladeLv2: '#fb923c',
    bladeLv3: '#fde047',
  },
  zhaoyun: {
    // Silver Dragon: Gallant complexion, Twilight-lit bright-silver scale armor, Sapphire silk sash & draped ivory cloak
    skinLight: '#e8bc96',
    skinMid: '#c18e68',
    skinDark: '#80553a',
    armorSpec: '#f1f5f9',
    armorTop: '#ccd7e6',
    armorMid: '#7c8fa8',
    armorBot: '#2d3a4e',
    clothLight: '#3b82f6',
    clothMain: '#1e4bb8',
    clothDark: '#122966',
    sashCol: '#2458cc',
    trimLv1: '#94a3b8',
    trimLv2: '#38bdf8',
    trimLv3: '#f6d860',
    capeTop: '#d6dfe9',
    capeMid: '#8b9ab0',
    capeDark: '#3e4a5e',
    capeLine: '#1b3578',
    capeTrim: '#38bdf8',
    bladeLv1: '#dce5f0',
    bladeLv2: '#7dd3fc',
    bladeLv3: '#f0f9ff',
  },
  huangzhong: {
    // Veteran Sharpshooter: Seasoned skin, Burnished imperial bronze-gold & deep crimson lamellar armor
    skinLight: '#deb38d',
    skinMid: '#b2815d',
    skinDark: '#744b31',
    armorSpec: '#fde68a',
    armorTop: '#b86218',
    armorMid: '#783a12',
    armorBot: '#381808',
    clothLight: '#b91c3c',
    clothMain: '#831632',
    clothDark: '#420817',
    sashCol: '#cf7a14',
    trimLv1: '#c48b1a',
    trimLv2: '#eab308',
    trimLv3: '#fef08a',
    capeTop: '#9e1938',
    capeMid: '#630e24',
    capeDark: '#2e0610',
    capeLine: '#421c08',
    capeTrim: '#eab308',
    bladeLv1: '#d97706',
    bladeLv2: '#facc15',
    bladeLv3: '#fef08a',
  },
  machao: {
    // Splendid Ma Chao: Polished ivory-silver & gilded Lion-King armor, deep crimson-gold Western Liang cloak
    skinLight: '#e7ba94',
    skinMid: '#be8b65',
    skinDark: '#7f5438',
    armorSpec: '#fef9c3',
    armorTop: '#dfd8ca',
    armorMid: '#9aa3b0',
    armorBot: '#3c4554',
    clothLight: '#dc2626',
    clothMain: '#9f1a1a',
    clothDark: '#520d0d',
    sashCol: '#c48614',
    trimLv1: '#cf8214',
    trimLv2: '#eab308',
    trimLv3: '#fef08a',
    capeTop: '#b01e1e',
    capeMid: '#6e1010',
    capeDark: '#300707',
    capeLine: '#472d0b',
    capeTrim: '#f6d860',
    bladeLv1: '#d8e1ec',
    bladeLv2: '#facc15',
    bladeLv3: '#fef08a',
  },
  zhuge: {
    // Sleeping Dragon: Serene scholar complexion, Twilight-graded ivory-jade Crane Daoist Robe (八卦鶴氅)
    skinLight: '#e9c1a2',
    skinMid: '#c39575',
    skinDark: '#855d44',
    armorSpec: '#f8fafc',
    armorTop: '#dce2ea',
    armorMid: '#a2aebf',
    armorBot: '#475469',
    clothLight: '#e2e8f0',
    clothMain: '#cbd5e1',
    clothDark: '#64748b',
    sashCol: '#0f6e66',
    trimLv1: '#1e293b',
    trimLv2: '#0284c7',
    trimLv3: '#d9a420',
    capeTop: '#ccd5e0',
    capeMid: '#7d8ba0',
    capeDark: '#364152',
    capeLine: '#153243',
    capeTrim: '#d9a420',
    bladeLv1: '#e6ecf2',
    bladeLv2: '#7dd3fc',
    bladeLv3: '#fde68a',
  },
};

/**
 * AAA v3.6 60 FPS Articulated 2.5D Skeletal Renderer for all 6 Shu Heroes!
 *
 * Built on the exact same 60 FPS multi-joint skeletal foundation & twilight lighting as
 * EnemyRigRenderer, upgraded with high-craft sculpted figurine artistry:
 * - Heroic 5.2-head athletic proportions (commanding & badass, fixed stature Lv.1 -> Lv.3)
 * - Sculpted tapered anatomical/armored polygons (flared greaves, gauntlets, lion knee-guards, war-boots)
 * - Real overlapping scalloped lamellar armor scales (魚鱗甲) & dual-layer beast pauldrons (獸面吞肩)
 * - Two-layer gravity-draped silk brocade capes with inner lining & cloud-gold borders
 * - Sculpted Three Kingdoms faces, multi-strand flowing beards, intricate helms/crowns & masterwork relics
 */
export class HeroRigRenderer {
  /** Draws a sculpted tapered anatomical/armored polygon segment between (x0,y0) and (x1,y1) — ZERO sausage pipes! */
  private static drawTaperedSegment(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    rStart: number,
    rMid: number,
    rEnd: number,
    colLight: string,
    colMid: string,
    colDark: string,
    cuffCol: string | null,
    s: number
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;

    ctx.save();
    // Cylindrical cross-axis gradient for true 3D armor curvature!
    const gx0 = mx - nx * rMid;
    const gy0 = my - ny * rMid;
    const gx1 = mx + nx * rMid;
    const gy1 = my + ny * rMid;
    const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
    g.addColorStop(0, colDark);
    g.addColorStop(0.32, colMid);
    g.addColorStop(0.72, colLight);
    g.addColorStop(1, colMid);

    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(x0 + nx * rStart, y0 + ny * rStart);
    ctx.quadraticCurveTo(mx + nx * rMid * 1.08, my + ny * rMid * 1.08, x1 + nx * rEnd, y1 + ny * rEnd);
    ctx.lineTo(x1 - nx * rEnd, y1 - ny * rEnd);
    ctx.quadraticCurveTo(mx - nx * rMid * 1.04, my - ny * rMid * 1.04, x0 - nx * rStart, y0 - ny * rStart);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp metallic specular highlight ridge along the lit flank
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.34)';
    ctx.lineWidth = Math.max(0.8, 1.05 * s);
    ctx.beginPath();
    ctx.moveTo(x0 + nx * rStart * 0.42, y0 + ny * rStart * 0.42);
    ctx.lineTo(x1 + nx * rEnd * 0.42, y1 + ny * rEnd * 0.42);
    ctx.stroke();

    // Engraved gilded cuff band near wrist/ankle
    if (cuffCol) {
      const cx = x0 + dx * 0.82;
      const cy = y0 + dy * 0.82;
      const cr = rEnd * 1.06;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.moveTo(cx - nx * cr, cy - ny * cr);
      ctx.lineTo(cx + nx * cr, cy + ny * cr);
      ctx.stroke();
      ctx.strokeStyle = cuffCol;
      ctx.lineWidth = 1.35 * s;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Draws a sculpted 2-segment armored leg with flared thigh plate, lion knee-guard, shin greave & upturned Han war-boot */
  private static drawSculptedLeg(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    kx: number,
    ky: number,
    fx: number,
    fy: number,
    isNear: boolean,
    pal: HeroPalette,
    trimCol: string,
    s: number
  ): void {
    const uLight = isNear ? pal.armorTop : pal.armorMid;
    const uMid = isNear ? pal.armorMid : pal.armorBot;
    const uDark = isNear ? pal.armorBot : '#110d17';

    // Individual boot sole contact shadow pressing into stone pedestal!
    ctx.save();
    ctx.fillStyle = 'rgba(4, 2, 8, 0.65)';
    ctx.beginPath();
    ctx.ellipse(fx + 2.2 * s, fy + 1.4 * s, 6.8 * s, 2.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Upper thigh armor (flared near hip, tapering to knee)
    this.drawTaperedSegment(ctx, hx, hy, kx, ky, 4.1 * s, 3.8 * s, 3.0 * s, uLight, uMid, uDark, null, s);
    // Lower shin greave (sculpted calf curve tapering to armored ankle cuff)
    this.drawTaperedSegment(ctx, kx, ky, fx, fy - 1.2 * s, 3.1 * s, 3.4 * s, 2.5 * s, uLight, uMid, uDark, trimCol, s);

    // Sculpted Shield-Shaped Knee-Guard (護膝) with gilded rim
    ctx.save();
    const kg = ctx.createRadialGradient(kx + 1.2 * s, ky - 0.8 * s, 0.4, kx + 0.8 * s, ky, 3.4 * s);
    kg.addColorStop(0, isNear ? '#fef3c7' : trimCol);
    kg.addColorStop(0.55, trimCol);
    kg.addColorStop(1, '#451a03');
    ctx.fillStyle = kg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.moveTo(kx - 1.2 * s, ky - 2.6 * s);
    ctx.lineTo(kx + 3.4 * s, ky - 1.6 * s);
    ctx.lineTo(kx + 2.8 * s, ky + 2.2 * s);
    ctx.lineTo(kx - 1.4 * s, ky + 1.4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Upturned Armored Han War-Boot (雲頭戰靴)
    ctx.save();
    const bg = ctx.createLinearGradient(fx - 3 * s, fy - 3.5 * s, fx + 7 * s, fy + 1.5 * s);
    bg.addColorStop(0, isNear ? pal.armorMid : '#2a2530');
    bg.addColorStop(0.55, '#1d1822');
    bg.addColorStop(1, '#0c0910');
    ctx.fillStyle = bg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35 * s;
    ctx.beginPath();
    ctx.moveTo(fx - 3.2 * s, fy - 2.4 * s);
    ctx.lineTo(fx + 2.6 * s, fy - 2.2 * s);
    ctx.quadraticCurveTo(fx + 6.8 * s, fy - 1.8 * s, fx + 7.2 * s, fy - 0.4 * s); // upturned boot toe
    ctx.quadraticCurveTo(fx + 6.4 * s, fy + 1.4 * s, fx + 1.8 * s, fy + 1.4 * s);
    ctx.lineTo(fx - 3.4 * s, fy + 1.1 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Golden toe-cap trim
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1.0 * s;
    ctx.beginPath();
    ctx.moveTo(fx + 2.8 * s, fy - 1.4 * s);
    ctx.quadraticCurveTo(fx + 5.8 * s, fy - 1.0 * s, fx + 5.6 * s, fy + 0.5 * s);
    ctx.stroke();
    ctx.restore();
  }

  /** Draws a sculpted 2-segment armored arm with vambrace gauntlet & clenched hand */
  private static drawSculptedArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    ex: number,
    ey: number,
    hx: number,
    hy: number,
    isNear: boolean,
    pal: HeroPalette,
    trimCol: string,
    s: number
  ): void {
    const uLight = isNear ? pal.armorTop : pal.armorMid;
    const uMid = isNear ? pal.armorMid : pal.armorBot;
    const uDark = isNear ? pal.armorBot : '#110d17';

    // Upper sleeve / bicep plate
    this.drawTaperedSegment(ctx, sx, sy, ex, ey, 3.2 * s, 3.1 * s, 2.5 * s, uLight, uMid, uDark, null, s);
    // Forearm armored vambrace (護臂) with gilded wrist cuff
    this.drawTaperedSegment(ctx, ex, ey, hx, hy, 2.7 * s, 2.9 * s, 2.1 * s, uLight, uMid, uDark, trimCol, s);

    // Sculpted elbow guard stud
    ctx.save();
    ctx.fillStyle = trimCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.05 * s;
    ctx.beginPath();
    ctx.arc(ex, ey, 2.1 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Clenched armored fist / hand
    const fg = ctx.createRadialGradient(hx + 0.8 * s, hy - 0.8 * s, 0.3, hx, hy, 3.2 * s);
    fg.addColorStop(0, pal.skinLight);
    fg.addColorStop(0.65, pal.skinMid);
    fg.addColorStop(1, pal.skinDark);
    ctx.fillStyle = fg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 2.8 * s, 2.4 * s, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** Sculpted multi-segment fluttering ribbon or helmet plume */
  private static drawPlumeOrRibbon(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    len: number,
    wStart: number,
    wEnd: number,
    colTop: string,
    colBot: string,
    trimCol: string | null,
    wavePhase: number,
    droop: number,
    s: number
  ): void {
    const x1 = ax - len * 0.45;
    const y1 = ay + len * droop * 0.42 + Math.sin(wavePhase) * len * 0.12;
    const x2 = ax - len;
    const y2 = ay + len * droop + Math.sin(wavePhase - 1.35) * len * 0.2;

    ctx.save();
    const g = ctx.createLinearGradient(ax, ay - wStart, x2, y2 + wEnd);
    g.addColorStop(0, colTop);
    g.addColorStop(0.65, colBot);
    g.addColorStop(1, '#100c16');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay - wStart * 0.5);
    ctx.quadraticCurveTo(x1, y1 - (wStart + wEnd) * 0.26, x2, y2 - wEnd * 0.44);
    ctx.lineTo(x2 - wEnd * 0.3, y2 + wEnd * 0.05);
    ctx.lineTo(x2 + wEnd * 0.1, y2 + wEnd * 0.48);
    ctx.quadraticCurveTo(x1, y1 + (wStart + wEnd) * 0.26, ax, ay + wStart * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (trimCol) {
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(ax - 1 * s, ay + wStart * 0.3);
      ctx.quadraticCurveTo(x1, y1 + (wStart + wEnd) * 0.18, x2 + wEnd * 0.04, y2 + wEnd * 0.36);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Two-layer gravity-draped silk brocade war-cape with inner lining, 3D folds & cloud-gold embroidered border */
  private static drawBrocadeCape(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    capeDrop: number,
    billow: number,
    pal: HeroPalette,
    level: 1 | 2 | 3,
    wavePhase: number,
    s: number
  ): void {
    const breeze = Math.sin(wavePhase) * 2.4 * s + billow * 10.5 * s;
    const ripple = Math.cos(wavePhase * 1.15) * 1.7 * s;

    const topBackX = ax - 4.2 * s;
    const topFrontX = ax + 8.2 * s;
    const hemBackX = ax - 16.5 * s - breeze;
    const hemMidX = ax - 7.8 * s - breeze * 0.62;
    const hemFrontX = ax + 3.2 * s - breeze * 0.22;
    const hemY = ay + capeDrop;

    ctx.save();
    // 1) Inner darker cloak lining peeking slightly lower on the front-inner curve for real 3D thickness!
    ctx.fillStyle = pal.capeLine;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35 * s;
    ctx.beginPath();
    ctx.moveTo(ax + 1 * s, ay + 2 * s);
    ctx.lineTo(hemBackX + 5 * s, hemY + 2.2 * s);
    ctx.quadraticCurveTo(hemFrontX + 2.5 * s, hemY + 3.6 * s, hemFrontX + 4.5 * s, hemY - 2 * s);
    ctx.lineTo(topFrontX + 1.5 * s, ay + 3 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2) Outer richly shaded brocade mantle with 3 vertical sculpted folds
    const g = ctx.createLinearGradient(topBackX - 4 * s, ay, hemBackX + 4 * s, hemY);
    g.addColorStop(0, pal.capeTop);
    g.addColorStop(0.45, pal.capeMid);
    g.addColorStop(0.85, pal.capeDark);
    g.addColorStop(1, '#0d0914');

    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.55 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(topBackX, ay);
    ctx.quadraticCurveTo(topBackX - 8.5 * s - breeze * 0.36, ay + capeDrop * 0.48, hemBackX, hemY - 2.8 * s + ripple);
    ctx.quadraticCurveTo(hemMidX - 2.4 * s, hemY + 3.2 * s - ripple * 0.6, hemMidX + 0.8 * s, hemY + 0.4 * s);
    ctx.quadraticCurveTo(hemFrontX - 1.2 * s, hemY + 2.6 * s + ripple * 0.5, hemFrontX, hemY - 1.6 * s);
    ctx.quadraticCurveTo(topFrontX - 2.2 * s, ay + capeDrop * 0.5, topFrontX, ay + 1.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Deep fold shadow troughs
    ctx.strokeStyle = 'rgba(7, 4, 14, 0.52)';
    ctx.lineWidth = 1.35 * s;
    ctx.beginPath();
    ctx.moveTo(ax - 1.2 * s, ay + 2.5 * s);
    ctx.quadraticCurveTo(ax - 7.8 * s - breeze * 0.3, ay + capeDrop * 0.52, hemMidX, hemY + 0.2 * s);
    ctx.moveTo(ax + 3.8 * s, ay + 3.5 * s);
    ctx.quadraticCurveTo(ax - 1.6 * s - breeze * 0.14, ay + capeDrop * 0.54, hemFrontX - 2.2 * s, hemY - 0.8 * s);
    ctx.stroke();

    // Warm twilight top-left cloth rim sheen + subtle warm pedestal bounce along lower hem
    ctx.strokeStyle = 'rgba(255, 236, 198, 0.28)';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(topBackX - 0.5 * s, ay + 2 * s);
    ctx.quadraticCurveTo(topBackX - 7.2 * s - breeze * 0.34, ay + capeDrop * 0.48, hemBackX + 1.6 * s, hemY - 3.8 * s + ripple);
    ctx.stroke();

    // Ornate embroidered golden brocade border on Lv.2 & Lv.3!
    if (level >= 2) {
      ctx.strokeStyle = pal.capeTrim;
      ctx.lineWidth = (level === 3 ? 1.85 : 1.35) * s;
      ctx.beginPath();
      ctx.moveTo(hemBackX + 1.4 * s, hemY - 4.2 * s + ripple);
      ctx.quadraticCurveTo(hemMidX - 2.2 * s, hemY + 1.2 * s - ripple * 0.6, hemMidX + 0.8 * s, hemY - 1.3 * s);
      ctx.quadraticCurveTo(hemFrontX - 1.2 * s, hemY + 0.8 * s + ripple * 0.5, hemFrontX - 0.8 * s, hemY - 3.0 * s);
      ctx.stroke();

      if (level === 3) {
        // Secondary fine gold filigree piping inside border
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 0.75 * s;
        ctx.setLineDash([2.5 * s, 2.2 * s]);
        ctx.beginPath();
        ctx.moveTo(hemBackX + 2.6 * s, hemY - 6.6 * s + ripple);
        ctx.quadraticCurveTo(hemMidX - 1.6 * s, hemY - 1.2 * s - ripple * 0.6, hemFrontX - 1.2 * s, hemY - 5.2 * s);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  /** Draws Lv.3 Sovereign Back Regalia: 4 curved General Back-Banners (四面護背靠旗) or Floating Celestial Ribbons (無雙飄帶) */
  private static drawLv3BackRegalia(
    ctx: CanvasRenderingContext2D,
    kind: TdHeroKind,
    hipY: number,
    torsoH: number,
    pal: HeroPalette,
    wavePhase: number,
    s: number
  ): void {
    const sy = hipY - torsoH * 0.84;
    if (kind === 'zhangfei' || kind === 'huangzhong') {
      // Classic Three Kingdoms 3-banner curved general war-pennant fan (護背靠旗)!
      const angles = [-2.55, -2.18, -1.82];
      for (let i = 0; i < angles.length; i++) {
        const ang = angles[i] + Math.sin(wavePhase + i * 0.7) * 0.04;
        const poleLen = (30 - i * 2.2) * s;
        const bx = -4 * s;
        const by = sy + 2 * s;
        const tx = bx + Math.cos(ang) * poleLen;
        const ty = by + Math.sin(ang) * poleLen;

        ctx.save();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.0 * s;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.strokeStyle = '#d9a420';
        ctx.lineWidth = 1.4 * s;
        ctx.stroke();

        // Embroidered triangular war-flag with golden zigzag fringe
        const flutter = Math.sin(wavePhase * 1.25 + i * 1.3) * 3.0 * s;
        const fg = ctx.createLinearGradient(tx, ty, tx - 11 * s, ty + 6 * s);
        fg.addColorStop(0, pal.capeTop);
        fg.addColorStop(1, pal.capeDark);
        ctx.fillStyle = fg;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.15 * s;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - 11.5 * s, ty + 2.8 * s + flutter);
        ctx.lineTo(bx + (tx - bx) * 0.5, by + (ty - by) * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = pal.trimLv3;
        ctx.lineWidth = 1.0 * s;
        ctx.stroke();

        // Golden finial spear-bud
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(tx, ty, 2.0 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      // Twin arching sovereign celestial silk ribbons (無雙神韻飄帶) framing hero shoulders!
      const ribOuter =
        kind === 'guanyu'
          ? '#10b981'
          : kind === 'zhaoyun'
            ? '#38bdf8'
            : kind === 'machao'
              ? '#f59e0b'
              : '#c084fc';
      const ribInner = kind === 'zhuge' ? '#fef08a' : '#fef9c3';
      ctx.save();
      for (const side of [-1, 1]) {
        const sx = side * 5.5 * s;
        const c1x = side * 20 * s + Math.sin(wavePhase + side) * 3.2 * s;
        const c1y = sy - 18 * s + Math.cos(wavePhase * 0.85) * 2.5 * s;
        const ex = -11 * s + side * 15 * s + Math.sin(wavePhase - 1.2) * 4 * s;
        const ey = sy + 18 * s + Math.sin(wavePhase + 0.6) * 3 * s;

        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.4 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(c1x, c1y, ex, ey);
        ctx.stroke();

        ctx.strokeStyle = ribOuter;
        ctx.lineWidth = 2.3 * s;
        ctx.stroke();

        ctx.strokeStyle = ribInner;
        ctx.lineWidth = 0.85 * s;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** Draws a sculpted multi-layered Beast-Head Shoulder Pauldron (獸面吞肩) */
  private static drawBeastPauldron(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    rx: number,
    ry: number,
    rot: number,
    isNear: boolean,
    level: 1 | 2 | 3,
    pal: HeroPalette,
    trimCol: string,
    s: number
  ): void {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);

    // Lower overlapping lamellar shoulder-skirt plate
    ctx.fillStyle = isNear ? pal.armorMid : pal.armorBot;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35 * s;
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.45, rx * 0.92, ry * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (level >= 2) {
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.0 * s;
      ctx.beginPath();
      ctx.arc(0, ry * 0.45, rx * 0.72, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }

    // Main domed sculpted shoulder-cap with anisotropic metallic highlight
    const pg = ctx.createLinearGradient(-rx, -ry, rx * 0.8, ry);
    pg.addColorStop(0, isNear ? pal.armorSpec : pal.armorTop);
    pg.addColorStop(0.35, level >= 2 && isNear ? trimCol : pal.armorTop);
    pg.addColorStop(0.75, pal.armorMid);
    pg.addColorStop(1, pal.armorBot);

    ctx.fillStyle = pg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sculpted Beast-Face relief boss & gold filigree rim
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.68, 0.15, Math.PI - 0.15);
    ctx.stroke();

    if (isNear && level >= 2) {
      // Sculpted beast-eyes / ridge motif on pauldron dome
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-rx * 0.22, -ry * 0.08, 1.05 * s, 0, Math.PI * 2);
      ctx.arc(rx * 0.22, -ry * 0.08, 1.05 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lv.3 flared sovereign dragon/lion wing-fin crowning the shoulder!
    if (level === 3) {
      ctx.fillStyle = trimCol;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.8, -ry * 0.25);
      ctx.lineTo(-rx * 1.28, -ry * 1.25);
      ctx.lineTo(-rx * 0.15, -ry * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Draws authentic overlapping scalloped Han fish-scale lamellar armor rows (魚鱗甲) */
  private static drawLamellarScales(
    ctx: CanvasRenderingContext2D,
    w: number,
    topY: number,
    botY: number,
    rows: number,
    cols: number,
    trimCol: string,
    isGoldTrim: boolean,
    s: number
  ): void {
    ctx.save();
    const rowH = (botY - topY) / rows;
    for (let r = 0; r < rows; r++) {
      const y = topY + (r + 0.7) * rowH;
      const rowW = w * (0.94 - (r / rows) * 0.14);
      const cellW = rowW / cols;
      const offset = (r % 2) * (cellW * 0.35);

      ctx.strokeStyle = 'rgba(10, 7, 15, 0.56)';
      ctx.lineWidth = 0.9 * s;
      for (let c = 0; c < cols; c++) {
        const cx = -rowW * 0.5 + (c + 0.5) * cellW + offset * 0.3;
        ctx.beginPath();
        ctx.arc(cx, y, cellW * 0.54, 0.12, Math.PI - 0.12);
        ctx.stroke();
      }
      // Subtle specular gold/steel glint along alternate rows
      if (r % 2 === 0) {
        ctx.strokeStyle = isGoldTrim ? `${trimCol}88` : 'rgba(255, 246, 218, 0.28)';
        ctx.lineWidth = 0.8 * s;
        ctx.beginPath();
        ctx.moveTo(-rowW * 0.44, y - rowH * 0.25);
        ctx.lineTo(rowW * 0.44, y - rowH * 0.25);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Sculpted 2.5D V-Tapered Three Kingdoms Hero Torso (Fish-Scale Ming-Guang Armor or Zhuge Crane Daoist Robe) */
  private static drawHeroTorso(
    ctx: CanvasRenderingContext2D,
    kind: TdHeroKind,
    level: 1 | 2 | 3,
    w: number,
    h: number,
    pal: HeroPalette,
    trimCol: string,
    wavePhase: number,
    s: number
  ): void {
    // Armored high neck collar / silk gorget (護頸) connecting torso & head cleanly!
    ctx.save();
    ctx.fillStyle = kind === 'zhuge' ? pal.armorTop : pal.clothDark;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.roundRect(-4.2 * s, -h - 3.6 * s, 8.8 * s, 5.2 * s, 2 * s);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1.05 * s;
    ctx.beginPath();
    ctx.moveTo(-3.6 * s, -h - 1.6 * s);
    ctx.lineTo(4.0 * s, -h - 1.6 * s);
    ctx.stroke();
    ctx.restore();

    if (kind === 'zhuge') {
      // Regal multi-layered Crane Daoist Robe (八卦鶴氅) with draped silk folds, Bagua medallion & Cloud Mantle!
      const hemWave = Math.sin(wavePhase * 0.65) * 1.3 * s;

      // 1) Inner ivory pleated silk under-robe
      const rg = ctx.createLinearGradient(-w * 0.68, -h, w * 0.68, 19 * s);
      rg.addColorStop(0, pal.armorSpec);
      rg.addColorStop(0.42, pal.armorTop);
      rg.addColorStop(0.78, pal.armorMid);
      rg.addColorStop(1, pal.armorBot);

      ctx.fillStyle = rg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.55 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.56, -h * 0.94);
      ctx.quadraticCurveTo(0, -h * 1.05, w * 0.56, -h * 0.94);
      ctx.lineTo(w * 0.74 + hemWave, 18.5 * s);
      ctx.quadraticCurveTo(0, 21.5 * s, -w * 0.8 + hemWave, 18.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 2) Sculpted layered outer open Crane Vest panels (鶴氅對襟) with dark-ink / gold trim!
      ctx.strokeStyle = 'rgba(25, 35, 52, 0.38)';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.28, -h * 0.16);
      ctx.quadraticCurveTo(-w * 0.36 + hemWave * 0.5, 8 * s, -w * 0.44 + hemWave, 18 * s);
      ctx.moveTo(w * 0.24, -h * 0.16);
      ctx.quadraticCurveTo(w * 0.32 + hemWave * 0.5, 8 * s, w * 0.38 + hemWave, 18 * s);
      ctx.stroke();

      // Iconic embroidered Taiji / Bagua emblem on lower front silk panel!
      const bx = 0.5 * s + hemWave * 0.45;
      const by = 8.5 * s;
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = level >= 2 ? '#eab308' : '#334155';
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.arc(bx, by, 4.0 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(bx, by, 3.6 * s, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(bx, by - 1.8 * s, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(bx, by + 1.8 * s, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Robe wide embroidered lower border (ink Lv.1 -> azure Lv.2 -> imperial gold Lv.3)
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = (level === 3 ? 2.5 : 1.9) * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.74 + hemWave, 15.8 * s);
      ctx.quadraticCurveTo(0, 18.8 * s, w * 0.68 + hemWave, 15.8 * s);
      ctx.stroke();

      // Crossed Han-style Y-lapel silk collar
      ctx.strokeStyle = level >= 2 ? '#d9a420' : '#1e293b';
      ctx.lineWidth = 2.2 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.36, -h * 0.96);
      ctx.lineTo(w * 0.14, -h * 0.34);
      ctx.moveTo(w * 0.34, -h * 0.96);
      ctx.lineTo(-w * 0.04, -h * 0.56);
      ctx.stroke();

      // Ornate Cloud Shoulder Mantle (八卦雲肩) on Lv.2 & Lv.3!
      if (level >= 2) {
        const mg = ctx.createLinearGradient(-w * 0.65, -h, w * 0.55, -h * 0.52);
        mg.addColorStop(0, level === 3 ? '#fef08a' : '#bae6fd');
        mg.addColorStop(0.5, level === 3 ? '#0f766e' : '#0369a1');
        mg.addColorStop(1, '#1e1b4b');
        ctx.fillStyle = mg;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.35 * s;
        ctx.beginPath();
        ctx.moveTo(-w * 0.68, -h * 0.88);
        ctx.quadraticCurveTo(0, -h * 1.04, w * 0.68, -h * 0.88);
        ctx.lineTo(w * 0.62, -h * 0.6);
        ctx.quadraticCurveTo(w * 0.25, -h * 0.48, 0, -h * 0.58);
        ctx.quadraticCurveTo(-w * 0.25, -h * 0.48, -w * 0.64, -h * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.05 * s;
        ctx.stroke();
      }

      // Jade-Gold Scholar Waist Belt + Twin Hanging Jade Tassels (雙玉佩)
      ctx.fillStyle = pal.sashCol;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.roundRect(-w * 0.53, -h * 0.32, w * 1.06, h * 0.16, 2 * s);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(w * 0.08, -h * 0.24, 3.1 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = level === 3 ? '#fde047' : '#2dd4bf';
      ctx.lineWidth = 1.7 * s;
      ctx.beginPath();
      ctx.moveTo(w * 0.08, -h * 0.14);
      ctx.quadraticCurveTo(w * 0.14 + hemWave * 0.6, 2 * s, w * 0.08 + hemWave, 10.5 * s);
      ctx.stroke();
      return;
    }

    // --- WARRIOR ARMOR TORSO (Guan Yu, Zhang Fei, Zhao Yun, Huang Zhong, Ma Chao) ---
    // 1) Far-Side Sculpted Beast Pauldron (adds tremendous 3D shoulder breadth!)
    this.drawBeastPauldron(
      ctx,
      w * 0.46,
      -h * 0.86,
      w * 0.34,
      h * 0.22,
      0.24,
      false,
      level,
      pal,
      trimCol,
      s
    );

    // 2) Layered Armored Hip Faulds / Tassets (胯甲戰裙) with scalloped lamellar trim!
    const tg = ctx.createLinearGradient(-w * 0.55, -h * 0.24, w * 0.55, 9 * s);
    tg.addColorStop(0, pal.armorTop);
    tg.addColorStop(0.5, pal.armorMid);
    tg.addColorStop(1, pal.armorBot);

    ctx.fillStyle = tg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.52, -h * 0.25);
    ctx.lineTo(w * 0.55, -h * 0.25);
    ctx.lineTo(w * 0.72, 7.2 * s);
    ctx.lineTo(w * 0.22, 8.2 * s);
    ctx.lineTo(0, 3.8 * s);
    ctx.lineTo(-w * 0.24, 8.2 * s);
    ctx.lineTo(-w * 0.68, 7.2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fine scalloped scales on tasset plates
    this.drawLamellarScales(ctx, w * 1.15, -h * 0.16, 6.2 * s, 2, 4, trimCol, level >= 2, s);

    if (level >= 2) {
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.64, 5.8 * s);
      ctx.lineTo(-w * 0.24, 6.8 * s);
      ctx.moveTo(w * 0.22, 6.8 * s);
      ctx.lineTo(w * 0.67, 5.8 * s);
      ctx.stroke();
    }

    // 3) Embroidered Central Brocade War-Apron (錦繡戰袍前擺) + Fluttering Side Waist Sash!
    const flapWave = Math.sin(wavePhase * 0.75) * 1.5 * s;
    const fg = ctx.createLinearGradient(0, -h * 0.2, 0, 13 * s);
    fg.addColorStop(0, pal.clothLight);
    fg.addColorStop(0.45, pal.clothMain);
    fg.addColorStop(1, pal.clothDark);
    ctx.fillStyle = fg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.23, -h * 0.2);
    ctx.lineTo(w * 0.25, -h * 0.2);
    ctx.lineTo(w * 0.22 + flapWave, 11.8 * s);
    ctx.lineTo(0 + flapWave * 0.8, 14.2 * s);
    ctx.lineTo(-w * 0.24 + flapWave, 11.8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Embroidered chevron hem on apron
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.17 + flapWave * 0.8, 9.8 * s);
    ctx.lineTo(0 + flapWave * 0.8, 12.0 * s);
    ctx.lineTo(w * 0.17 + flapWave * 0.8, 9.8 * s);
    ctx.stroke();

    // 4) Sculpted Heroic V-Tapered Breastplate / Ming-Guang Cuirass (魚鱗明光鎧)
    const cg = ctx.createLinearGradient(-w * 0.6, -h, w * 0.6, -h * 0.12);
    cg.addColorStop(0, pal.armorSpec);
    cg.addColorStop(0.28, pal.armorTop);
    cg.addColorStop(0.68, pal.armorMid);
    cg.addColorStop(1, pal.armorBot);

    ctx.fillStyle = cg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.62, -h * 0.94);
    ctx.quadraticCurveTo(0, -h * 1.07, w * 0.62, -h * 0.94);
    ctx.lineTo(w * 0.45, -h * 0.18);
    ctx.lineTo(-w * 0.45, -h * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Real overlapping fish-scale lamellar rows across cuirass!
    this.drawLamellarScales(ctx, w * 0.96, -h * 0.88, -h * 0.3, 4, 4, trimCol, level >= 2, s);

    // Guan Yu iconic emerald brocade war-robe draped diagonally across left chest!
    if (kind === 'guanyu') {
      const robeg = ctx.createLinearGradient(-w * 0.55, -h, w * 0.35, -h * 0.2);
      robeg.addColorStop(0, '#2ea45b');
      robeg.addColorStop(0.5, '#156c35');
      robeg.addColorStop(1, '#072a14');
      ctx.fillStyle = robeg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.35 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.6, -h * 0.92);
      ctx.lineTo(w * 0.18, -h * 0.97);
      ctx.lineTo(-w * 0.08, -h * 0.2);
      ctx.lineTo(-w * 0.46, -h * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(w * 0.15, -h * 0.95);
      ctx.lineTo(-w * 0.08, -h * 0.2);
      ctx.stroke();
    }

    // Gilded Ming-Guang Chest Mirror Medallion (護心寶鏡) + collar clasp chains
    const mx = w * 0.09;
    const my = -h * 0.64;
    const mr = (level === 3 ? 4.8 : level === 2 ? 4.2 : 3.4) * s;
    const mg = ctx.createRadialGradient(mx - 1 * s, my - 1 * s, 0.4, mx, my, mr * 1.15);
    mg.addColorStop(0, '#fefce8');
    mg.addColorStop(0.5, trimCol);
    mg.addColorStop(1, '#582406');
    ctx.fillStyle = mg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Diagonal leather-gold armor cross-straps framing the chest mirror
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.4, -h * 0.92);
    ctx.lineTo(mx - mr * 0.6, my - mr * 0.4);
    ctx.moveTo(w * 0.42, -h * 0.92);
    ctx.lineTo(mx + mr * 0.6, my - mr * 0.4);
    ctx.stroke();

    // 5) Sculpted Silk Waist Sash + Ornate Beast-Head Gilded Belt Buckle (獅首/龍首吞口帶扣)
    ctx.fillStyle = pal.sashCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35 * s;
    ctx.beginPath();
    ctx.roundRect(-w * 0.52, -h * 0.31, w * 1.04, h * 0.18, 2.2 * s);
    ctx.fill();
    ctx.stroke();

    const bg = ctx.createRadialGradient(w * 0.08, -h * 0.24, 0.5, w * 0.08, -h * 0.21, 4.6 * s);
    bg.addColorStop(0, '#fef9c3');
    bg.addColorStop(0.55, trimCol);
    bg.addColorStop(1, '#451a03');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, -h * 0.36);
    ctx.lineTo(w * 0.28, -h * 0.22);
    ctx.lineTo(w * 0.08, -h * 0.06);
    ctx.lineTo(-w * 0.12, -h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 6) Near-Side Sculpted Beast-Head Shoulder Pauldron (獸面吞肩)
    this.drawBeastPauldron(
      ctx,
      -w * 0.34,
      -h * 0.85,
      (level >= 2 ? w * 0.48 : w * 0.42),
      (level >= 2 ? h * 0.27 : h * 0.23),
      -0.22,
      true,
      level,
      pal,
      trimCol,
      s
    );
  }

  /** Draws each Hero's sculpted 2.5D Three Kingdoms Face, Multi-Strand Beard, Intricate Helm/Crown & Plumes! */
  private static drawHeroHead(
    ctx: CanvasRenderingContext2D,
    kind: TdHeroKind,
    level: 1 | 2 | 3,
    pal: HeroPalette,
    trimCol: string,
    wavePhase: number,
    s: number
  ): void {
    // Sleeker heroic head proportion (7.3 vs old 8.4) -> taller, sharper, far more imposing figurine!
    const r = 7.35 * s;
    ctx.save();

    // Behind-head plumes, horsehair crests, pheasant feathers & silk headband ribbons
    if (kind === 'guanyu') {
      this.drawPlumeOrRibbon(ctx, -r * 0.72, -r * 0.36, 17 * s, 3.6 * s, 1.4 * s, '#1c7c44', '#082c16', trimCol, wavePhase, 0.22, s);
      this.drawPlumeOrRibbon(ctx, -r * 0.65, -r * 0.08, 12 * s, 2.5 * s, 1.0 * s, '#14532d', '#062010', null, wavePhase + 1.1, 0.38, s);
    } else if (kind === 'zhaoyun') {
      const pLen = (level === 3 ? 28 : level === 2 ? 23 : 19) * s;
      this.drawPlumeOrRibbon(ctx, -r * 0.22, -r * 1.18, pLen, 5.2 * s, 1.5 * s, '#e8eef5', '#7e8fa6', level >= 2 ? '#38bdf8' : null, wavePhase * 1.15, 0.22, s);
      if (level === 3) {
        this.drawPlumeOrRibbon(ctx, -r * 0.38, -r * 0.95, 22 * s, 3.6 * s, 1.2 * s, '#bae6fd', '#2563eb', '#fef08a', wavePhase * 1.15 + 0.9, 0.35, s);
      }
    } else if (kind === 'huangzhong') {
      this.drawPlumeOrRibbon(ctx, -r * 0.22, -r * 1.18, (level === 3 ? 24 : 18) * s, 4.8 * s, 1.4 * s, '#be123c', '#4c0519', '#facc15', wavePhase * 1.05, 0.25, s);
    } else if (kind === 'zhuge') {
      this.drawPlumeOrRibbon(ctx, -r * 0.62, -r * 0.25, 19 * s, 3.0 * s, 1.2 * s, '#273244', '#0f172a', trimCol, wavePhase * 0.85, 0.48, s);
      this.drawPlumeOrRibbon(ctx, -r * 0.56, r * 0.08, 15 * s, 2.2 * s, 0.9 * s, '#334155', '#0f172a', null, wavePhase * 0.85 + 1.1, 0.58, s);
    } else if (kind === 'machao') {
      // Iconic twin long sweeping golden-red pheasant tail feathers (雙雉雞翎) with iridescent eyespots!
      for (const side of [-1, 1]) {
        const sway = Math.sin(wavePhase * 1.1 + side * 0.85) * 4.5 * s;
        const len = (level === 3 ? 38 : 31) * s;
        const tipX = -len + sway * 0.9;
        const tipY = -r * 1.35 + sway * 1.1;
        ctx.save();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.0 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * r * 0.22, -r * 1.08);
        ctx.bezierCurveTo(
          side * r * 1.35 - 5 * s,
          -r * 2.55,
          -len * 0.52 + side * 6 * s,
          -r * 2.85 + sway,
          tipX,
          tipY
        );
        ctx.stroke();
        ctx.strokeStyle = level === 3 ? '#fef08a' : '#f59e0b';
        ctx.lineWidth = 2.0 * s;
        ctx.stroke();
        ctx.strokeStyle = '#991b1b';
        ctx.setLineDash([2.4 * s, 3.2 * s]);
        ctx.lineWidth = 1.5 * s;
        ctx.stroke();
        ctx.setLineDash([]);
        // Iridescent golden pheasant feather tip eyespot (翎眼)
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.0 * s;
        ctx.beginPath();
        ctx.ellipse(tipX, tipY, 2.4 * s, 1.5 * s, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 1) Sculpted Heroic Face with Chiseled Jawline, Cheekbone Highlight & Cool Under-Jaw Shadow
    const fg = ctx.createRadialGradient(r * 0.34, -r * 0.24, 0.8, -r * 0.1, r * 0.14, r * 1.25);
    fg.addColorStop(0, pal.skinLight);
    fg.addColorStop(0.56, pal.skinMid);
    fg.addColorStop(1, pal.skinDark);
    ctx.fillStyle = fg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, -r * 0.24);
    ctx.quadraticCurveTo(-r * 0.96, -r * 1.06, 0, -r * 1.04);
    ctx.quadraticCurveTo(r * 0.95, -r * 1.04, r * 0.95, -r * 0.14);
    ctx.quadraticCurveTo(r * 0.92, r * 0.62, r * 0.34, r * 1.04); // chiseled heroic chin
    ctx.quadraticCurveTo(-r * 0.34, r * 1.02, -r * 0.82, r * 0.46); // sculpted jaw angle
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted nose bridge highlight + nostril shadow + hair sideburn lock (鬢角)
    ctx.strokeStyle = 'rgba(65, 32, 18, 0.42)';
    ctx.lineWidth = 1.0 * s;
    ctx.beginPath();
    ctx.moveTo(r * 0.48, -r * 0.16);
    ctx.lineTo(r * 0.55, r * 0.2);
    ctx.lineTo(r * 0.4, r * 0.26);
    ctx.stroke();

    ctx.fillStyle = kind === 'huangzhong' ? '#cbd5e1' : '#19141d';
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -r * 0.22);
    ctx.lineTo(-r * 0.52, -r * 0.22);
    ctx.lineTo(-r * 0.5, r * 0.4);
    ctx.lineTo(-r * 0.82, r * 0.26);
    ctx.closePath();
    ctx.fill();

    // 2) Expressive Three Kingdoms Warrior Eyes & Sculpted Eyebrows
    if (kind === 'guanyu') {
      // Iconic sweeping Phoenix Eyes (丹鳳眼) + Silkworm Brows (臥蠶眉)
      ctx.strokeStyle = '#140b0e';
      ctx.lineWidth = 1.6 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.08, -r * 0.08);
      ctx.quadraticCurveTo(r * 0.28, -r * 0.22, r * 0.45, -r * 0.15);
      ctx.moveTo(r * 0.56, -r * 0.15);
      ctx.quadraticCurveTo(r * 0.72, -r * 0.22, r * 0.86, -r * 0.08);
      ctx.stroke();
      ctx.lineWidth = 1.85 * s;
      ctx.beginPath();
      ctx.moveTo(r * 0.02, -r * 0.34);
      ctx.quadraticCurveTo(r * 0.26, -r * 0.45, r * 0.46, -r * 0.28);
      ctx.moveTo(r * 0.54, -r * 0.28);
      ctx.quadraticCurveTo(r * 0.72, -r * 0.45, r * 0.9, -r * 0.35);
      ctx.stroke();
    } else if (kind === 'zhuge') {
      // Serene wise almond eyes with catchlight + refined scholar brows
      for (const ex of [r * 0.26, r * 0.68]) {
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.ellipse(ex, -r * 0.12, 1.5 * s, 0.8 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex + 0.28 * s, -r * 0.12, 0.76 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.25 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.06, -r * 0.32);
      ctx.quadraticCurveTo(r * 0.26, -r * 0.4, r * 0.44, -r * 0.28);
      ctx.moveTo(r * 0.54, -r * 0.28);
      ctx.quadraticCurveTo(r * 0.7, -r * 0.4, r * 0.86, -r * 0.32);
      ctx.stroke();
    } else {
      // Piercing slanted heroic eyes (sclera + dark iris + catchlight + bold upper lid)
      const eyeRy = kind === 'zhangfei' ? 1.12 * s : 0.86 * s;
      for (const [ex, rx] of [
        [r * 0.26, 1.6 * s],
        [r * 0.68, 1.35 * s],
      ] as const) {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.ellipse(ex, -r * 0.14, rx, eyeRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0e0b14';
        ctx.beginPath();
        ctx.arc(ex + 0.32 * s, -r * 0.14, eyeRy * 0.86, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.05 * s;
        ctx.beginPath();
        ctx.moveTo(ex - rx, -r * 0.14);
        ctx.quadraticCurveTo(ex, -r * 0.14 - eyeRy * 1.45, ex + rx, -r * 0.14);
        ctx.stroke();
      }
      ctx.strokeStyle = kind === 'huangzhong' ? '#e2e8f0' : '#181214';
      ctx.lineWidth = (kind === 'zhangfei' ? 2.0 : 1.55) * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.02, -r * 0.38);
      ctx.lineTo(r * 0.46, -r * 0.22);
      ctx.moveTo(r * 0.52, -r * 0.22);
      ctx.lineTo(r * 0.88, -r * 0.38);
      ctx.stroke();
    }

    // 3) Multi-Strand Sculpted Flowing Beards (live 60 FPS breeze physics!)
    const bSway = Math.sin(wavePhase * 0.85) * 2.2 * s;
    if (kind === 'guanyu') {
      // Glorious 3-lock flowing black beard (五綹美髯) with glossy hair sheen!
      const bg = ctx.createLinearGradient(0, r * 0.2, 0, r * 2.8);
      bg.addColorStop(0, '#2a2530');
      bg.addColorStop(0.55, '#131018');
      bg.addColorStop(1, '#08060c');
      ctx.fillStyle = bg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 0.06, r * 0.3);
      ctx.quadraticCurveTo(r * 0.8, r * 0.28, r * 0.88, r * 0.72);
      ctx.quadraticCurveTo(r * 0.84 + bSway, r * 1.9, r * 0.58 + bSway * 1.15, r * 2.45);
      ctx.lineTo(r * 0.44 + bSway * 1.25, r * 2.8); // central longest lock
      ctx.lineTo(r * 0.2 + bSway * 1.0, r * 2.38);
      ctx.quadraticCurveTo(r * 0.02 + bSway * 0.65, r * 1.68, -r * 0.1, r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 0.85 * s;
      ctx.beginPath();
      ctx.moveTo(r * 0.38, r * 0.65);
      ctx.quadraticCurveTo(r * 0.48 + bSway * 0.7, r * 1.5, r * 0.42 + bSway * 1.1, r * 2.4);
      ctx.moveTo(r * 0.64, r * 0.75);
      ctx.quadraticCurveTo(r * 0.68 + bSway * 0.8, r * 1.45, r * 0.58 + bSway, r * 2.1);
      ctx.stroke();
    } else if (kind === 'zhangfei') {
      // Jagged bristling Tiger-Mane Beard (燕頷虎鬚) + roaring warcry mouth
      ctx.fillStyle = '#17131c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.25 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, r * 0.15);
      ctx.lineTo(-r * 0.28, r * 0.74);
      ctx.lineTo(-r * 0.04, r * 1.06);
      ctx.lineTo(r * 0.2, r * 1.28);
      ctx.lineTo(r * 0.48, r * 1.32);
      ctx.lineTo(r * 0.76, r * 1.14);
      ctx.lineTo(r * 1.02, r * 0.68);
      ctx.lineTo(r * 0.88, r * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(r * 0.24, r * 0.34, r * 0.44, r * 0.24);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(r * 0.28, r * 0.34, r * 0.34, r * 0.08);
    } else if (kind === 'huangzhong') {
      // Regal flowing parted silver-white veteran beard & mustache (銀髯)
      const wbg = ctx.createLinearGradient(0, r * 0.2, 0, r * 1.9);
      wbg.addColorStop(0, '#f8fafc');
      wbg.addColorStop(0.6, '#cbd5e1');
      wbg.addColorStop(1, '#64748b');
      ctx.fillStyle = wbg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 0.08, r * 0.28);
      ctx.quadraticCurveTo(r * 0.84, r * 0.24, r * 0.88, r * 0.74);
      ctx.quadraticCurveTo(r * 0.72 + bSway * 0.75, r * 1.5, r * 0.36 + bSway, r * 1.92);
      ctx.quadraticCurveTo(0 + bSway * 0.5, r * 1.38, -r * 0.14, r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'zhuge') {
      // Refined thin scholar mustache + wispy goatee
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.0 * s;
      ctx.beginPath();
      ctx.moveTo(r * 0.14, r * 0.44);
      ctx.quadraticCurveTo(r * 0.44, r * 0.32, r * 0.74, r * 0.44);
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(r * 0.3, r * 0.62);
      ctx.lineTo(r * 0.56, r * 0.62);
      ctx.lineTo(r * 0.44 + bSway * 0.4, r * 1.26);
      ctx.closePath();
      ctx.fill();
    }

    // 4) Masterwork Three Kingdoms War-Helms & Imperial Crowns (evolves dramatically Lv.1 -> Lv.2 -> Lv.3!)
    if (kind === 'guanyu') {
      // Layered emerald brocade general's cap (綠玉幘巾) + gilded dragon brow-plate + Lv.3 Winged Dragon Coronet!
      const cg = ctx.createLinearGradient(-r, -r * 1.4, r, -r * 0.2);
      cg.addColorStop(0, '#2ea45b');
      cg.addColorStop(0.55, '#156c35');
      cg.addColorStop(1, '#072a14');
      ctx.fillStyle = cg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.arc(0, -r * 0.28, r * 1.08, Math.PI * 0.94, Math.PI * 2.06);
      ctx.lineTo(r * 0.86, -r * 1.18);
      ctx.quadraticCurveTo(0, -r * 1.45, -r * 0.82, -r * 1.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Engraved gold headband + emerald jade cabochon gem
      ctx.fillStyle = trimCol;
      ctx.fillRect(-r * 0.98, -r * 0.54, r * 1.96, 2.7 * s);
      ctx.strokeRect(-r * 0.98, -r * 0.54, r * 1.96, 2.7 * s);

      ctx.fillStyle = level === 3 ? '#fef08a' : '#34d399';
      ctx.beginPath();
      ctx.moveTo(r * 0.28, -r * 0.98);
      ctx.lineTo(r * 0.52, -r * 0.44);
      ctx.lineTo(r * 0.28, -r * 0.26);
      ctx.lineTo(r * 0.04, -r * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (level === 3) {
        // Winged Martial-Saint Imperial Gold Dragon Coronet (青龍翼金冠)
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.15 * s;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * r * 0.34, -r * 0.88);
          ctx.lineTo(side * r * 1.28, -r * 1.68);
          ctx.lineTo(side * r * 0.86, -r * 0.98);
          ctx.lineTo(side * r * 1.05, -r * 0.65);
          ctx.lineTo(side * r * 0.55, -r * 0.58);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (kind === 'zhangfei') {
      // Wild warrior battle-mane + Heavy Forged Iron-Gold Warlord Crown + Lv.3 Demon-Tiger Horns!
      ctx.fillStyle = '#17131d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.arc(-r * 0.08, -r * 0.34, r * 1.1, Math.PI * 0.85, Math.PI * 2.08);
      ctx.lineTo(-r * 1.35, -r * 0.92);
      ctx.lineTo(-r * 1.08, -r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = trimCol;
      ctx.fillRect(-r * 1.0, -r * 0.56, r * 2.0, 2.9 * s);
      ctx.strokeRect(-r * 1.0, -r * 0.56, r * 2.0, 2.9 * s);

      // Central ruby-gold spearhead brow crest
      ctx.fillStyle = level === 3 ? '#fde047' : '#dc2626';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.58);
      ctx.lineTo(r * 0.24, -r * (level === 3 ? 1.65 : 1.25));
      ctx.lineTo(r * 0.48, -r * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (level === 3) {
        for (const side of [-1, 1]) {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 3.8 * s;
          ctx.beginPath();
          ctx.moveTo(side * r * 0.58, -r * 0.72);
          ctx.quadraticCurveTo(side * r * 1.35, -r * 1.25, side * r * 0.94, -r * 1.82);
          ctx.stroke();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.9 * s;
          ctx.stroke();
        }
      }
    } else if (kind === 'zhaoyun' || kind === 'huangzhong' || kind === 'machao') {
      // Sculpted Multi-Faceted Three Kingdoms Metallic War Helmet (龍盔 / 鳳翅盔 / 獅王盔)
      const hg = ctx.createLinearGradient(-r, -r * 1.45, r, 0);
      if (kind === 'zhaoyun') {
        hg.addColorStop(0, '#f8fafc');
        hg.addColorStop(0.45, '#9fb0c4');
        hg.addColorStop(1, '#2f3d52');
      } else if (kind === 'machao') {
        hg.addColorStop(0, '#fef9c3');
        hg.addColorStop(0.45, '#d6d2c7');
        hg.addColorStop(1, '#b87d14');
      } else {
        hg.addColorStop(0, '#fde68a');
        hg.addColorStop(0.48, '#b45a12');
        hg.addColorStop(1, '#451a03');
      }
      ctx.fillStyle = hg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.arc(0, -r * 0.26, r * 1.14, Math.PI * 0.92, Math.PI * 2.08);
      ctx.lineTo(r * 1.14, -r * 0.14);
      ctx.lineTo(-r * 1.14, -r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Specular metallic reflection band across helmet dome
      ctx.strokeStyle = 'rgba(255, 250, 232, 0.45)';
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.arc(-r * 0.12, -r * 0.3, r * 0.82, Math.PI * 1.12, Math.PI * 1.56);
      ctx.stroke();

      // Engraved gilded visor rim + forehead ruby/sapphire jewel
      ctx.fillStyle = trimCol;
      ctx.fillRect(-r * 1.1, -r * 0.38, r * 2.2, 2.5 * s);
      ctx.strokeRect(-r * 1.1, -r * 0.38, r * 2.2, 2.5 * s);

      ctx.fillStyle = kind === 'zhaoyun' ? '#38bdf8' : '#ef4444';
      ctx.beginPath();
      ctx.arc(r * 0.32, -r * 0.46, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sculpted Crest Finial (Silver Dragon / Golden Phoenix Wings / Roaring Lion Crown)
      ctx.fillStyle = level >= 2 ? '#fef08a' : trimCol;
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, -r * 1.05);
      ctx.lineTo(r * 0.22, -r * (level === 3 ? 1.85 : 1.48));
      ctx.lineTo(r * 0.66, -r * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lv.3 winged side-fins on helmet (鳳翅/龍翼)
      if (level === 3) {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(-r * 0.88, -r * 0.52);
        ctx.lineTo(-r * 1.52, -r * 1.25);
        ctx.lineTo(-r * 0.62, -r * 0.88);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Articulated armored cheek-guard plate (護頰)
      ctx.fillStyle = pal.armorBot;
      ctx.beginPath();
      ctx.moveTo(-r * 0.96, -r * 0.14);
      ctx.lineTo(-r * 0.5, -r * 0.14);
      ctx.lineTo(-r * 0.38, r * 0.68);
      ctx.lineTo(-r * 0.9, r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'zhuge') {
      // Iconic Tall Folded Silk Strategist Crown (諸葛綸巾) + Jade Cloud Pin + Lv.3 Imperial Gold Coronet!
      const kg = ctx.createLinearGradient(-r, -r * 2.0, r, -r * 0.2);
      kg.addColorStop(0, '#3b4a62');
      kg.addColorStop(0.55, '#1e293b');
      kg.addColorStop(1, '#090d16');
      ctx.fillStyle = kg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 1.0, -r * 0.28);
      ctx.lineTo(-r * 0.8, -r * 1.82);
      ctx.quadraticCurveTo(0, -r * 2.1, r * 0.8, -r * 1.74);
      ctx.lineTo(r * 1.0, -r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gold silk pleated folds & central jade/starlight medallion
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 0.94, -r * 0.44);
      ctx.lineTo(r * 0.94, -r * 0.44);
      ctx.moveTo(-r * 0.78, -r * 1.08);
      ctx.lineTo(r * 0.78, -r * 1.08);
      ctx.stroke();

      ctx.fillStyle = level === 3 ? '#fef08a' : level === 2 ? '#38bdf8' : '#2dd4bf';
      ctx.beginPath();
      ctx.arc(r * 0.26, -r * 0.76, 2.3 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (level === 3) {
        // Golden horizontal sage hairpin & imperial top crest
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.moveTo(-r * 1.25, -r * 1.25);
        ctx.lineTo(r * 1.25, -r * 1.25);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /** Masterwork Relic: Guan Yu's Green Dragon Crescent Blade (青龍偃月刀) with sculpted Dragon-Mouth Collar & dorsal barb */
  private static drawGuanYuBlade(
    ctx: CanvasRenderingContext2D,
    level: 1 | 2 | 3,
    pal: HeroPalette,
    trimCol: string,
    swingIntensity: number,
    wavePhase: number,
    s: number
  ): void {
    ctx.save();
    // Fluted lacquered hardwood shaft + gold-capped butt spear spike (鐓)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.8 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26 * s, 0);
    ctx.lineTo(24 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.4 * s;
    ctx.stroke();

    // Butt cap spear finial
    ctx.fillStyle = trimCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.moveTo(-25 * s, -2.4 * s);
    ctx.lineTo(-32 * s, 0);
    ctx.lineTo(-25 * s, 2.4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fluttering twin crimson silk tassel tied at dragon collar
    const tSway = Math.sin(wavePhase * 1.3) * 3.0 * s;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8 * s;
    ctx.beginPath();
    ctx.moveTo(20 * s, 2.5 * s);
    ctx.quadraticCurveTo(16 * s, 9 * s + tSway * 0.5, 10 * s, 13 * s + tSway);
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.0 * s;
    ctx.stroke();

    // Sculpted Golden Dragon-Head Mouth Collar (青龍吞口) biting onto the blade!
    ctx.fillStyle = trimCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.moveTo(18 * s, -3.8 * s);
    ctx.lineTo(26.5 * s, -4.5 * s);
    ctx.lineTo(29 * s, 0);
    ctx.lineTo(26.5 * s, 4.5 * s);
    ctx.lineTo(18 * s, 3.8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(23.5 * s, -1.2 * s, 1.15 * s, 0, Math.PI * 2);
    ctx.fill();

    // Sweeping Wide Curved Crescent Broad-Blade with Dorsal Back-Hook Barb (偃月倒鉤刃)!
    const edgeCol = level === 3 ? pal.bladeLv3 : level === 2 ? pal.bladeLv2 : pal.bladeLv1;
    const bg = ctx.createLinearGradient(25 * s, -12 * s, 58 * s, 10 * s);
    bg.addColorStop(0, level >= 2 ? '#065f46' : '#475569');
    bg.addColorStop(0.5, edgeCol);
    bg.addColorStop(1, '#ffffff');

    ctx.fillStyle = bg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65 * s;
    ctx.beginPath();
    ctx.moveTo(25 * s, -2.6 * s);
    ctx.lineTo(36 * s, -3.5 * s);
    ctx.lineTo(34 * s, -7.2 * s); // authentic dorsal back-hook barb (倒鉤)
    ctx.lineTo(41 * s, -4.6 * s);
    ctx.quadraticCurveTo(49 * s, -5.5 * s, 57 * s, -9.8 * s); // razor crescent tip
    ctx.quadraticCurveTo(52 * s, 7.2 * s, 36 * s, 10.2 * s); // heavy curved cutting belly
    ctx.lineTo(27.5 * s, 4.6 * s);
    ctx.lineTo(25 * s, 2.6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Engraved golden dragon-vein fuller line along blade spine
    ctx.strokeStyle = level >= 2 ? '#fef08a' : '#e2e8f0';
    ctx.lineWidth = (level === 3 ? 1.85 : 1.2) * s;
    ctx.beginPath();
    ctx.moveTo(29 * s, 1.8 * s);
    ctx.quadraticCurveTo(42 * s, 3.6 * s, 53 * s, -6.5 * s);
    ctx.stroke();

    if (swingIntensity > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = level >= 2 ? `rgba(52, 211, 153, ${swingIntensity * 0.88})` : `rgba(226, 232, 240, ${swingIntensity * 0.72})`;
      ctx.lineWidth = (5.5 + swingIntensity * 5) * s;
      ctx.beginPath();
      ctx.arc(10 * s, 0, 47 * s, -1.1, 0.38);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Masterwork Relic: Zhang Fei's Eighteen-Foot Serpent Spear (丈八蛇矛) */
  private static drawSerpentSpear(
    ctx: CanvasRenderingContext2D,
    level: 1 | 2 | 3,
    pal: HeroPalette,
    trimCol: string,
    swingIntensity: number,
    s: number
  ): void {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-27 * s, 0);
    ctx.lineTo(22 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = '#382a23';
    ctx.lineWidth = 2.3 * s;
    ctx.stroke();

    // Lush crimson horsehair spear tuft
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.moveTo(19 * s, 1.5 * s);
    ctx.lineTo(13 * s, 10.5 * s);
    ctx.lineTo(18 * s, 8.8 * s);
    ctx.lineTo(22.5 * s, 10.2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted gilded Tiger-Fang Crossguard
    ctx.fillStyle = trimCol;
    ctx.beginPath();
    ctx.moveTo(19 * s, -4.5 * s);
    ctx.lineTo(25 * s, -2.5 * s);
    ctx.lineTo(25 * s, 2.5 * s);
    ctx.lineTo(19 * s, 4.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3D Beveled Undulating Wavy Snake-Blade Spearhead!
    const edgeCol = level === 3 ? pal.bladeLv3 : level === 2 ? pal.bladeLv2 : pal.bladeLv1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6.6 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(24 * s, 0);
    ctx.quadraticCurveTo(29 * s, -4.8 * s, 34 * s, 0);
    ctx.quadraticCurveTo(39 * s, 4.8 * s, 44 * s, 0);
    ctx.quadraticCurveTo(49 * s, -3.5 * s, 55 * s, 0);
    ctx.stroke();

    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = 3.4 * s;
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.15 * s;
    ctx.stroke();

    if (swingIntensity > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(251, 146, 60, ${swingIntensity * 0.88})`;
      ctx.lineWidth = (4.2 + swingIntensity * 4) * s;
      ctx.beginPath();
      ctx.moveTo(24 * s, 0);
      ctx.lineTo(65 * s, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Masterwork Relic: Zhao Yun's Dragon Gall Silver Spear or Ma Chao's Tiger-Head Gilded Lance */
  private static drawDragonLance(
    ctx: CanvasRenderingContext2D,
    kind: 'zhaoyun' | 'machao',
    level: 1 | 2 | 3,
    pal: HeroPalette,
    trimCol: string,
    swingIntensity: number,
    wavePhase: number,
    s: number
  ): void {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.3 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-27 * s, 0);
    ctx.lineTo(24 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = kind === 'zhaoyun' ? '#cbd5e1' : '#d49a1a';
    ctx.lineWidth = 2.1 * s;
    ctx.stroke();

    // Flowing silk spear tassel (azure + white for Zhao Yun, crimson-gold for Ma Chao)
    const tSway = Math.sin(wavePhase * 1.4) * 2.5 * s;
    ctx.fillStyle = kind === 'zhaoyun' ? '#2563eb' : '#dc2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.05 * s;
    ctx.beginPath();
    ctx.moveTo(21 * s, 1.5 * s);
    ctx.lineTo(13.5 * s, 10.5 * s + tSway);
    ctx.lineTo(22.5 * s, 9.0 * s + tSway * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted Winged Dragon / Roaring Tiger Collar (龍膽吞口 / 虎頭吞口) with twin side-ears!
    ctx.fillStyle = trimCol;
    ctx.beginPath();
    ctx.moveTo(20 * s, -4.6 * s);
    ctx.lineTo(26.5 * s, -3.2 * s);
    ctx.lineTo(28 * s, 0);
    ctx.lineTo(26.5 * s, 3.2 * s);
    ctx.lineTo(20 * s, 4.6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Diamond-Beveled Forged Spearhead
    const edgeCol = level === 3 ? pal.bladeLv3 : level === 2 ? pal.bladeLv2 : pal.bladeLv1;
    const sg = ctx.createLinearGradient(26 * s, -5.5 * s, 56 * s, 5.5 * s);
    sg.addColorStop(0, kind === 'machao' && level >= 2 ? '#eab308' : '#64748b');
    sg.addColorStop(0.48, edgeCol);
    sg.addColorStop(1, '#ffffff');
    ctx.fillStyle = sg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(26 * s, -2.6 * s);
    ctx.quadraticCurveTo(36 * s, -6.6 * s, 56 * s, 0);
    ctx.quadraticCurveTo(36 * s, 6.6 * s, 26 * s, 2.6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Razor center bevel ridge highlight
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.moveTo(29 * s, 0);
    ctx.lineTo(52 * s, 0);
    ctx.stroke();

    if (swingIntensity > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle =
        kind === 'zhaoyun'
          ? `rgba(125, 211, 252, ${swingIntensity * 0.88})`
          : `rgba(253, 224, 71, ${swingIntensity * 0.88})`;
      ctx.lineWidth = (4.0 + swingIntensity * 4) * s;
      ctx.beginPath();
      ctx.moveTo(26 * s, 0);
      ctx.lineTo(66 * s, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Masterwork Relic: Zhuge Liang's 9-Feather Crane Fan (七星白羽扇) with individual feather quills & jade tassel */
  private static drawFeatherFan(
    ctx: CanvasRenderingContext2D,
    level: 1 | 2 | 3,
    wavePhase: number,
    swingIntensity: number,
    s: number
  ): void {
    ctx.save();
    // Carved jade-gold fan stem + dangling turquoise/gold tassel
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.5 * s, 0);
    ctx.lineTo(8 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = level >= 2 ? '#eab308' : '#78350f';
    ctx.lineWidth = 1.6 * s;
    ctx.stroke();

    ctx.strokeStyle = level === 3 ? '#fde047' : '#2dd4bf';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(-4.5 * s, 0.5 * s);
    ctx.lineTo(-7.5 * s, 6.2 * s);
    ctx.stroke();

    // 9 layered sculpted overlapping crane feathers with individual rachis quills!
    const fCol1 = level === 3 ? '#fef08a' : level === 2 ? '#bae6fd' : '#f1f5f9';
    const fCol2 = level === 3 ? '#c084fc' : level === 2 ? '#0284c7' : '#94a3b8';
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.175 + Math.sin(wavePhase * 1.3 + i) * 0.022;
      const len = (18.5 - Math.abs(i) * 1.15) * s;
      ctx.save();
      ctx.translate(6 * s, 0);
      ctx.rotate(a);
      const fg = ctx.createLinearGradient(0, 0, len, 0);
      fg.addColorStop(0, fCol2);
      fg.addColorStop(0.55, fCol1);
      fg.addColorStop(1, '#ffffff');
      ctx.fillStyle = fg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.05 * s;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.56, -3.1 * s, len, 0);
      ctx.quadraticCurveTo(len * 0.56, 3.1 * s, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Delicate central feather quill shaft
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 0.65 * s;
      ctx.beginPath();
      ctx.moveTo(2 * s, 0);
      ctx.lineTo(len * 0.86, 0);
      ctx.stroke();
      ctx.restore();
    }

    if (swingIntensity > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = level === 3 ? `rgba(254, 240, 138, ${swingIntensity * 0.88})` : `rgba(56, 189, 248, ${swingIntensity * 0.88})`;
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.arc(8 * s, 0, 23 * s, -0.95, 0.95);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Main 60 FPS Entry Point: Renders an AAA sculpted 2.5D Three Kingdoms Shu Hero figurine
   * standing firmly planted on a carved pedestal at local foot origin (0, 0), facing +X natively.
   */
  public static drawHero(
    ctx: CanvasRenderingContext2D,
    h: HeroInstance,
    s: number,
    nowSec: number
  ): void {
    const kind = h.kind;
    const level = h.level;
    const pal = PALETTES[kind];
    const trimCol = level === 3 ? pal.trimLv3 : level === 2 ? pal.trimLv2 : pal.trimLv1;

    // Sleek, commanding 5.2-head heroic proportions (fixed stature across Lv.1 -> Lv.2 -> Lv.3!)
    const legLen = (kind === 'zhaoyun' ? 21.8 : kind === 'zhangfei' ? 20.2 : 21.0) * s;
    const torsoW = (kind === 'zhangfei' ? 23.0 : kind === 'guanyu' ? 21.6 : kind === 'zhuge' ? 18.8 : 20.4) * s;
    const torsoH = (kind === 'zhuge' ? 26.2 : kind === 'guanyu' ? 25.8 : 24.8) * s;

    // 1) Continuous 60 FPS Kinematic Phase Evaluation (Idle / Wind-up / Strike / Recovery / Ultimate Cast)
    const t = nowSec * 3.1 + h.pos.x * 0.03 + h.pos.y * 0.02;
    const idleBreath = Math.sin(t) + 0.25 * Math.sin(t * 2);
    const wavePhase = nowSec * 5.2 + h.pos.x * 0.05;

    let torsoLean = Math.sin(t * 0.55) * 0.026;
    let hipDrop = idleBreath * 0.75 * s;
    let bodyShiftX = 0;
    let attackArc = 0;
    let swingIntensity = 0;
    let bowDraw = 0;

    if (h.castAnim > 0.05) {
      const c = Math.sin(Math.min(1, h.castAnim * 1.4) * Math.PI * 0.5);
      torsoLean = -0.14 * c;
      hipDrop = -2.2 * s * c;
      attackArc = -1.15 * c;
      bowDraw = c;
      swingIntensity = c * 0.72;
    } else if (h.attackAnim > 0.76) {
      const p = (1 - h.attackAnim) / 0.24;
      const ease = 1 - Math.pow(1 - p, 3);
      torsoLean = -0.18 * ease;
      hipDrop = 2.6 * s * ease;
      bodyShiftX = -2.5 * s * ease;
      attackArc = -1.0 * ease;
      bowDraw = ease;
    } else if (h.attackAnim > 0.22) {
      const p = (0.76 - h.attackAnim) / 0.54;
      const snap = Math.sin(Math.min(1, p * 2.5) * Math.PI * 0.5);
      const decay = Math.pow(1 - p, 1.25);
      torsoLean = -0.18 * (1 - snap) + 0.24 * snap * decay;
      hipDrop = 2.2 * s * decay;
      bodyShiftX = 4.2 * s * snap * decay;
      attackArc = -1.0 + 2.25 * snap;
      swingIntensity = p < 0.45 ? 1 - p / 0.45 : 0;
      bowDraw = p < 0.14 ? 1 - p / 0.14 : 0;
    } else if (h.attackAnim > 0) {
      const p = h.attackAnim / 0.22;
      const ease = p * p;
      torsoLean = 0.08 * ease;
      attackArc = 0.4 * ease;
    }

    const hipY = -legLen + hipDrop;

    // 2) Planted War-Boots & Sculpted Heroic Combat Stance Knees
    const farFootX = -8.6 * s;
    const nearFootX = 8.8 * s;
    const farKneeX = farFootX * 0.4 + 2.8 * s + bodyShiftX * 0.45;
    const farKneeY = hipY * 0.48 + 1.0 * s;
    const nearKneeX = nearFootX * 0.62 + 3.4 * s + bodyShiftX * 0.55;
    const nearKneeY = hipY * 0.48 + 0.5 * s;

    // --- DEPTH LAYER 1: Lv.3 Sovereign Back-Banners / Celestial Ribbons + Two-Layer Brocade Cape ---
    if (level === 3) {
      this.drawLv3BackRegalia(ctx, kind, hipY, torsoH, pal, wavePhase + (swingIntensity > 0 ? 1.5 : 0), s);
    }

    const capeDrop = (kind === 'zhuge' ? 37 : level === 3 ? 42 : 37) * s;
    const billow = Math.max(0, swingIntensity) + (h.castAnim > 0 ? h.castAnim * 0.7 : 0);
    this.drawBrocadeCape(
      ctx,
      -torsoW * 0.24 + bodyShiftX * 0.45,
      hipY - torsoH * 0.92,
      capeDrop,
      billow,
      pal,
      level,
      wavePhase + swingIntensity * 2.2,
      s
    );

    // Huang Zhong ornate gilded leather quiver bristling with red-fletched arrows!
    if (kind === 'huangzhong') {
      ctx.save();
      ctx.translate(-torsoW * 0.44 + bodyShiftX * 0.6, hipY - torsoH * 0.72);
      ctx.rotate(-0.34 + torsoLean * 0.5);
      ctx.fillStyle = '#5c2b14';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.roundRect(-4.2 * s, -12.5 * s, 8.4 * s, 21.5 * s, 2.5 * s);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(-4 * s, -8 * s);
      ctx.lineTo(4 * s, -8 * s);
      ctx.moveTo(-4 * s, 3 * s);
      ctx.lineTo(4 * s, 3 * s);
      ctx.stroke();
      for (const fx of [-2.4, 0, 2.4]) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.3 * s;
        ctx.beginPath();
        ctx.moveTo(fx * s, -12.5 * s);
        ctx.lineTo(fx * 1.45 * s, -20 * s);
        ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(fx * 1.45 * s - 1.3 * s, -21 * s, 2.6 * s, 3.4 * s);
      }
      ctx.restore();
    }

    // --- DEPTH LAYER 2: Far Leg ---
    if (kind !== 'zhuge') {
      this.drawSculptedLeg(
        ctx,
        -3.5 * s + bodyShiftX * 0.5,
        hipY,
        farKneeX,
        farKneeY,
        farFootX,
        0,
        false,
        pal,
        trimCol,
        s
      );
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.ellipse(-4.5 * s, 0, 5.2 * s, 2.5 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(5.5 * s, 0.4 * s, 5.4 * s, 2.6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // --- DEPTH LAYER 3: Far Arm (Recurve Bow Arm / Sage Sword-Finger Seal / Melee Grip) ---
    const shoulderY = hipY - torsoH * 0.8;
    const farShX = torsoW * 0.28 + bodyShiftX;
    ctx.save();
    ctx.translate(farShX, shoulderY);
    if (kind === 'huangzhong') {
      const aimAngle = -0.1 + torsoLean * 0.5;
      ctx.rotate(aimAngle);
      this.drawSculptedArm(ctx, 0, 0, 8.5 * s, 2.2 * s, 17.5 * s, -1 * s, false, pal, trimCol, s);

      // Sculpted Dragon-Horn Recurve Bow (萬石雕弓) flexing dynamically with bowDraw!
      const flex = bowDraw * 4.8 * s;
      const bx = 18 * s;
      const by = -1 * s;
      const topTipX = bx - 5.5 * s - flex;
      const topTipY = by - 20.5 * s + flex * 0.35;
      const botTipX = bx - 5.5 * s - flex;
      const botTipY = by + 20.5 * s - flex * 0.35;
      const stringPullX = bx - 5.5 * s - bowDraw * 13.5 * s;

      // Taut bowstring
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(topTipX, topTipY);
      ctx.lineTo(stringPullX, by);
      ctx.lineTo(botTipX, botTipY);
      ctx.stroke();

      // Ornate recurve bow limbs with golden carved tips (弓弰)
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.4 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(topTipX, topTipY);
      ctx.quadraticCurveTo(bx + 5.5 * s, by - 9.5 * s, bx, by);
      ctx.quadraticCurveTo(bx + 5.5 * s, by + 9.5 * s, botTipX, botTipY);
      ctx.stroke();

      ctx.strokeStyle = level === 3 ? '#fef08a' : level === 2 ? '#facc15' : '#b86218';
      ctx.lineWidth = 2.8 * s;
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(topTipX, topTipY, 2.1 * s, 0, Math.PI * 2);
      ctx.arc(botTipX, botTipY, 2.1 * s, 0, Math.PI * 2);
      ctx.fill();

      // Nocked feathered broadhead arrow while drawing!
      if (bowDraw > 0.08) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.0 * s;
        ctx.beginPath();
        ctx.moveTo(stringPullX, by);
        ctx.lineTo(stringPullX + 27 * s, by);
        ctx.stroke();
        ctx.strokeStyle = level >= 2 ? '#fef08a' : '#f59e0b';
        ctx.lineWidth = 1.5 * s;
        ctx.stroke();
        // Crimson fletching feathers
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(stringPullX + 1 * s, by - 2.2 * s, 4.2 * s, 4.4 * s);
        // Gleaming broadhead tip
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(stringPullX + 30.5 * s, by);
        ctx.lineTo(stringPullX + 23.5 * s, by - 2.8 * s);
        ctx.lineTo(stringPullX + 23.5 * s, by + 2.8 * s);
        ctx.closePath();
        ctx.fill();
      }
    } else if (kind === 'zhuge') {
      const sealRot = -0.35 - attackArc * 0.22;
      ctx.rotate(sealRot);
      // Draped scholar left sleeve + Sword-Finger Seal (劍指)
      ctx.fillStyle = pal.armorMid;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.35 * s;
      ctx.beginPath();
      ctx.moveTo(0, -3.2 * s);
      ctx.lineTo(13 * s, -1.2 * s);
      ctx.lineTo(12 * s, 7.6 * s);
      ctx.lineTo(1 * s, 5.8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.skinLight;
      ctx.beginPath();
      ctx.arc(13.8 * s, 1.8 * s, 2.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const farSwing = -0.35 + attackArc * 0.72;
      ctx.rotate(farSwing);
      this.drawSculptedArm(ctx, 0, 0, 6.2 * s, 5.5 * s, 12.8 * s, 4.2 * s, false, pal, trimCol, s);
    }
    ctx.restore();

    // --- DEPTH LAYER 4: Near Leg (brighter sculpted greave + lion knee-guard) ---
    if (kind !== 'zhuge') {
      this.drawSculptedLeg(
        ctx,
        3.2 * s + bodyShiftX * 0.5,
        hipY,
        nearKneeX,
        nearKneeY,
        nearFootX,
        0,
        true,
        pal,
        trimCol,
        s
      );
    }

    // --- DEPTH LAYER 5: Sculpted 3D Armored Torso / Robe + Head / War-Helm / Plumes ---
    ctx.save();
    ctx.translate(bodyShiftX, hipY);
    ctx.rotate(torsoLean);
    this.drawHeroTorso(ctx, kind, level, torsoW, torsoH, pal, trimCol, wavePhase, s);

    // Sculpted Heroic Head perched cleanly atop the armored neck collar
    ctx.save();
    ctx.translate(1.2 * s, -torsoH - 7.8 * s + idleBreath * 0.32 * s);
    ctx.rotate(-torsoLean * 0.55);
    this.drawHeroHead(ctx, kind, level, pal, trimCol, wavePhase, s);
    ctx.restore();

    // --- DEPTH LAYER 6: Near Weapon Arm + Masterwork Three Kingdoms Relic ---
    ctx.save();
    ctx.translate(-torsoW * 0.24, -torsoH * 0.8);

    if (kind === 'guanyu') {
      const armRot = -0.2 + attackArc * 0.96 + Math.sin(t * 0.7) * 0.04;
      ctx.rotate(armRot);
      this.drawSculptedArm(ctx, 0, 0, 6.2 * s, 7.6 * s, 14.2 * s, 4.6 * s, true, pal, trimCol, s);
      ctx.save();
      ctx.translate(14.2 * s, 4.6 * s);
      ctx.rotate(-0.92 + attackArc * 0.78);
      this.drawGuanYuBlade(ctx, level, pal, trimCol, swingIntensity, wavePhase, s);
      ctx.restore();
    } else if (kind === 'zhangfei') {
      const thrustX = Math.max(-4, attackArc * 9.5) * s;
      const armRot = 0.08 + attackArc * 0.14 + Math.sin(t * 0.9) * 0.04;
      ctx.rotate(armRot);
      this.drawSculptedArm(ctx, 0, 0, 4.2 * s + thrustX * 0.4, 8.2 * s, 13.4 * s + thrustX, 6.6 * s, true, pal, trimCol, s);
      ctx.save();
      ctx.translate(13.4 * s + thrustX, 6.6 * s);
      ctx.rotate(-0.14 + attackArc * 0.08);
      this.drawSerpentSpear(ctx, level, pal, trimCol, swingIntensity, s);
      ctx.restore();
    } else if (kind === 'zhaoyun' || kind === 'machao') {
      const isSmash = kind === 'machao';
      const thrustX = isSmash ? attackArc * 4.5 * s : Math.max(-4, attackArc * 10.5) * s;
      const armRot = isSmash ? -0.42 + attackArc * 1.12 : -0.05 + attackArc * 0.22;
      ctx.rotate(armRot + Math.sin(t * 0.85) * 0.04);
      this.drawSculptedArm(ctx, 0, 0, 5.8 * s + thrustX * 0.35, 7.6 * s, 13.8 * s + thrustX, 5.2 * s, true, pal, trimCol, s);
      ctx.save();
      ctx.translate(13.8 * s + thrustX, 5.2 * s);
      ctx.rotate(isSmash ? -0.36 + attackArc * 0.36 : -0.12 + attackArc * 0.06);
      this.drawDragonLance(ctx, kind, level, pal, trimCol, swingIntensity, wavePhase, s);
      ctx.restore();
    } else if (kind === 'huangzhong') {
      const pull = bowDraw * 12.5 * s;
      const handX = 16.5 * s - pull;
      const handY = 2.5 * s - bowDraw * 3.5 * s;
      const elbX = 3.2 * s - pull * 0.65;
      const elbY = 6.8 * s - bowDraw * 4.5 * s;
      this.drawSculptedArm(ctx, 0, 0, elbX, elbY, handX, handY, true, pal, trimCol, s);
    } else if (kind === 'zhuge') {
      const fanRot = -0.3 + attackArc * 0.82 + Math.sin(t * 0.9) * 0.06;
      ctx.rotate(fanRot);
      // Wide draped twilight Daoist silk sleeve with fold shadow
      const slg = ctx.createLinearGradient(0, -4 * s, 13 * s, 9 * s);
      slg.addColorStop(0, pal.armorSpec);
      slg.addColorStop(0.55, pal.armorTop);
      slg.addColorStop(1, pal.armorMid);
      ctx.fillStyle = slg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.moveTo(0, -3.6 * s);
      ctx.lineTo(13.5 * s, -1.6 * s);
      ctx.lineTo(12.2 * s, 9.0 * s);
      ctx.lineTo(1 * s, 6.8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.moveTo(12.6 * s, -1.3 * s);
      ctx.lineTo(11.5 * s, 8.4 * s);
      ctx.stroke();

      ctx.fillStyle = pal.skinLight;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.arc(14 * s, 2.5 * s, 2.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.translate(15 * s, 2.0 * s);
      ctx.rotate(-0.45 + attackArc * 0.35);
      this.drawFeatherFan(ctx, level, wavePhase, swingIntensity, s);
      ctx.restore();
    }

    ctx.restore(); // end near weapon arm
    ctx.restore(); // end torso + head
  }
}
