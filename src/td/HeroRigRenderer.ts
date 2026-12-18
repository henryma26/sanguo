import type { HeroInstance, TdHeroKind } from './types';

const INK = '#0c0910';

interface HeroPalette {
  skinLight: string;
  skinMid: string;
  skinDark: string;
  armorTop: string;
  armorMid: string;
  armorBot: string;
  clothMain: string;
  clothDark: string;
  sashCol: string;
  trimLv1: string;
  trimLv2: string;
  trimLv3: string;
  capeMain: string;
  capeDark: string;
  capeTrim: string;
  bladeAccentLv1: string;
  bladeAccentLv2: string;
  bladeAccentLv3: string;
}

const PALETTES: Record<TdHeroKind, HeroPalette> = {
  guanyu: {
    // Classic red-flushed Martial Saint complexion (棗紅面) + Emerald silk battle robe over bronze-gold armor
    skinLight: '#df8068',
    skinMid: '#ba5642',
    skinDark: '#7c2e22',
    armorTop: '#2a7a52',
    armorMid: '#185438',
    armorBot: '#0f2f21',
    clothMain: '#166534',
    clothDark: '#0b381e',
    sashCol: '#b45309',
    trimLv1: '#c89b3c',
    trimLv2: '#eab308',
    trimLv3: '#fef08a',
    capeMain: '#14532d',
    capeDark: '#082916',
    capeTrim: '#eab308',
    bladeAccentLv1: '#cbd5e1',
    bladeAccentLv2: '#34d399',
    bladeAccentLv3: '#6ee7b7',
  },
  zhangfei: {
    // Weathered warrior bronze + Obsidian-iron Ming-guang armor + Blazing crimson war scarf
    skinLight: '#dfa178',
    skinMid: '#b0744e',
    skinDark: '#6f4228',
    armorTop: '#526072',
    armorMid: '#2a2c36',
    armorBot: '#15141c',
    clothMain: '#881b1b',
    clothDark: '#470c0c',
    sashCol: '#b91c1c',
    trimLv1: '#a86b14',
    trimLv2: '#d97706',
    trimLv3: '#fbbf24',
    capeMain: '#8f1d1d',
    capeDark: '#420a0a',
    capeTrim: '#e59a1a',
    bladeAccentLv1: '#cbd5e1',
    bladeAccentLv2: '#f97316',
    bladeAccentLv3: '#fde047',
  },
  zhaoyun: {
    // Gallant young general + Twilight-lit bright-silver scale armor + Royal sapphire sash & draped ivory cape
    skinLight: '#e6b892',
    skinMid: '#c08c66',
    skinDark: '#82563a',
    armorTop: '#cdd8e6',
    armorMid: '#7d8fa6',
    armorBot: '#2e3a4d',
    clothMain: '#1e4bb8',
    clothDark: '#162f70',
    sashCol: '#2458c8',
    trimLv1: '#8b9db5',
    trimLv2: '#38bdf8',
    trimLv3: '#f6d860',
    capeMain: '#ced7e2',
    capeDark: '#68778c',
    capeTrim: '#38bdf8',
    bladeAccentLv1: '#d8e1ec',
    bladeAccentLv2: '#7dd3fc',
    bladeAccentLv3: '#e0f2fe',
  },
  huangzhong: {
    // Seasoned veteran complexion + Antique bronze-gold & deep imperial crimson lamellar armor
    skinLight: '#dbb08b',
    skinMid: '#b07f5b',
    skinDark: '#754c32',
    armorTop: '#b05a14',
    armorMid: '#733812',
    armorBot: '#38190a',
    clothMain: '#851838',
    clothDark: '#47091b',
    sashCol: '#c97210',
    trimLv1: '#be8516',
    trimLv2: '#eab308',
    trimLv3: '#fde68a',
    capeMain: '#8f1735',
    capeDark: '#450a18',
    capeTrim: '#eab308',
    bladeAccentLv1: '#d97706',
    bladeAccentLv2: '#facc15',
    bladeAccentLv3: '#fef08a',
  },
  machao: {
    // Resplendent Western Liang champion + Twilight-shaded ivory-silver & gilded lion armor + crimson cloak
    skinLight: '#e5b790',
    skinMid: '#be8a64',
    skinDark: '#805538',
    armorTop: '#dfd9cc',
    armorMid: '#9ea6b2',
    armorBot: '#3f4857',
    clothMain: '#a61c1c',
    clothDark: '#5b1010',
    sashCol: '#be8212',
    trimLv1: '#cc7b12',
    trimLv2: '#eab308',
    trimLv3: '#fde68a',
    capeMain: '#a31c1c',
    capeDark: '#4d0c0c',
    capeTrim: '#f6d860',
    bladeAccentLv1: '#d8e1ec',
    bladeAccentLv2: '#facc15',
    bladeAccentLv3: '#fef08a',
  },
  zhuge: {
    // Serene strategist + Twilight-lit warm ivory & jade-gold Crane Daoist robe (八卦鶴氅)
    skinLight: '#e8bfa0',
    skinMid: '#c29474',
    skinDark: '#865e44',
    armorTop: '#dde2e8',
    armorMid: '#a7b2c0',
    armorBot: '#4c586b',
    clothMain: '#d5dce4',
    clothDark: '#7b8899',
    sashCol: '#116962',
    trimLv1: '#1e293b',
    trimLv2: '#0284c7',
    trimLv3: '#d9a420',
    capeMain: '#c8d1dc',
    capeDark: '#586578',
    capeTrim: '#d9a420',
    bladeAccentLv1: '#e6ecf2',
    bladeAccentLv2: '#7dd3fc',
    bladeAccentLv3: '#fde68a',
  },
};

/**
 * High-craft 60 FPS Articulated 2.5D Skeletal Renderer for all 6 Shu Heroes!
 *
 * Uses the exact same volumetric 2.5D depth-sorting, crisp ink contours, warm twilight
 * key-light + cool ambient shadow shading, lamellar plate detail, and flowing cloth
 * physics as EnemyRigRenderer — making our Heroes feel 100% natively forged inside
 * the battlefield rather than pasted-in static PNG cutouts!
 *
 * Features:
 * - Fixed Lv.2 heroic stature across Lv.1 -> Lv.2 -> Lv.3 (never shrinks or bloats!)
 * - Real 3-tier physical armor, crown/plume, back-banner & weapon upgrades (ZERO cheap glow orbs)
 * - Continuous 60 FPS multi-joint combat choreography (wind-up, cleave/thrust/bow-draw/fan-sweep, recovery)
 */
export class HeroRigRenderer {
  /** Smooth 2-segment articulated armored limb with dark ink contour, vambrace/greave shading & planted boot */
  private static drawArmoredLimb(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    w1: number,
    w2: number,
    upperCol: string,
    lowerCol: string,
    trimCol: string,
    s: number,
    isLeg: boolean,
    bootCol?: string
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Crisp outer dark ink contour
    ctx.strokeStyle = INK;
    ctx.lineWidth = w1 + 2.8 * s;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.lineWidth = w2 + 2.6 * s;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Inner volumetric shaded segments
    ctx.strokeStyle = upperCol;
    ctx.lineWidth = w1;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.strokeStyle = lowerCol;
    ctx.lineWidth = w2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Specular armor ridge highlight along upper-left edge
    ctx.strokeStyle = 'rgba(255, 245, 214, 0.32)';
    ctx.lineWidth = Math.max(0.8, w2 * 0.24);
    ctx.beginPath();
    ctx.moveTo(x1 - 0.8 * s, y1 - 0.6 * s);
    ctx.lineTo(x2 - 0.8 * s, y2 - 0.6 * s);
    ctx.stroke();

    // Sculpted knee-guard or elbow-cuff gold band
    ctx.fillStyle = trimCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.arc(x1 + (isLeg ? 1.1 * s : 0), y1, (isLeg ? w1 * 0.42 : w2 * 0.4), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Planted armored war-boot (or hand gauntlet)
    if (isLeg && bootCol) {
      const bg = ctx.createLinearGradient(x2 - w2, y2 - w2 * 0.6, x2 + w2, y2 + w2 * 0.6);
      bg.addColorStop(0, lowerCol);
      bg.addColorStop(0.55, bootCol);
      bg.addColorStop(1, '#120e16');
      ctx.fillStyle = bg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.35 * s;
      ctx.beginPath();
      ctx.ellipse(x2 + w2 * 0.42, y2 + 0.4 * s, w2 * 0.88, w2 * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Boot toe armor rim
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 0.9 * s;
      ctx.beginPath();
      ctx.arc(x2 + w2 * 0.52, y2, w2 * 0.46, -0.7, 0.6);
      ctx.stroke();
    } else if (!isLeg && bootCol) {
      ctx.fillStyle = bootCol;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.arc(x2, y2, w2 * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Multi-segment billowing silk cape, plume or celestial ribbon with 3D fold shading */
  private static drawFlowingCloth(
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
    const x1 = ax - len * 0.46;
    const y1 = ay + len * droop * 0.42 + Math.sin(wavePhase) * len * 0.12;
    const x2 = ax - len;
    const y2 = ay + len * droop + Math.sin(wavePhase - 1.35) * len * 0.19;

    ctx.save();
    const g = ctx.createLinearGradient(ax, ay - wStart, x2, y2 + wEnd);
    g.addColorStop(0, colTop);
    g.addColorStop(0.65, colBot);
    g.addColorStop(1, '#110d17');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay - wStart * 0.5);
    ctx.quadraticCurveTo(x1, y1 - (wStart + wEnd) * 0.28, x2, y2 - wEnd * 0.48);
    ctx.lineTo(x2 - wEnd * 0.25, y2 + wEnd * 0.04);
    ctx.lineTo(x2 + wEnd * 0.08, y2 + wEnd * 0.52);
    ctx.quadraticCurveTo(x1, y1 + (wStart + wEnd) * 0.28, ax, ay + wStart * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle fabric fold crease for 3D depth
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(ax - 2 * s, ay);
    ctx.quadraticCurveTo(x1, y1, x2 + 2 * s, y2 + wEnd * 0.06);
    ctx.stroke();

    if (trimCol) {
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.moveTo(ax - 1 * s, ay + wStart * 0.36);
      ctx.quadraticCurveTo(x1, y1 + (wStart + wEnd) * 0.22, x2 + wEnd * 0.04, y2 + wEnd * 0.42);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Sculpted 3-fold gravity-draped heroic cape hanging naturally from shoulders down behind calves */
  private static drawDrapedCape(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    capeDrop: number,
    billow: number,
    colTop: string,
    colBot: string,
    trimCol: string | null,
    wavePhase: number,
    s: number
  ): void {
    const breeze = Math.sin(wavePhase) * 2.6 * s + billow * 9.5 * s;
    const ripple = Math.cos(wavePhase * 1.15) * 1.8 * s;

    const topBackX = ax - 4 * s;
    const topFrontX = ax + 8 * s;
    const hemBackX = ax - 15.5 * s - breeze;
    const hemMidX = ax - 7.5 * s - breeze * 0.65;
    const hemFrontX = ax + 2.5 * s - breeze * 0.25;
    const hemY = ay + capeDrop;

    ctx.save();
    const g = ctx.createLinearGradient(topBackX, ay, hemBackX, hemY);
    g.addColorStop(0, colTop);
    g.addColorStop(0.55, colBot);
    g.addColorStop(1, '#100c16');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.55 * s;
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(topBackX, ay);
    ctx.quadraticCurveTo(topBackX - 8 * s - breeze * 0.35, ay + capeDrop * 0.48, hemBackX, hemY - 2.5 * s + ripple);
    ctx.quadraticCurveTo(hemMidX - 2 * s, hemY + 3.2 * s - ripple * 0.6, hemMidX + 1 * s, hemY + 0.5 * s);
    ctx.quadraticCurveTo(hemFrontX - 1 * s, hemY + 2.4 * s + ripple * 0.5, hemFrontX, hemY - 1.5 * s);
    ctx.quadraticCurveTo(topFrontX - 2 * s, ay + capeDrop * 0.5, topFrontX, ay + 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted vertical silk drape folds for true 3D cloth depth
    ctx.strokeStyle = 'rgba(8, 5, 14, 0.44)';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(ax - 1 * s, ay + 3 * s);
    ctx.quadraticCurveTo(ax - 7.5 * s - breeze * 0.3, ay + capeDrop * 0.52, hemMidX, hemY + 0.2 * s);
    ctx.moveTo(ax + 3.5 * s, ay + 4 * s);
    ctx.quadraticCurveTo(ax - 2 * s - breeze * 0.15, ay + capeDrop * 0.54, hemFrontX - 2.5 * s, hemY - 0.8 * s);
    ctx.stroke();

    // Subtle warm top-left specular sheen along outer cape ridge
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.22)';
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.moveTo(topBackX - 0.5 * s, ay + 2 * s);
    ctx.quadraticCurveTo(topBackX - 6.8 * s - breeze * 0.32, ay + capeDrop * 0.48, hemBackX + 1.5 * s, hemY - 3.5 * s + ripple);
    ctx.stroke();

    // Gold embroidered hem border on Lv.2 & Lv.3
    if (trimCol) {
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.moveTo(hemBackX + 1.2 * s, hemY - 3.8 * s + ripple);
      ctx.quadraticCurveTo(hemMidX - 2 * s, hemY + 1.4 * s - ripple * 0.6, hemMidX + 1 * s, hemY - 1.1 * s);
      ctx.quadraticCurveTo(hemFrontX - 1 * s, hemY + 0.8 * s + ripple * 0.5, hemFrontX - 0.8 * s, hemY - 2.8 * s);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Draws Lv.3 General Back-Banners (靠旗) or Sovereign Flowing Silk Ribbons (無雙飄帶) */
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
      // Twin classic Peking-opera / Three Kingdoms general back-pennants (護背靠旗)
      for (const idx of [0, 1]) {
        const ang = -2.35 + idx * 0.36 + Math.sin(wavePhase + idx) * 0.05;
        const poleLen = (27 - idx * 3) * s;
        const bx = -4 * s;
        const by = sy + 2 * s;
        const tx = bx + Math.cos(ang) * poleLen;
        const ty = by + Math.sin(ang) * poleLen;

        ctx.save();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.2 * s;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 1.5 * s;
        ctx.stroke();

        // Triangular fluttering embroidered pennant
        const flutter = Math.sin(wavePhase * 1.2 + idx * 1.4) * 3.5 * s;
        ctx.fillStyle = pal.capeMain;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2 * s;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - 11 * s, ty + 3 * s + flutter);
        ctx.lineTo(bx + (tx - bx) * 0.52, by + (ty - by) * 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = pal.trimLv3;
        ctx.lineWidth = 1.0 * s;
        ctx.stroke();

        // Spear finial tip
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(tx, ty, 2.0 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      // Twin graceful floating sovereign silk ribbons (無雙仙氣飄帶) arching behind shoulders
      const ribCol =
        kind === 'guanyu'
          ? '#34d399'
          : kind === 'zhaoyun'
            ? '#7dd3fc'
            : kind === 'machao'
              ? '#fde047'
              : '#f0abfc';
      ctx.save();
      for (const side of [-1, 1]) {
        const sx = side * 6 * s;
        const c1x = side * 19 * s + Math.sin(wavePhase + side) * 3 * s;
        const c1y = sy - 16 * s + Math.cos(wavePhase * 0.9) * 2.5 * s;
        const ex = -12 * s + side * 14 * s + Math.sin(wavePhase - 1.2) * 4 * s;
        const ey = sy + 16 * s + Math.sin(wavePhase + 0.6) * 3 * s;

        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.2 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(c1x, c1y, ex, ey);
        ctx.stroke();

        ctx.strokeStyle = ribCol;
        ctx.lineWidth = 2.1 * s;
        ctx.stroke();

        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 0.85 * s;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** Sculpted 2.5D Three Kingdoms Armored Torso (or Zhuge Liang layered Crane Daoist Robe) */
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
    if (kind === 'zhuge') {
      // Flowing multi-layered Crane Daoist Robe (八卦鶴氅) with twilight silk folds & Bagua collar
      const rg = ctx.createLinearGradient(-w * 0.65, -h, w * 0.65, 16 * s);
      rg.addColorStop(0, pal.armorTop);
      rg.addColorStop(0.52, pal.armorMid);
      rg.addColorStop(1, pal.armorBot);

      // Full flowing lower robe skirt covering knees down to ankles
      const hemWave = Math.sin(wavePhase * 0.65) * 1.4 * s;
      ctx.fillStyle = rg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.55 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.56, -h * 0.92);
      ctx.quadraticCurveTo(0, -h * 1.04, w * 0.56, -h * 0.92);
      ctx.lineTo(w * 0.72 + hemWave, 16 * s);
      ctx.quadraticCurveTo(0, 19.5 * s, -w * 0.78 + hemWave, 16 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Draped vertical silk fold shadows across lower skirt for true 3D volume
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.34)';
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.28, -h * 0.14);
      ctx.quadraticCurveTo(-w * 0.36 + hemWave * 0.5, 6 * s, -w * 0.44 + hemWave, 15.5 * s);
      ctx.moveTo(w * 0.24, -h * 0.14);
      ctx.quadraticCurveTo(w * 0.32 + hemWave * 0.5, 6 * s, w * 0.38 + hemWave, 15.5 * s);
      ctx.stroke();

      // Subtle dark-ink & gold Yin-Yang Bagua medallion embroidered on lower robe panel
      ctx.strokeStyle = level >= 2 ? '#ca8a04' : '#334155';
      ctx.lineWidth = 1.0 * s;
      ctx.beginPath();
      ctx.arc(0 + hemWave * 0.45, 7.5 * s, 3.6 * s, 0, Math.PI * 2);
      ctx.stroke();

      // Robe wide trim border (dark ink Lv.1 -> sky-azure Lv.2 -> imperial gold Lv.3)
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = (level === 3 ? 2.4 : 1.8) * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.72 + hemWave, 13.5 * s);
      ctx.quadraticCurveTo(0, 16.5 * s, w * 0.66 + hemWave, 13.5 * s);
      ctx.stroke();

      // Crossed Han-style Y-lapel collar + vertical Daoist crane embroidery stripe
      ctx.strokeStyle = level >= 2 ? '#d9a420' : '#1e293b';
      ctx.lineWidth = 2.1 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.34, -h * 0.94);
      ctx.lineTo(w * 0.14, -h * 0.34);
      ctx.moveTo(w * 0.32, -h * 0.94);
      ctx.lineTo(-w * 0.04, -h * 0.56);
      ctx.stroke();

      // Layered shoulder mantle (鶴氅披肩) on Lv.2 & Lv.3
      if (level >= 2) {
        const mg = ctx.createLinearGradient(-w * 0.6, -h, w * 0.5, -h * 0.55);
        mg.addColorStop(0, level === 3 ? '#fef08a' : '#bae6fd');
        mg.addColorStop(0.55, level === 3 ? '#0f766e' : '#0369a1');
        mg.addColorStop(1, '#1e1b4b');
        ctx.fillStyle = mg;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.35 * s;
        ctx.beginPath();
        ctx.moveTo(-w * 0.62, -h * 0.88);
        ctx.quadraticCurveTo(0, -h * 1.02, w * 0.62, -h * 0.88);
        ctx.lineTo(w * 0.56, -h * 0.62);
        ctx.quadraticCurveTo(0, -h * 0.48, -w * 0.58, -h * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.0 * s;
        ctx.stroke();
      }

      // Jade-gold scholar waist belt + dangling jade pendant (玉佩)
      ctx.fillStyle = pal.sashCol;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.roundRect(-w * 0.52, -h * 0.32, w * 1.04, h * 0.17, 2 * s);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(w * 0.08, -h * 0.23, 3.0 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hanging silk jade tassel
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(w * 0.08, -h * 0.14);
      ctx.quadraticCurveTo(w * 0.12 + hemWave * 0.6, 2 * s, w * 0.06 + hemWave, 10 * s);
      ctx.stroke();
      return;
    }

    // 1) Armored skirt tassets (戰裙甲片) + central silk battle apron
    const tg = ctx.createLinearGradient(-w * 0.5, -h * 0.25, w * 0.5, 8 * s);
    tg.addColorStop(0, pal.armorMid);
    tg.addColorStop(0.65, pal.armorBot);
    tg.addColorStop(1, '#110e16');

    ctx.fillStyle = tg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -h * 0.24);
    ctx.lineTo(w * 0.54, -h * 0.24);
    ctx.lineTo(w * 0.68, 6.5 * s);
    ctx.lineTo(w * 0.18, 7.5 * s);
    ctx.lineTo(0, 3.5 * s);
    ctx.lineTo(-w * 0.2, 7.5 * s);
    ctx.lineTo(-w * 0.64, 6.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Trim along tassets on Lv.2+
    if (level >= 2) {
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.6, 5.2 * s);
      ctx.lineTo(-w * 0.2, 6.2 * s);
      ctx.moveTo(w * 0.18, 6.2 * s);
      ctx.lineTo(w * 0.63, 5.2 * s);
      ctx.stroke();
    }

    // Central embroidered battle-robe front flap (戰袍前擺)
    const flapWave = Math.sin(wavePhase * 0.7) * 1.4 * s;
    const fg = ctx.createLinearGradient(0, -h * 0.2, 0, 11 * s);
    fg.addColorStop(0, pal.clothMain);
    fg.addColorStop(1, pal.clothDark);
    ctx.fillStyle = fg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.22, -h * 0.2);
    ctx.lineTo(w * 0.24, -h * 0.2);
    ctx.lineTo(w * 0.2 + flapWave, 10.5 * s);
    ctx.lineTo(0 + flapWave * 0.8, 12.2 * s);
    ctx.lineTo(-w * 0.22 + flapWave, 10.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1.0 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.16 + flapWave * 0.8, 8.8 * s);
    ctx.lineTo(0 + flapWave * 0.8, 10.4 * s);
    ctx.lineTo(w * 0.16 + flapWave * 0.8, 8.8 * s);
    ctx.stroke();

    // 2) Main Sculpted 3D Hero Breastplate / Cuirass (魚鱗明光鎧)
    const cg = ctx.createLinearGradient(-w * 0.55, -h, w * 0.55, -h * 0.1);
    cg.addColorStop(0, pal.armorTop);
    cg.addColorStop(0.48, pal.armorMid);
    cg.addColorStop(1, pal.armorBot);

    ctx.fillStyle = cg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.58, -h * 0.94);
    ctx.quadraticCurveTo(0, -h * 1.07, w * 0.58, -h * 0.94);
    ctx.lineTo(w * 0.48, -h * 0.18);
    ctx.lineTo(-w * 0.48, -h * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Guan Yu iconic diagonal emerald war-robe draped over left chest!
    if (kind === 'guanyu') {
      const robeg = ctx.createLinearGradient(-w * 0.5, -h, w * 0.4, -h * 0.2);
      robeg.addColorStop(0, '#22c55e');
      robeg.addColorStop(0.45, '#15803d');
      robeg.addColorStop(1, '#052e16');
      ctx.fillStyle = robeg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.56, -h * 0.92);
      ctx.lineTo(w * 0.15, -h * 0.96);
      ctx.lineTo(-w * 0.08, -h * 0.22);
      ctx.lineTo(-w * 0.48, -h * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.35 * s;
      ctx.beginPath();
      ctx.moveTo(w * 0.13, -h * 0.95);
      ctx.lineTo(-w * 0.08, -h * 0.22);
      ctx.stroke();
    }

    // Intricate Han lamellar armor horizontal ribs + specular metallic edge highlights
    ctx.strokeStyle = 'rgba(12, 9, 16, 0.46)';
    ctx.lineWidth = 0.95 * s;
    for (let i = 1; i <= 3; i++) {
      const ly = -h * 0.88 + (h * 0.62 * i) / 3.4;
      ctx.beginPath();
      ctx.moveTo(-w * 0.45, ly);
      ctx.lineTo(w * 0.45, ly);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.34)';
    ctx.lineWidth = 1.05 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h * 0.85);
    ctx.lineTo(w * 0.34, -h * 0.85);
    ctx.moveTo(-w * 0.28, -h * 0.62);
    ctx.lineTo(w * 0.32, -h * 0.62);
    ctx.stroke();

    // Sculpted Ming-guang chest mirror medallion (護心鏡) — richer gold & engraved border on Lv.2 / Lv.3!
    const mg = ctx.createRadialGradient(w * 0.08, -h * 0.68, 0.5, w * 0.08, -h * 0.65, (level === 3 ? 5.6 : 4.2) * s);
    mg.addColorStop(0, '#fef9c3');
    mg.addColorStop(0.55, trimCol);
    mg.addColorStop(1, '#582406');
    ctx.fillStyle = mg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.arc(w * 0.08, -h * 0.65, (level === 3 ? 4.8 : level === 2 ? 4.1 : 3.3) * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 3) Sculpted Waist Sash & Beast-Head Gilded Belt Buckle (獅首/龍首腰帶)
    ctx.fillStyle = pal.sashCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35 * s;
    ctx.beginPath();
    ctx.roundRect(-w * 0.53, -h * 0.31, w * 1.06, h * 0.19, 2.2 * s);
    ctx.fill();
    ctx.stroke();

    const bg = ctx.createRadialGradient(w * 0.08, -h * 0.23, 0.5, w * 0.08, -h * 0.21, 4.4 * s);
    bg.addColorStop(0, '#fef08a');
    bg.addColorStop(0.55, trimCol);
    bg.addColorStop(1, '#451a03');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(w * 0.08, -h * 0.21, (level >= 2 ? 4.1 : 3.3) * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4) Sculpted Beast-Head Shoulder Pauldron (獸面吞肩) — evolves with gilded crest & wing plates on Lv.2 & Lv.3!
    const pg = ctx.createLinearGradient(-w * 0.72, -h * 1.08, w * 0.14, -h * 0.62);
    pg.addColorStop(0, level >= 2 ? '#fef08a' : '#cbd5e1');
    pg.addColorStop(0.35, level >= 2 ? trimCol : pal.armorTop);
    pg.addColorStop(1, pal.armorBot);

    ctx.fillStyle = pg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.ellipse(-w * 0.3, -h * 0.85, (level >= 2 ? w * 0.48 : w * 0.42), (level >= 2 ? h * 0.28 : h * 0.24), -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pauldron rim & Lv.3 flared sovereign shoulder fin
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.arc(-w * 0.3, -h * 0.85, w * 0.3, 0.15, Math.PI - 0.15);
    ctx.stroke();

    if (level === 3) {
      ctx.fillStyle = trimCol;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(-w * 0.68, -h * 0.92);
      ctx.lineTo(-w * 0.92, -h * 1.18);
      ctx.lineTo(-w * 0.34, -h * 1.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  /** Draws each Hero's iconic 2.5D sculpted face, beard, helm/crown & wind-blown plumes! */
  private static drawHeroHead(
    ctx: CanvasRenderingContext2D,
    kind: TdHeroKind,
    level: 1 | 2 | 3,
    pal: HeroPalette,
    trimCol: string,
    wavePhase: number,
    s: number
  ): void {
    const r = 8.4 * s;
    ctx.save();

    // Behind-head plumes & silk headband tails
    if (kind === 'guanyu') {
      this.drawFlowingCloth(ctx, -r * 0.72, -r * 0.35, 16 * s, 3.8 * s, 1.5 * s, '#15803d', '#052e16', trimCol, wavePhase, 0.2, s);
    } else if (kind === 'zhaoyun') {
      const pLen = (level === 3 ? 25 : level === 2 ? 21 : 17) * s;
      this.drawFlowingCloth(ctx, -r * 0.25, -r * 1.15, pLen, 5.4 * s, 1.6 * s, '#f8fafc', '#94a3b8', level >= 2 ? '#38bdf8' : null, wavePhase * 1.15, 0.18, s);
    } else if (kind === 'huangzhong') {
      this.drawFlowingCloth(ctx, -r * 0.25, -r * 1.15, (level === 3 ? 22 : 16) * s, 4.8 * s, 1.5 * s, '#b91c1c', '#4c0519', '#facc15', wavePhase * 1.05, 0.22, s);
    } else if (kind === 'zhuge') {
      this.drawFlowingCloth(ctx, -r * 0.62, -r * 0.25, 18 * s, 3.2 * s, 1.4 * s, '#1e293b', '#0f172a', trimCol, wavePhase * 0.85, 0.45, s);
      this.drawFlowingCloth(ctx, -r * 0.56, 0.1 * r, 14 * s, 2.4 * s, 1.1 * s, '#334155', '#0f172a', null, wavePhase * 0.85 + 1.1, 0.55, s);
    } else if (kind === 'machao') {
      // Iconic twin tall sweeping pheasant tail feathers (雙雉雞翎)!
      for (const side of [-1, 1]) {
        const sway = Math.sin(wavePhase * 1.1 + side * 0.8) * 4.5 * s;
        const len = (level === 3 ? 34 : 28) * s;
        ctx.save();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.2 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * r * 0.22, -r * 1.05);
        ctx.bezierCurveTo(
          side * r * 1.4 - 6 * s,
          -r * 2.4,
          -len * 0.55 + side * 6 * s,
          -r * 2.7 + sway,
          -len + sway * 0.9,
          -r * 1.3 + sway * 1.2
        );
        ctx.stroke();
        ctx.strokeStyle = level === 3 ? '#fef08a' : '#f59e0b';
        ctx.lineWidth = 2.1 * s;
        ctx.stroke();
        // Pheasant feather dark banding ticks
        ctx.strokeStyle = '#991b1b';
        ctx.setLineDash([2.5 * s, 3.5 * s]);
        ctx.lineWidth = 1.6 * s;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // 1) Sculpted Heroic Face with Tapered Jawline, Warm Top-Left Twilight Key Light & Cool Jaw Shadow
    const fg = ctx.createRadialGradient(r * 0.34, -r * 0.24, 1, -r * 0.08, r * 0.12, r * 1.25);
    fg.addColorStop(0, pal.skinLight);
    fg.addColorStop(0.58, pal.skinMid);
    fg.addColorStop(1, pal.skinDark);
    ctx.fillStyle = fg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(-r * 0.94, -r * 0.24);
    ctx.quadraticCurveTo(-r * 0.98, -r * 1.06, 0, -r * 1.04);
    ctx.quadraticCurveTo(r * 0.96, -r * 1.04, r * 0.96, -r * 0.16);
    ctx.quadraticCurveTo(r * 0.94, r * 0.62, r * 0.34, r * 1.02); // sculpted heroic chin
    ctx.quadraticCurveTo(-r * 0.35, r * 1.02, -r * 0.82, r * 0.48); // tapered rear jaw
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle nose-bridge shadow & dark sideburn hair for realistic 2.5D facial depth
    ctx.strokeStyle = 'rgba(65, 32, 18, 0.38)';
    ctx.lineWidth = 1.05 * s;
    ctx.beginPath();
    ctx.moveTo(r * 0.46, -r * 0.14);
    ctx.lineTo(r * 0.52, r * 0.2);
    ctx.lineTo(r * 0.38, r * 0.26);
    ctx.stroke();

    ctx.fillStyle = kind === 'huangzhong' ? '#cbd5e1' : '#1b161e';
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -r * 0.22);
    ctx.lineTo(-r * 0.56, -r * 0.22);
    ctx.lineTo(-r * 0.52, r * 0.36);
    ctx.lineTo(-r * 0.84, r * 0.24);
    ctx.closePath();
    ctx.fill();

    // 2) Expressive Almond Hero Eyes & Iconic Three Kingdoms Eyebrows
    if (kind === 'guanyu') {
      // Narrow phoenix eyes (丹鳳眼) + sweeping silkworm brows (臥蠶眉)
      ctx.strokeStyle = '#160d10';
      ctx.lineWidth = 1.65 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.1, -r * 0.1);
      ctx.quadraticCurveTo(r * 0.28, -r * 0.22, r * 0.44, -r * 0.16);
      ctx.moveTo(r * 0.56, -r * 0.16);
      ctx.quadraticCurveTo(r * 0.72, -r * 0.22, r * 0.86, -r * 0.1);
      ctx.stroke();
      ctx.lineWidth = 1.85 * s;
      ctx.beginPath();
      ctx.moveTo(r * 0.04, -r * 0.34);
      ctx.quadraticCurveTo(r * 0.26, -r * 0.44, r * 0.46, -r * 0.28);
      ctx.moveTo(r * 0.54, -r * 0.28);
      ctx.quadraticCurveTo(r * 0.72, -r * 0.44, r * 0.9, -r * 0.35);
      ctx.stroke();
    } else if (kind === 'zhuge') {
      // Calm wise almond eyes + refined arched brows
      for (const ex of [r * 0.26, r * 0.68]) {
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.ellipse(ex, -r * 0.12, 1.55 * s, 0.85 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex + 0.3 * s, -r * 0.12, 0.8 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.3 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.08, -r * 0.32);
      ctx.quadraticCurveTo(r * 0.26, -r * 0.4, r * 0.44, -r * 0.3);
      ctx.moveTo(r * 0.54, -r * 0.3);
      ctx.quadraticCurveTo(r * 0.7, -r * 0.4, r * 0.86, -r * 0.32);
      ctx.stroke();
    } else {
      // Piercing almond warrior eyes (curved upper lid + crisp sclera + dark iris) + fierce angled brows
      const eyeRy = kind === 'zhangfei' ? 1.15 * s : 0.9 * s;
      for (const [ex, rx] of [
        [r * 0.26, 1.65 * s],
        [r * 0.68, 1.4 * s],
      ] as const) {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.ellipse(ex, -r * 0.14, rx, eyeRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f0c14';
        ctx.beginPath();
        ctx.arc(ex + 0.35 * s, -r * 0.14, eyeRy * 0.86, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.05 * s;
        ctx.beginPath();
        ctx.moveTo(ex - rx, -r * 0.14);
        ctx.quadraticCurveTo(ex, -r * 0.14 - eyeRy * 1.4, ex + rx, -r * 0.14);
        ctx.stroke();
      }
      ctx.strokeStyle = kind === 'huangzhong' ? '#e2e8f0' : '#181214';
      ctx.lineWidth = (kind === 'zhangfei' ? 2.05 : 1.6) * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.04, -r * 0.38);
      ctx.lineTo(r * 0.46, -r * 0.23);
      ctx.moveTo(r * 0.52, -r * 0.23);
      ctx.lineTo(r * 0.88, -r * 0.38);
      ctx.stroke();
    }

    // 3) Iconic Beards (flowing at 60 FPS in the canyon breeze!)
    const bSway = Math.sin(wavePhase * 0.85) * 2.2 * s;
    if (kind === 'guanyu') {
      // Long glorious flowing dark beard (美髯公 — flows all the way down chest!)
      const bg = ctx.createLinearGradient(0, r * 0.2, 0, r * 2.4);
      bg.addColorStop(0, '#27232c');
      bg.addColorStop(0.6, '#141118');
      bg.addColorStop(1, '#09070c');
      ctx.fillStyle = bg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.25 * s;
      ctx.beginPath();
      ctx.moveTo(r * 0.02, r * 0.32);
      ctx.quadraticCurveTo(r * 0.78, r * 0.32, r * 0.86, r * 0.72);
      ctx.quadraticCurveTo(r * 0.75 + bSway, r * 1.72, r * 0.36 + bSway * 1.2, r * 2.38);
      ctx.quadraticCurveTo(r * 0.14 + bSway * 0.7, r * 1.65, -r * 0.05, r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Subtle glossy sheen lines in beard
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 0.8 * s;
      ctx.beginPath();
      ctx.moveTo(r * 0.42, r * 0.65);
      ctx.quadraticCurveTo(r * 0.5 + bSway * 0.7, r * 1.4, r * 0.36 + bSway, r * 1.95);
      ctx.stroke();
    } else if (kind === 'zhangfei') {
      // Wild bristling tiger-beard (燕頷虎鬚) + open warcry mouth
      ctx.fillStyle = '#18141c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, r * 0.16);
      ctx.lineTo(-r * 0.12, r * 0.92);
      ctx.lineTo(r * 0.14, r * 1.16);
      ctx.lineTo(r * 0.44, r * 1.22);
      ctx.lineTo(r * 0.74, r * 1.06);
      ctx.lineTo(r * 0.98, r * 0.68);
      ctx.lineTo(r * 0.88, r * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(r * 0.24, r * 0.36, r * 0.42, r * 0.22);
    } else if (kind === 'huangzhong') {
      // Proud flowing silver-white veteran beard (銀髯)
      const wbg = ctx.createLinearGradient(0, r * 0.2, 0, r * 1.65);
      wbg.addColorStop(0, '#f8fafc');
      wbg.addColorStop(0.65, '#cbd5e1');
      wbg.addColorStop(1, '#64748b');
      ctx.fillStyle = wbg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 0.05, r * 0.28);
      ctx.quadraticCurveTo(r * 0.82, r * 0.25, r * 0.86, r * 0.72);
      ctx.quadraticCurveTo(r * 0.68 + bSway * 0.7, r * 1.38, r * 0.34 + bSway, r * 1.68);
      ctx.quadraticCurveTo(r * 0.02 + bSway * 0.5, r * 1.25, -r * 0.1, r * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'zhuge') {
      // Refined scholar goatee
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(r * 0.28, r * 0.56);
      ctx.lineTo(r * 0.58, r * 0.56);
      ctx.lineTo(r * 0.44 + bSway * 0.4, r * 1.18);
      ctx.closePath();
      ctx.fill();
    }

    // 4) Iconic Headgear (evolves dramatically on Lv.2 & Lv.3!)
    if (kind === 'guanyu') {
      // Emerald silk general cap (幘巾) + gilded dragon forehead band + Lv.3 winged gold coronet
      const cg = ctx.createLinearGradient(0, -r * 1.35, 0, -r * 0.2);
      cg.addColorStop(0, '#22c55e');
      cg.addColorStop(0.6, '#15803d');
      cg.addColorStop(1, '#052e16');
      ctx.fillStyle = cg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.arc(0, -r * 0.26, r * 1.08, Math.PI * 0.94, Math.PI * 2.06);
      ctx.lineTo(r * 0.82, -r * 1.12);
      ctx.lineTo(-r * 0.76, -r * 1.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gold forehead band & central jade-gold seal
      ctx.fillStyle = trimCol;
      ctx.fillRect(-r * 0.96, -r * 0.52, r * 1.92, 2.6 * s);
      ctx.strokeRect(-r * 0.96, -r * 0.52, r * 1.92, 2.6 * s);

      if (level >= 2) {
        ctx.fillStyle = level === 3 ? '#fef08a' : '#34d399';
        ctx.beginPath();
        ctx.moveTo(r * 0.26, -r * 0.95);
        ctx.lineTo(r * 0.52, -r * 0.42);
        ctx.lineTo(r * 0.26, -r * 0.26);
        ctx.lineTo(0, -r * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      if (level === 3) {
        // Winged Imperial Martial-Saint Gold Coronet
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2 * s;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * r * 0.35, -r * 0.85);
          ctx.lineTo(side * r * 1.15, -r * 1.55);
          ctx.lineTo(side * r * 0.72, -r * 0.65);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (kind === 'zhangfei') {
      // Wild swept-back warrior hair + heavy iron-gold warlord diadem (Lv.3 adds twin gold war-horns!)
      ctx.fillStyle = '#18141c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.arc(-r * 0.08, -r * 0.32, r * 1.08, Math.PI * 0.85, Math.PI * 2.08);
      ctx.lineTo(-r * 1.2, -r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Iron-gold headband + central spike crest
      ctx.fillStyle = trimCol;
      ctx.fillRect(-r * 0.98, -r * 0.54, r * 1.96, 2.8 * s);
      ctx.strokeRect(-r * 0.98, -r * 0.54, r * 1.96, 2.8 * s);

      ctx.fillStyle = level === 3 ? '#fde047' : '#ef4444';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.56);
      ctx.lineTo(r * 0.22, -r * (level === 3 ? 1.55 : 1.18));
      ctx.lineTo(r * 0.45, -r * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (level === 3) {
        for (const side of [-1, 1]) {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 3.6 * s;
          ctx.beginPath();
          ctx.moveTo(side * r * 0.6, -r * 0.72);
          ctx.quadraticCurveTo(side * r * 1.25, -r * 1.2, side * r * 0.9, -r * 1.68);
          ctx.stroke();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.8 * s;
          ctx.stroke();
        }
      }
    } else if (kind === 'zhaoyun' || kind === 'huangzhong' || kind === 'machao') {
      // Sculpted Three Kingdoms Metallic War Helmet with cheek guards & signature crest!
      const hg = ctx.createLinearGradient(-r, -r * 1.35, r, 0);
      if (kind === 'zhaoyun') {
        hg.addColorStop(0, '#ffffff');
        hg.addColorStop(0.5, '#94a3b8');
        hg.addColorStop(1, '#334155');
      } else if (kind === 'machao') {
        hg.addColorStop(0, '#fef9c3');
        hg.addColorStop(0.45, '#e2e8f0');
        hg.addColorStop(1, '#ca8a04');
      } else {
        hg.addColorStop(0, '#fde047');
        hg.addColorStop(0.5, '#b45309');
        hg.addColorStop(1, '#451a03');
      }
      ctx.fillStyle = hg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.arc(0, -r * 0.25, r * 1.12, Math.PI * 0.92, Math.PI * 2.08);
      ctx.lineTo(r * 1.12, -r * 0.14);
      ctx.lineTo(-r * 1.12, -r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Helmet brow visor rim
      ctx.fillStyle = trimCol;
      ctx.fillRect(-r * 1.08, -r * 0.36, r * 2.16, 2.4 * s);
      ctx.strokeRect(-r * 1.08, -r * 0.36, r * 2.16, 2.4 * s);

      // Sculpted helmet crest (Silver Dragon / Golden Lion / Phoenix Finial)
      ctx.fillStyle = level >= 2 ? '#fef08a' : trimCol;
      ctx.beginPath();
      ctx.moveTo(-r * 0.28, -r * 1.02);
      ctx.lineTo(r * 0.22, -r * (level === 3 ? 1.72 : 1.42));
      ctx.lineTo(r * 0.62, -r * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Helmet cheek-guard plate
      ctx.fillStyle = pal.armorBot;
      ctx.beginPath();
      ctx.moveTo(-r * 0.96, -r * 0.15);
      ctx.lineTo(-r * 0.56, -r * 0.15);
      ctx.lineTo(-r * 0.44, r * 0.62);
      ctx.lineTo(-r * 0.92, r * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'zhuge') {
      // Iconic Tall Black-and-Gold Silk Strategist Crown (諸葛綸巾)!
      const kg = ctx.createLinearGradient(-r, -r * 1.9, r, -r * 0.2);
      kg.addColorStop(0, '#334155');
      kg.addColorStop(0.55, '#1e293b');
      kg.addColorStop(1, '#090d16');
      ctx.fillStyle = kg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 0.98, -r * 0.26);
      ctx.lineTo(-r * 0.78, -r * 1.72);
      ctx.quadraticCurveTo(0, -r * 1.98, r * 0.78, -r * 1.65);
      ctx.lineTo(r * 0.98, -r * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Layered folded gold silk band & jade cloud hairpin on crown
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 0.92, -r * 0.42);
      ctx.lineTo(r * 0.92, -r * 0.42);
      ctx.moveTo(-r * 0.76, -r * 1.02);
      ctx.lineTo(r * 0.76, -r * 1.02);
      ctx.stroke();

      ctx.fillStyle = level === 3 ? '#fef08a' : level === 2 ? '#38bdf8' : '#2dd4bf';
      ctx.beginPath();
      ctx.arc(r * 0.25, -r * 0.72, 2.3 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  /** Draws Guan Yu's iconic Green Dragon Crescent Blade (青龍偃月刀) */
  private static drawGuanYuBlade(
    ctx: CanvasRenderingContext2D,
    level: 1 | 2 | 3,
    pal: HeroPalette,
    trimCol: string,
    swingIntensity: number,
    s: number
  ): void {
    ctx.save();
    // Long lacquered hardwood shaft extending behind & ahead of hands
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.0 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24 * s, 0);
    ctx.lineTo(24 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.6 * s;
    ctx.stroke();

    // Brass butt-cap & gilded Dragon-Mouth collar (龍吞口)
    ctx.fillStyle = trimCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.roundRect(19 * s, -3.2 * s, 6.5 * s, 6.4 * s, 2 * s);
    ctx.fill();
    ctx.stroke();

    // Flowing crimson silk tassel tied at collar
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.moveTo(21 * s, 3 * s);
    ctx.quadraticCurveTo(18 * s, 10 * s, 13 * s, 12 * s);
    ctx.stroke();

    // Sweeping Curved Crescent Broad-Blade (偃月大刀刃)
    const edgeCol = level === 3 ? pal.bladeAccentLv3 : level === 2 ? pal.bladeAccentLv2 : pal.bladeAccentLv1;
    const bg = ctx.createLinearGradient(24 * s, -12 * s, 54 * s, 8 * s);
    bg.addColorStop(0, level >= 2 ? '#065f46' : '#475569');
    bg.addColorStop(0.55, edgeCol);
    bg.addColorStop(1, '#ffffff');

    ctx.fillStyle = bg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65 * s;
    ctx.beginPath();
    ctx.moveTo(24 * s, -2.5 * s);
    ctx.quadraticCurveTo(39 * s, -3.5 * s, 54 * s, -8.5 * s); // razor point
    ctx.quadraticCurveTo(49 * s, 6.5 * s, 35 * s, 9.2 * s); // wide curved cutting belly
    ctx.lineTo(27 * s, 4.2 * s);
    ctx.lineTo(24 * s, 2.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dragon-back notch hook & subtle Lv.2/Lv.3 metallic jade-gold blade vein (NOT a cheap blob!)
    ctx.strokeStyle = level >= 2 ? '#fef08a' : '#e2e8f0';
    ctx.lineWidth = (level === 3 ? 1.8 : 1.2) * s;
    ctx.beginPath();
    ctx.moveTo(28 * s, 1.5 * s);
    ctx.quadraticCurveTo(40 * s, 3.2 * s, 50 * s, -5.5 * s);
    ctx.stroke();

    // Crisp kinetic slash crescent arc ONLY during active swing!
    if (swingIntensity > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = level >= 2 ? `rgba(52, 211, 153, ${swingIntensity * 0.85})` : `rgba(226, 232, 240, ${swingIntensity * 0.7})`;
      ctx.lineWidth = (5 + swingIntensity * 5) * s;
      ctx.beginPath();
      ctx.arc(10 * s, 0, 44 * s, -1.1, 0.35);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Draws Zhang Fei's Eighteen-Foot Serpent Spear (丈八蛇矛) */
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
    ctx.lineWidth = 4.8 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26 * s, 0);
    ctx.lineTo(22 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = '#3f2e25';
    ctx.lineWidth = 2.4 * s;
    ctx.stroke();

    // Crimson horsehair spear tassel
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(19 * s, 1.5 * s);
    ctx.lineTo(14 * s, 9.5 * s);
    ctx.lineTo(22 * s, 8.2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gilded cross-collar
    ctx.fillStyle = trimCol;
    ctx.fillRect(19 * s, -3.5 * s, 4.5 * s, 7 * s);
    ctx.strokeRect(19 * s, -3.5 * s, 4.5 * s, 7 * s);

    // Undulating Wavy Snake-Blade Spearhead!
    const edgeCol = level === 3 ? pal.bladeAccentLv3 : level === 2 ? pal.bladeAccentLv2 : pal.bladeAccentLv1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6.2 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(23 * s, 0);
    ctx.quadraticCurveTo(28 * s, -4.5 * s, 33 * s, 0);
    ctx.quadraticCurveTo(38 * s, 4.5 * s, 43 * s, 0);
    ctx.quadraticCurveTo(47 * s, -3.2 * s, 53 * s, 0);
    ctx.stroke();

    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = 3.2 * s;
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1 * s;
    ctx.stroke();

    if (swingIntensity > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(251, 146, 60, ${swingIntensity * 0.85})`;
      ctx.lineWidth = (4 + swingIntensity * 4) * s;
      ctx.beginPath();
      ctx.moveTo(24 * s, 0);
      ctx.lineTo(62 * s, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Draws Zhao Yun's Dragon Gall Silver Spear or Ma Chao's Tiger-Head Gilded Lance */
  private static drawDragonLance(
    ctx: CanvasRenderingContext2D,
    kind: 'zhaoyun' | 'machao',
    level: 1 | 2 | 3,
    pal: HeroPalette,
    trimCol: string,
    swingIntensity: number,
    s: number
  ): void {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.4 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26 * s, 0);
    ctx.lineTo(24 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = kind === 'zhaoyun' ? '#cbd5e1' : '#ca8a04';
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();

    // Flowing silk spear tassel (royal azure for Zhao Yun, crimson-gold for Ma Chao)
    ctx.fillStyle = kind === 'zhaoyun' ? '#2563eb' : '#dc2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.05 * s;
    ctx.beginPath();
    ctx.moveTo(21 * s, 1.5 * s);
    ctx.lineTo(15 * s, 10 * s);
    ctx.lineTo(23 * s, 8.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ornate Dragon / Tiger Head Collar
    ctx.fillStyle = trimCol;
    ctx.beginPath();
    ctx.ellipse(23.5 * s, 0, 3.6 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Leaf-shaped Forged Spearhead
    const edgeCol = level === 3 ? pal.bladeAccentLv3 : level === 2 ? pal.bladeAccentLv2 : pal.bladeAccentLv1;
    const sg = ctx.createLinearGradient(25 * s, -5 * s, 54 * s, 5 * s);
    sg.addColorStop(0, kind === 'machao' && level >= 2 ? '#eab308' : '#64748b');
    sg.addColorStop(0.5, edgeCol);
    sg.addColorStop(1, '#ffffff');
    ctx.fillStyle = sg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(25 * s, -2.5 * s);
    ctx.quadraticCurveTo(35 * s, -6.2 * s, 54 * s, 0);
    ctx.quadraticCurveTo(35 * s, 6.2 * s, 25 * s, 2.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Center ridge glint
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(28 * s, 0);
    ctx.lineTo(50 * s, 0);
    ctx.stroke();

    if (swingIntensity > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle =
        kind === 'zhaoyun'
          ? `rgba(125, 211, 252, ${swingIntensity * 0.85})`
          : `rgba(253, 224, 71, ${swingIntensity * 0.85})`;
      ctx.lineWidth = (3.8 + swingIntensity * 4) * s;
      ctx.beginPath();
      ctx.moveTo(26 * s, 0);
      ctx.lineTo(64 * s, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Draws Zhuge Liang's layered Crane Feather Fan (白羽扇) — evolves color cleanly Lv.1 -> Lv.2 -> Lv.3! */
  private static drawFeatherFan(
    ctx: CanvasRenderingContext2D,
    level: 1 | 2 | 3,
    wavePhase: number,
    swingIntensity: number,
    s: number
  ): void {
    ctx.save();
    // Carved sandalwood / jade fan handle
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4 * s, 0);
    ctx.lineTo(8 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = level >= 2 ? '#eab308' : '#78350f';
    ctx.lineWidth = 1.6 * s;
    ctx.stroke();

    // 7 overlapping sculpted crane feathers fanning out in 2.5D!
    const fCol1 = level === 3 ? '#fef08a' : level === 2 ? '#bae6fd' : '#ffffff';
    const fCol2 = level === 3 ? '#e879f9' : level === 2 ? '#38bdf8' : '#cbd5e1';
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.21 + Math.sin(wavePhase * 1.4 + i) * 0.025;
      const len = (17.5 - Math.abs(i) * 1.3) * s;
      ctx.save();
      ctx.translate(6 * s, 0);
      ctx.rotate(a);
      const fg = ctx.createLinearGradient(0, 0, len, 0);
      fg.addColorStop(0, fCol2);
      fg.addColorStop(0.55, fCol1);
      fg.addColorStop(1, '#ffffff');
      ctx.fillStyle = fg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.58, -3.4 * s, len, 0);
      ctx.quadraticCurveTo(len * 0.58, 3.4 * s, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (swingIntensity > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = level === 3 ? `rgba(254, 240, 138, ${swingIntensity * 0.85})` : `rgba(56, 189, 248, ${swingIntensity * 0.85})`;
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.arc(8 * s, 0, 22 * s, -0.95, 0.95);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Main 60 FPS Entry Point: Renders a fully articulated, 3D-shaded Shu Hero standing planted
   * on top of a carved pedestal at local foot origin (0, 0), facing +X natively.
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

    // Fixed uniform Lv.2 physical stature across ALL levels (ZERO size bloat on upgrade!)
    const legLen = (kind === 'zhaoyun' ? 20.0 : kind === 'zhangfei' ? 18.5 : 19.2) * s;
    const torsoW = (kind === 'zhangfei' ? 23.0 : kind === 'guanyu' ? 21.5 : kind === 'zhuge' ? 19.2 : 20.4) * s;
    const torsoH = (kind === 'zhuge' ? 25.5 : kind === 'guanyu' ? 25.0 : 24.2) * s;

    // 1) Continuous 60 FPS Kinematic Phase Evaluation (Idle / Wind-up / Strike / Recovery / Ultimate Cast)
    const t = nowSec * 3.1 + h.pos.x * 0.03 + h.pos.y * 0.02;
    const idleBreath = Math.sin(t) + 0.25 * Math.sin(t * 2);
    const wavePhase = nowSec * 5.2 + h.pos.x * 0.05;

    let torsoLean = Math.sin(t * 0.55) * 0.028;
    let hipDrop = idleBreath * 0.8 * s;
    let bodyShiftX = 0;
    let attackArc = 0; // -1 = coiled back, 0 = guard ready, +1 = full strike extension
    let swingIntensity = 0; // kinetic motion smear intensity (0..1)
    let bowDraw = 0; // Huang Zhong string pull (0..1)

    if (h.castAnim > 0.05) {
      // Heroic Ultimate Surge Pose — weapon/fan raised skyward!
      const c = Math.sin(Math.min(1, h.castAnim * 1.4) * Math.PI * 0.5);
      torsoLean = -0.14 * c;
      hipDrop = -2.2 * s * c;
      attackArc = -1.15 * c;
      bowDraw = c;
      swingIntensity = c * 0.65;
    } else if (h.attackAnim > 0.76) {
      // Stage 1: Coiled Wind-up Anticipation
      const p = (1 - h.attackAnim) / 0.24;
      const ease = 1 - Math.pow(1 - p, 3);
      torsoLean = -0.18 * ease;
      hipDrop = 2.6 * s * ease;
      bodyShiftX = -2.5 * s * ease;
      attackArc = -1.0 * ease;
      bowDraw = ease;
    } else if (h.attackAnim > 0.22) {
      // Stage 2: Explosive Forward Strike & Follow-through!
      const p = (0.76 - h.attackAnim) / 0.54; // 0 -> 1
      const snap = Math.sin(Math.min(1, p * 2.5) * Math.PI * 0.5);
      const decay = Math.pow(1 - p, 1.25);
      torsoLean = -0.18 * (1 - snap) + 0.24 * snap * decay;
      hipDrop = 2.2 * s * decay;
      bodyShiftX = 4.2 * s * snap * decay;
      attackArc = -1.0 + 2.25 * snap;
      swingIntensity = p < 0.45 ? (1 - p / 0.45) : 0;
      bowDraw = p < 0.14 ? 1 - p / 0.14 : 0; // Bowstring snaps cleanly at release!
    } else if (h.attackAnim > 0) {
      // Stage 3: Elastic Spring Return to Guard
      const p = h.attackAnim / 0.22;
      const ease = p * p;
      torsoLean = 0.08 * ease;
      attackArc = 0.4 * ease;
    }

    const hipY = -legLen + hipDrop;

    // 2) Planted Armored Boots & Articulated 2-Joint Stance Legs (100% locked onto stone dais!)
    const farFootX = -8.5 * s;
    const nearFootX = 8.5 * s;
    const farKneeX = farFootX * 0.4 + 2.8 * s + bodyShiftX * 0.45;
    const farKneeY = hipY * 0.48 + 1.2 * s;
    const nearKneeX = nearFootX * 0.62 + 3.2 * s + bodyShiftX * 0.55;
    const nearKneeY = hipY * 0.48 + 0.6 * s;

    // --- DEPTH LAYER 1: Lv.3 Sovereign Back-Banners / Ribbons + Flowing War Cape ---
    if (level === 3) {
      this.drawLv3BackRegalia(ctx, kind, hipY, torsoH, pal, wavePhase + (swingIntensity > 0 ? 1.5 : 0), s);
    }

    const capeDrop = (kind === 'zhuge' ? 34 : level === 3 ? 38 : 34) * s;
    const billow = Math.max(0, swingIntensity) + (h.castAnim > 0 ? h.castAnim * 0.65 : 0);
    this.drawDrapedCape(
      ctx,
      -torsoW * 0.24 + bodyShiftX * 0.45,
      hipY - torsoH * 0.92,
      capeDrop,
      billow,
      pal.capeMain,
      pal.capeDark,
      level >= 2 ? pal.capeTrim : null,
      wavePhase + swingIntensity * 2.2,
      s
    );

    // Huang Zhong back leather quiver bristling with feathered arrows!
    if (kind === 'huangzhong') {
      ctx.save();
      ctx.translate(-torsoW * 0.42 + bodyShiftX * 0.6, hipY - torsoH * 0.72);
      ctx.rotate(-0.35 + torsoLean * 0.5);
      ctx.fillStyle = '#5c2b14';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.roundRect(-4 * s, -12 * s, 8 * s, 21 * s, 2.5 * s);
      ctx.fill();
      ctx.stroke();
      for (const fx of [-2.4, 0, 2.4]) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.3 * s;
        ctx.beginPath();
        ctx.moveTo(fx * s, -12 * s);
        ctx.lineTo(fx * 1.4 * s, -19 * s);
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(fx * 1.4 * s - 1.2 * s, -20 * s, 2.4 * s, 3.2 * s);
      }
      ctx.restore();
    }

    // --- DEPTH LAYER 2: Far Leg (darker shaded for 2.5D volume) ---
    if (kind !== 'zhuge') {
      this.drawArmoredLimb(
        ctx,
        -3.5 * s + bodyShiftX * 0.5,
        hipY,
        farKneeX,
        farKneeY,
        farFootX,
        0,
        6.8 * s,
        5.6 * s,
        pal.armorBot,
        '#2a252f',
        trimCol,
        s,
        true,
        '#18141c'
      );
    } else {
      // Zhuge Liang cloud boots subtly peeking beneath his flowing Daoist crane robe
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.ellipse(-4.5 * s, 0, 5.2 * s, 2.6 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(5.5 * s, 0.5 * s, 5.4 * s, 2.7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // --- DEPTH LAYER 3: Far Arm (Bow Arm for Huang Zhong / Spell-Seal Arm for Zhuge / Grip Arm for Melee) ---
    const shoulderY = hipY - torsoH * 0.8;
    const farShX = torsoW * 0.28 + bodyShiftX;
    ctx.save();
    ctx.translate(farShX, shoulderY);
    if (kind === 'huangzhong') {
      // Extended steady bow-arm holding the Ten-Thousand-Stone Recurve Bow (萬石雕弓)!
      const aimAngle = -0.1 + torsoLean * 0.5;
      ctx.rotate(aimAngle);
      this.drawArmoredLimb(ctx, 0, 0, 8 * s, 2 * s, 17 * s, -1 * s, 5.2 * s, 4.4 * s, pal.armorBot, pal.armorMid, trimCol, s, false, pal.skinMid);

      // Carved Recurve Bow flexing dynamically as bowDraw increases!
      const flex = bowDraw * 4.5 * s;
      const bx = 17.5 * s;
      const by = -1 * s;
      const topTipX = bx - 5 * s - flex;
      const topTipY = by - 19 * s + flex * 0.35;
      const botTipX = bx - 5 * s - flex;
      const botTipY = by + 19 * s - flex * 0.35;
      const stringPullX = bx - 5 * s - bowDraw * 13 * s;

      // Taut bowstring
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(topTipX, topTipY);
      ctx.lineTo(stringPullX, by);
      ctx.lineTo(botTipX, botTipY);
      ctx.stroke();

      // Carved dragon-horn recurve bow limbs
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.2 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(topTipX, topTipY);
      ctx.quadraticCurveTo(bx + 5 * s, by - 9 * s, bx, by);
      ctx.quadraticCurveTo(bx + 5 * s, by + 9 * s, botTipX, botTipY);
      ctx.stroke();

      ctx.strokeStyle = level === 3 ? '#fef08a' : level === 2 ? '#facc15' : '#b45309';
      ctx.lineWidth = 2.6 * s;
      ctx.stroke();

      // Nocked glowing arrow on the string while drawing!
      if (bowDraw > 0.08) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.0 * s;
        ctx.beginPath();
        ctx.moveTo(stringPullX, by);
        ctx.lineTo(stringPullX + 26 * s, by);
        ctx.stroke();
        ctx.strokeStyle = level >= 2 ? '#fef08a' : '#f59e0b';
        ctx.lineWidth = 1.5 * s;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(stringPullX + 29 * s, by);
        ctx.lineTo(stringPullX + 23 * s, by - 2.6 * s);
        ctx.lineTo(stringPullX + 23 * s, by + 2.6 * s);
        ctx.closePath();
        ctx.fill();
      }
    } else if (kind === 'zhuge') {
      // Left hand posed forward in Daoist Sword-Finger Seal (劍指)
      const sealRot = -0.35 - attackArc * 0.22;
      ctx.rotate(sealRot);
      this.drawArmoredLimb(ctx, 0, 0, 6.5 * s, 5.5 * s, 13.5 * s, 1.5 * s, 5.8 * s, 5.2 * s, '#e2e8f0', '#cbd5e1', trimCol, s, false, pal.skinLight);
    } else {
      // Melee off-hand supporting grip or counter-balance arm
      const farSwing = -0.35 + attackArc * 0.72;
      ctx.rotate(farSwing);
      this.drawArmoredLimb(ctx, 0, 0, 6 * s, 5.5 * s, 12.5 * s, 4 * s, 5.0 * s, 4.2 * s, pal.armorBot, pal.armorMid, trimCol, s, false, pal.skinMid);
    }
    ctx.restore();

    // --- DEPTH LAYER 4: Near Leg (brighter highlighted greave for crisp 3D depth) ---
    if (kind !== 'zhuge') {
      this.drawArmoredLimb(
        ctx,
        3.2 * s + bodyShiftX * 0.5,
        hipY,
        nearKneeX,
        nearKneeY,
        nearFootX,
        0,
        7.0 * s,
        5.8 * s,
        pal.armorMid,
        pal.armorTop,
        trimCol,
        s,
        true,
        '#27202b'
      );
    }

    // --- DEPTH LAYER 5: Sculpted 3D Armored Torso / Robe + Head / Helm / Plumes ---
    ctx.save();
    ctx.translate(bodyShiftX, hipY);
    ctx.rotate(torsoLean);
    this.drawHeroTorso(ctx, kind, level, torsoW, torsoH, pal, trimCol, wavePhase, s);

    // Head perched cleanly on armored collar
    ctx.save();
    ctx.translate(1.2 * s, -torsoH - 7.0 * s + idleBreath * 0.35 * s);
    ctx.rotate(-torsoLean * 0.55);
    this.drawHeroHead(ctx, kind, level, pal, trimCol, wavePhase, s);
    ctx.restore();

    // --- DEPTH LAYER 6: Near Weapon Arm + Iconic Hero Weapon (Full 60 FPS Choreography!) ---
    ctx.save();
    ctx.translate(-torsoW * 0.24, -torsoH * 0.8);

    if (kind === 'guanyu') {
      // Statuesque Guan Yu guard stance: Crescent Blade gleaming proudly upward-forward -> full sweeping cleave!
      const armRot = -0.22 + attackArc * 0.96 + Math.sin(t * 0.7) * 0.04;
      ctx.rotate(armRot);
      this.drawArmoredLimb(ctx, 0, 0, 6 * s, 7.5 * s, 14 * s, 4.5 * s, 5.6 * s, 4.8 * s, pal.armorMid, pal.armorTop, trimCol, s, false, pal.skinMid);
      ctx.save();
      ctx.translate(14 * s, 4.5 * s);
      ctx.rotate(-0.92 + attackArc * 0.78);
      this.drawGuanYuBlade(ctx, level, pal, trimCol, swingIntensity, s);
      ctx.restore();
    } else if (kind === 'zhangfei') {
      // Brutal coiled Serpent Spear thrust & shockwave lunge!
      const thrustX = Math.max(-4, attackArc * 9.5) * s;
      const armRot = 0.08 + attackArc * 0.14 + Math.sin(t * 0.9) * 0.04;
      ctx.rotate(armRot);
      this.drawArmoredLimb(ctx, 0, 0, 4 * s + thrustX * 0.4, 8 * s, 13 * s + thrustX, 6.5 * s, 6.2 * s, 5.2 * s, pal.armorMid, pal.armorTop, trimCol, s, false, pal.skinMid);
      ctx.save();
      ctx.translate(13 * s + thrustX, 6.5 * s);
      ctx.rotate(-0.14 + attackArc * 0.08);
      this.drawSerpentSpear(ctx, level, pal, trimCol, swingIntensity, s);
      ctx.restore();
    } else if (kind === 'zhaoyun' || kind === 'machao') {
      // Agile Dragon Spear multi-thrust (Zhao Yun) or Overhead Lion-Lance Smash (Ma Chao)!
      const isSmash = kind === 'machao';
      const thrustX = isSmash ? attackArc * 4.5 * s : Math.max(-4, attackArc * 10.5) * s;
      const armRot = isSmash ? -0.45 + attackArc * 1.12 : -0.05 + attackArc * 0.22;
      ctx.rotate(armRot + Math.sin(t * 0.85) * 0.04);
      this.drawArmoredLimb(ctx, 0, 0, 5.5 * s + thrustX * 0.35, 7.5 * s, 13.5 * s + thrustX, 5.2 * s, 5.2 * s, 4.5 * s, pal.armorMid, pal.armorTop, trimCol, s, false, pal.skinMid);
      ctx.save();
      ctx.translate(13.5 * s + thrustX, 5.2 * s);
      ctx.rotate(isSmash ? -0.35 + attackArc * 0.35 : -0.12 + attackArc * 0.06);
      this.drawDragonLance(ctx, kind, level, pal, trimCol, swingIntensity, s);
      ctx.restore();
    } else if (kind === 'huangzhong') {
      // Right drawing hand pulling bowstring smoothly back to cheek!
      const pull = bowDraw * 12 * s;
      const handX = 16 * s - pull;
      const handY = 2.5 * s - bowDraw * 3.5 * s;
      const elbX = 3 * s - pull * 0.65;
      const elbY = 6.5 * s - bowDraw * 4.5 * s;
      this.drawArmoredLimb(ctx, 0, 0, elbX, elbY, handX, handY, 5.4 * s, 4.6 * s, pal.armorMid, pal.armorTop, trimCol, s, false, pal.skinMid);
    } else if (kind === 'zhuge') {
      // Graceful Crane Feather Fan flourish sweeping outward!
      const fanRot = -0.3 + attackArc * 0.82 + Math.sin(t * 0.9) * 0.06;
      ctx.rotate(fanRot);
      // Wide draped twilight Daoist silk sleeve
      ctx.fillStyle = pal.armorTop;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.moveTo(0, -3.5 * s);
      ctx.lineTo(13 * s, -1.5 * s);
      ctx.lineTo(12 * s, 8.5 * s);
      ctx.lineTo(1 * s, 6.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(12.2 * s, -1.2 * s);
      ctx.lineTo(11.4 * s, 8.0 * s);
      ctx.stroke();

      ctx.fillStyle = pal.skinLight;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1 * s;
      ctx.beginPath();
      ctx.arc(13.5 * s, 2.5 * s, 2.7 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.translate(14.5 * s, 2.0 * s);
      ctx.rotate(-0.45 + attackArc * 0.35);
      this.drawFeatherFan(ctx, level, wavePhase, swingIntensity, s);
      ctx.restore();
    }

    ctx.restore(); // end near weapon arm
    ctx.restore(); // end torso + head
  }
}
