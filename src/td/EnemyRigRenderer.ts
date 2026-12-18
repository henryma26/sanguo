import type { EnemyEntity, TdCorpse } from './types';

const INK = '#0c0910';

/**
 * High-craft 60 FPS Articulated 2.5D Skeletal Renderer for Yellow Turban troops,
 * 4-legged galloping warhorses, and Hero-scaled Boss warlords!
 *
 * Eliminates low-FPS sprite-flipbook jitter & "gliding cardboard" feel by driving
 * 2-segment bending knees, planted boots, swinging weapon arms, billowing cloth
 * physics, and collapsing death poses continuously at 60 FPS!
 */
export class EnemyRigRenderer {
  /** Draws a smooth 2-segment articulated limb (thigh+shin+boot or upper-arm+forearm) with dark ink outline */
  private static drawLimb(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    w1: number,
    w2: number,
    upperColor: string,
    lowerColor: string,
    bootColor?: string
  ): void {
    // Ink outline pass
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = w1 + 2.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.lineWidth = w2 + 2.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Inner shaded fill pass
    ctx.strokeStyle = upperColor;
    ctx.lineWidth = w1;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.strokeStyle = lowerColor;
    ctx.lineWidth = w2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Boot / foot sole planted on ground
    if (bootColor) {
      ctx.fillStyle = bootColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(x2 + w2 * 0.35, y2 + 0.5, w2 * 0.78, w2 * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  /** Computes 2-joint leg (hip -> knee -> foot) for a smooth forward-walking stride with real knee bend! */
  private static calcWalkLeg(
    hipX: number,
    hipY: number,
    phase: number,
    strideX: number,
    liftY: number,
    legLen: number
  ): { kx: number; ky: number; fx: number; fy: number } {
    // Ground contact phase: sin(phase) <= 0 => foot slides backward planted flat on flagstones!
    // Swing phase: sin(phase) > 0 => foot lifts in smooth arc & knee bends forward!
    const swing = Math.sin(phase);
    const fx = hipX - Math.cos(phase) * strideX;
    const fy = hipY + legLen - (swing > 0 ? swing * liftY : 0);

    // Analytic 2-bone knee bend biasing knee slightly forward (+X)
    const mx = (hipX + fx) * 0.5;
    const my = (hipY + fy) * 0.5;
    const dist = Math.hypot(fx - hipX, fy - hipY);
    const bend = Math.max(0.18, 1 - dist / (legLen * 1.16)) * legLen * 0.44 + (swing > 0 ? swing * legLen * 0.16 : 0);
    const kx = mx + bend;
    const ky = my - Math.max(0, swing) * liftY * 0.25;
    return { kx, ky, fx, fy };
  }

  /** Draws flowing multi-segment fluttering cloth/cape/headband ribbon at 60 FPS */
  private static drawRibbon(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    len: number,
    widthStart: number,
    widthEnd: number,
    color: string,
    trimColor: string | null,
    wavePhase: number,
    droop = 0.25
  ): void {
    const x1 = ax - len * 0.45;
    const y1 = ay + len * droop * 0.4 + Math.sin(wavePhase) * len * 0.14;
    const x2 = ax - len;
    const y2 = ay + len * droop + Math.sin(wavePhase - 1.3) * len * 0.22;

    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay - widthStart * 0.5);
    ctx.quadraticCurveTo(x1, y1 - (widthStart + widthEnd) * 0.26, x2, y2 - widthEnd * 0.5);
    ctx.lineTo(x2 - widthEnd * 0.35, y2);
    ctx.lineTo(x2, y2 + widthEnd * 0.5);
    ctx.quadraticCurveTo(x1, y1 + (widthStart + widthEnd) * 0.26, ax, ay + widthStart * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (trimColor) {
      ctx.strokeStyle = trimColor;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(ax - 1, ay + widthStart * 0.32);
      ctx.quadraticCurveTo(x1, y1 + (widthStart + widthEnd) * 0.18, x2 + 1, y2 + widthEnd * 0.32);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Draws a richly shaded metallic-armor torso with painted lamellar scale grid, antique ochre sash & specular rim */
  private static drawArmorTorso(
    ctx: CanvasRenderingContext2D,
    s: number,
    w: number,
    h: number,
    topCol: string,
    botCol: string,
    sashCol: string,
    trimCol: string,
    isBoss: boolean
  ): void {
    const g = ctx.createLinearGradient(-w * 0.4, -h, w * 0.5, 4 * s);
    g.addColorStop(0, topCol);
    g.addColorStop(0.45, botCol);
    g.addColorStop(1, '#141118');

    // Layered armored skirt tassets with split front flap
    ctx.fillStyle = botCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, -h * 0.22);
    ctx.lineTo(w * 0.52, -h * 0.22);
    ctx.lineTo(w * 0.64, 4.5 * s);
    ctx.lineTo(w * 0.16, 5.5 * s);
    ctx.lineTo(0, 2.5 * s);
    ctx.lineTo(-w * 0.18, 5.5 * s);
    ctx.lineTo(-w * 0.6, 4.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tattered yellow-turban under-cloth apron peeking between tassets
    ctx.fillStyle = sashCol;
    ctx.beginPath();
    ctx.moveTo(-w * 0.16, -h * 0.15);
    ctx.lineTo(w * 0.2, -h * 0.15);
    ctx.lineTo(w * 0.14, 6.5 * s);
    ctx.lineTo(-w * 0.04, 4.5 * s);
    ctx.lineTo(-w * 0.18, 6.8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main chest cuirass with sculpted tapered waist
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-w * 0.54, -h * 0.92);
    ctx.quadraticCurveTo(0, -h * 1.04, w * 0.54, -h * 0.92);
    ctx.lineTo(w * 0.46, -h * 0.18);
    ctx.lineTo(-w * 0.46, -h * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Detailed Han lamellar scale grid & metallic rim highlight
    ctx.strokeStyle = 'rgba(12, 9, 16, 0.5)';
    ctx.lineWidth = 0.9 * s;
    for (let i = 1; i <= 3; i++) {
      const ly = -h * 0.88 + (h * 0.62 * i) / 3.4;
      ctx.beginPath();
      ctx.moveTo(-w * 0.44, ly);
      ctx.lineTo(w * 0.44, ly);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 236, 196, 0.24)';
    ctx.lineWidth = 1.0 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h * 0.84);
    ctx.lineTo(w * 0.32, -h * 0.84);
    ctx.moveTo(-w * 0.3, -h * 0.62);
    ctx.lineTo(w * 0.34, -h * 0.62);
    ctx.stroke();

    // Antique ochre waist sash + ornate bronze/gold beast-head belt buckle
    ctx.fillStyle = sashCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, -h * 0.3, w * 1.0, h * 0.19, 2 * s);
    ctx.fill();
    ctx.stroke();

    const bkg = ctx.createRadialGradient(w * 0.08, -h * 0.22, 0.5, w * 0.08, -h * 0.2, (isBoss ? 4.2 : 2.8) * s);
    bkg.addColorStop(0, '#fef08a');
    bkg.addColorStop(0.55, trimCol);
    bkg.addColorStop(1, '#451a03');
    ctx.fillStyle = bkg;
    ctx.beginPath();
    ctx.arc(w * 0.08, -h * 0.2, (isBoss ? 3.8 : 2.5) * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Layered Spiked Shoulder Pauldron (near side) with bronze rim & metallic specular glint
    const pg = ctx.createLinearGradient(-w * 0.6, -h, w * 0.1, -h * 0.65);
    pg.addColorStop(0, '#94a3b8');
    pg.addColorStop(0.35, topCol);
    pg.addColorStop(1, '#1c1917');
    ctx.fillStyle = pg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.ellipse(-w * 0.28, -h * 0.84, w * 0.42, h * 0.25, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.arc(-w * 0.28, -h * 0.84, w * 0.28, 0.15, Math.PI - 0.15);
    ctx.stroke();

    if (isBoss) {
      // Twin iron shoulder spikes for Boss warlords
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1 * s;
      for (const sx of [-0.46, -0.18]) {
        ctx.beginPath();
        ctx.moveTo(w * sx - 2 * s, -h * 0.96);
        ctx.lineTo(w * sx, -h * 1.24);
        ctx.lineTo(w * sx + 2.2 * s, -h * 0.96);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  /** Draws a richly shaded 2.5D head (turban + helmet cheek-guards / shadow hood with glowing amber eyes / horned Boss helm) */
  private static drawHead(
    ctx: CanvasRenderingContext2D,
    s: number,
    kind: EnemyEntity['kind'],
    wavePhase: number
  ): void {
    const isBoss = kind === 'boss_dengmao' || kind === 'boss_chengyuanzhi';
    const r = (isBoss ? 8.2 : 6.7) * s;

    ctx.save();
    // Fluttering antique-ochre turban tails behind head
    if (kind !== 'boss_chengyuanzhi') {
      const ribbonCol = kind === 'yt_elite' ? '#ca9620' : '#b88622';
      this.drawRibbon(ctx, -r * 0.7, -r * 0.35, (isBoss ? 14 : 11) * s, 3.2 * s, 1.4 * s, ribbonCol, '#713f12', wavePhase, 0.15);
      this.drawRibbon(ctx, -r * 0.65, -r * 0.1, (isBoss ? 11 : 8.5) * s, 2.4 * s, 1.0 * s, '#8a6016', null, wavePhase + 1.1, 0.35);
    }

    if (kind === 'yt_archer') {
      // Sculpted dark shadow cowl hood with shadowed face & glowing amber talisman eyes!
      const hg = ctx.createLinearGradient(-r, -r, r, r);
      hg.addColorStop(0, '#3f3f46');
      hg.addColorStop(0.5, '#23232b');
      hg.addColorStop(1, '#121217');
      ctx.fillStyle = hg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.moveTo(-r * 1.18, r * 0.48);
      ctx.quadraticCurveTo(-r * 1.25, -r * 1.15, 0, -r * 1.15);
      ctx.quadraticCurveTo(r * 1.1, -r * 1.05, r * 1.05, r * 0.08);
      ctx.lineTo(r * 0.65, r * 0.75);
      ctx.lineTo(-r * 0.88, r * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Deep shadowed face cavity under hood + sharp glowing amber eyes
      ctx.fillStyle = '#0d0b10';
      ctx.beginPath();
      ctx.ellipse(r * 0.34, r * 0.12, r * 0.56, r * 0.55, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(r * 0.28, r * 0.02, 1.5 * s, 0.9 * s, -0.15, 0, Math.PI * 2);
      ctx.ellipse(r * 0.62, r * 0.02, 1.3 * s, 0.85 * s, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Antique ochre neck scarf wrap
      ctx.fillStyle = '#b88622';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.78, r * 0.86, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Sculpted face skin with warm directional twilight highlight + jaw shadow
    const fg = ctx.createRadialGradient(r * 0.3, -r * 0.22, 1, 0, 0, r * 1.08);
    fg.addColorStop(0, '#e5b389');
    fg.addColorStop(0.65, '#b8825a');
    fg.addColorStop(1, '#7c5136');
    ctx.fillStyle = fg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sculpted fierce eyes (white sclera glint + dark iris) & angled battle-brows
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(r * 0.16, -r * 0.18, 2.3 * s, 1.5 * s);
    ctx.fillRect(r * 0.54, -r * 0.18, 1.9 * s, 1.4 * s);
    ctx.fillStyle = '#140f14';
    ctx.fillRect(r * 0.24, -r * 0.18, 1.3 * s, 1.5 * s);
    ctx.fillRect(r * 0.6, -r * 0.18, 1.2 * s, 1.4 * s);
    ctx.strokeStyle = '#1b1414';
    ctx.lineWidth = 1.45 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.06, -r * 0.38);
    ctx.lineTo(r * 0.44, -r * 0.24);
    ctx.moveTo(r * 0.52, -r * 0.25);
    ctx.lineTo(r * 0.84, -r * 0.38);
    ctx.stroke();

    // Sculpted full beard for Shield Brute, Elite & Bosses
    if (kind === 'yt_shield' || kind === 'yt_elite' || isBoss) {
      const bg = ctx.createLinearGradient(0, 0, 0, r * 1.1);
      bg.addColorStop(0, '#2e2421');
      bg.addColorStop(1, '#140f0e');
      ctx.fillStyle = bg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.arc(r * 0.22, r * 0.34, r * 0.74, -0.08, Math.PI + 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (kind === 'boss_dengmao') {
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(r * 0.18, r * 0.26, r * 0.42, r * 0.19);
      }
    }

    // Headgear per unit type!
    if (kind === 'boss_chengyuanzhi') {
      // Ornate Dark-Gold Horned Demon General Helmet + crimson plume + cheek guards!
      this.drawRibbon(ctx, -r * 0.3, -r * 1.1, 15 * s, 4.5 * s, 1.5 * s, '#991b1b', '#eab308', wavePhase * 1.1, 0.2);
      const hg = ctx.createLinearGradient(0, -r * 1.3, 0, 0);
      hg.addColorStop(0, '#64748b');
      hg.addColorStop(0.5, '#292524');
      hg.addColorStop(1, '#ca8a04');
      ctx.fillStyle = hg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.arc(0, -r * 0.25, r * 1.1, Math.PI, 0);
      ctx.lineTo(r * 1.1, 0);
      ctx.lineTo(-r * 1.1, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Twin curved golden demon horns with dark ink outline!
      for (const side of [-1, 1]) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.2 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * r * 0.62, -r * 0.74);
        ctx.quadraticCurveTo(side * r * 1.38, -r * 1.32, side * r * 0.9, -r * 1.88);
        ctx.stroke();
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2.3 * s;
        ctx.stroke();
      }

      // Golden forehead jewel
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(r * 0.28, -r * 0.42, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Folded antique-ochre Yellow Turban headscarf with layered cloth crease + dark topknot
      const tg = ctx.createLinearGradient(0, -r * 1.2, 0, -r * 0.15);
      tg.addColorStop(0, kind === 'boss_dengmao' ? '#e0b034' : '#c99728');
      tg.addColorStop(1, '#8c6214');
      ctx.fillStyle = tg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.arc(0, -r * 0.26, r * 1.06, Math.PI * 0.94, Math.PI * 2.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cloth fold crease line
      ctx.strokeStyle = 'rgba(69, 26, 3, 0.55)';
      ctx.lineWidth = 1.0 * s;
      ctx.beginPath();
      ctx.arc(0, -r * 0.26, r * 0.85, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      // Topknot hair
      ctx.fillStyle = '#1f1918';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.arc(-r * 0.12, -r * 1.14, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (kind === 'yt_elite' || kind === 'yt_foot') {
        // Subtle dark iron brow-band on armored troops
        ctx.fillStyle = '#475569';
        ctx.fillRect(-r * 0.92, -r * 0.42, r * 1.84, 2.2 * s);
      }
    }
    ctx.restore();
  }

  /** Renders a live 60 FPS articulated infantry or Boss unit anchored cleanly at feet (0, 0) */
  public static drawInfantryOrBoss(
    ctx: CanvasRenderingContext2D,
    kind: EnemyEntity['kind'],
    stridePhase: number,
    scale: number,
    nowSec: number,
    stunned: boolean,
    collapseProgress = 0 // 0 = alive marching, 0..1 = articulated buckling death collapse!
  ): void {
    const s = scale;
    const isBoss = kind === 'boss_dengmao' || kind === 'boss_chengyuanzhi';
    const isShield = kind === 'yt_shield' || kind === 'yt_elite';
    const isArcher = kind === 'yt_archer';

    // Exact proportions: Bosses match our Heroes (~70-74px visual stature!), troops ~46-54px!
    const legLen = (isBoss ? 18 : isShield ? 14.5 : 14) * s;
    const torsoW = (isBoss ? 20 : isShield ? 17.5 : isArcher ? 13 : 14.5) * s;
    const torsoH = (isBoss ? 24 : isShield ? 19 : 18) * s;

    const ph = stunned ? 0.5 : stridePhase;
    const strideX = (isArcher ? 9.5 : isBoss ? 8.2 : 7.5) * s * (1 - collapseProgress);
    const liftY = (isArcher ? 6.5 : isBoss ? 4.8 : 4.8) * s * (1 - collapseProgress);

    // 2 steps per 2*PI cycle -> torso rises smoothly on passing phase!
    const stepBounce = stunned ? 0 : Math.abs(Math.sin(ph)) * (isArcher ? 3.2 : 2.2) * s * (1 - collapseProgress);
    const hipY = -legLen - stepBounce + collapseProgress * legLen * 0.55;
    const torsoPitch = (isArcher ? 0.18 : 0.08) + (stunned ? Math.sin(nowSec * 14) * 0.06 : Math.sin(ph) * 0.045) - collapseProgress * 0.35;
    const wavePhase = nowSec * 9.5 - stridePhase * 0.8;

    const farLeg = this.calcWalkLeg(-2 * s, hipY, ph + Math.PI, strideX, liftY, legLen);
    const nearLeg = this.calcWalkLeg(2 * s, hipY, ph, strideX, liftY, legLen);

    if (collapseProgress > 0.01) {
      farLeg.kx += collapseProgress * 7 * s;
      nearLeg.kx += collapseProgress * 9 * s;
      farLeg.fy = Math.min(2 * s, farLeg.fy);
      nearLeg.fy = Math.min(2 * s, nearLeg.fy);
    }

    const armorTop =
      kind === 'boss_chengyuanzhi'
        ? '#453c38'
        : kind === 'boss_dengmao'
          ? '#524942'
          : kind === 'yt_elite'
            ? '#526072'
            : isShield
              ? '#735842'
              : isArcher
                ? '#3f3a36'
                : '#525c6b';
    const armorBot =
      kind === 'boss_chengyuanzhi'
        ? '#262120'
        : kind === 'yt_elite'
          ? '#1e293b'
          : isShield
            ? '#433327'
            : '#2c303a';
    const trimCol =
      kind === 'boss_chengyuanzhi' || kind === 'yt_elite' ? '#d9a424' : kind === 'boss_dengmao' ? '#c87d1e' : '#9c7834';

    // 1) Billowing Back Cape / Quiver (Bosses & Shadow Skirmisher)
    if (kind === 'boss_chengyuanzhi') {
      this.drawRibbon(ctx, -torsoW * 0.35, hipY - torsoH * 0.82, 30 * s, 12 * s, 16 * s, '#881337', '#eab308', wavePhase, 0.58);
    } else if (kind === 'boss_dengmao') {
      this.drawRibbon(ctx, -torsoW * 0.35, hipY - torsoH * 0.82, 28 * s, 11 * s, 15 * s, '#a87418', '#78350f', wavePhase, 0.55);
    } else if (isArcher) {
      this.drawRibbon(ctx, -torsoW * 0.28, hipY - torsoH * 0.82, 22 * s, 8 * s, 12 * s, '#25252c', '#b88622', wavePhase * 1.2, 0.32);
    }

    // 2) Far Leg (darker shaded for 2.5D depth!)
    this.drawLimb(
      ctx,
      -2.5 * s,
      hipY,
      farLeg.kx,
      farLeg.ky,
      farLeg.fx,
      farLeg.fy,
      (isBoss ? 6.2 : 4.8) * s,
      (isBoss ? 5.2 : 4.0) * s,
      '#28252b',
      '#3a3430',
      '#231d19'
    );

    // 3) Far Arm + Far Weapon / Shield
    const farArmSwing = Math.cos(ph) * 0.42 + collapseProgress * 0.9;
    ctx.save();
    ctx.translate(torsoW * 0.25, hipY - torsoH * 0.78);
    ctx.rotate(farArmSwing);
    this.drawLimb(ctx, 0, 0, 5 * s, 6 * s, 11 * s, 8 * s, 4.2 * s, 3.6 * s, armorBot, '#c28d67');

    if (isShield) {
      ctx.save();
      ctx.translate(12 * s, 5 * s);
      ctx.rotate(-farArmSwing * 0.65);
      const sg = ctx.createLinearGradient(-5 * s, -12 * s, 6 * s, 12 * s);
      sg.addColorStop(0, kind === 'yt_elite' ? '#718096' : '#655c54');
      sg.addColorStop(0.5, '#334155');
      sg.addColorStop(1, '#1e293b');
      ctx.fillStyle = sg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.moveTo(-4 * s, -12 * s);
      ctx.lineTo(5 * s, -10 * s);
      ctx.lineTo(6 * s, 9 * s);
      ctx.lineTo(-2 * s, 13 * s);
      ctx.lineTo(-5 * s, 8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(2 * s, -2 * s);
      ctx.lineTo(9 * s, 0.5 * s);
      ctx.lineTo(2 * s, 3 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1 * s;
      ctx.stroke();
      ctx.restore();
    } else if (isArcher) {
      ctx.save();
      ctx.translate(11 * s, 5 * s);
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.arc(-4 * s, 0, 11 * s, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 0.85 * s;
      ctx.beginPath();
      ctx.moveTo(-1 * s, -10.5 * s);
      ctx.lineTo(-1 * s, 10.5 * s);
      ctx.stroke();
      ctx.restore();
    } else if (kind === 'boss_dengmao') {
      this.drawBattleAxe(ctx, 11 * s, 8 * s, -0.75 + Math.sin(ph) * 0.35, s * 0.95);
    }
    ctx.restore();

    // 4) Torso + Head
    ctx.save();
    ctx.translate(0, hipY);
    ctx.rotate(torsoPitch);
    this.drawArmorTorso(ctx, s, torsoW, torsoH, armorTop, armorBot, '#b88622', trimCol, isBoss);

    ctx.save();
    ctx.translate(1.2 * s, -torsoH - (isBoss ? 6.5 : 5.5) * s + Math.sin(ph - 0.4) * 0.9 * s);
    ctx.rotate(-torsoPitch * 0.55);
    this.drawHead(ctx, s, kind, wavePhase);
    ctx.restore();
    ctx.restore();

    // 5) Near Leg
    this.drawLimb(
      ctx,
      2.2 * s,
      hipY,
      nearLeg.kx,
      nearLeg.ky,
      nearLeg.fx,
      nearLeg.fy,
      (isBoss ? 6.4 : 5.0) * s,
      (isBoss ? 5.4 : 4.2) * s,
      '#3b363e',
      '#5c4c3e',
      '#2e241d'
    );

    // 6) Near Arm + Signature Weapon!
    const nearArmSwing = -Math.cos(ph) * 0.46 - collapseProgress * 1.1;
    ctx.save();
    ctx.translate(-torsoW * 0.22, hipY - torsoH * 0.75);
    ctx.rotate(nearArmSwing);
    this.drawLimb(ctx, 0, 0, -2 * s, 7 * s, 7 * s, 10 * s, (isBoss ? 5.2 : 4.2) * s, (isBoss ? 4.4 : 3.6) * s, armorTop, '#d69d74');

    if (kind === 'yt_foot') {
      ctx.save();
      ctx.translate(7 * s, 10 * s);
      ctx.rotate(-0.62 + Math.sin(ph) * 0.12);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8 * s;
      ctx.beginPath();
      ctx.moveTo(-14 * s, 0);
      ctx.lineTo(24 * s, 0);
      ctx.stroke();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.1 * s;
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.moveTo(22 * s, -2 * s);
      ctx.lineTo(34 * s, 0);
      ctx.lineTo(22 * s, 2.2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(20 * s, 1.5 * s);
      ctx.quadraticCurveTo(26 * s, 9 * s, 19 * s, 10.5 * s);
      ctx.quadraticCurveTo(21 * s, 5.5 * s, 17 * s, 1.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (isShield) {
      ctx.save();
      ctx.translate(7 * s, 10 * s);
      ctx.rotate(-0.9 + Math.sin(ph) * 0.45);
      ctx.strokeStyle = '#573619';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.moveTo(-4 * s, 0);
      ctx.lineTo(14 * s, 0);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.arc(16 * s, 0, 5.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(16 * s + Math.cos(a) * 4.5 * s, Math.sin(a) * 4.5 * s);
        ctx.lineTo(16 * s + Math.cos(a) * 7.8 * s, Math.sin(a) * 7.8 * s);
        ctx.stroke();
      }
      ctx.restore();
    } else if (kind === 'boss_dengmao') {
      this.drawBattleAxe(ctx, 7 * s, 10 * s, -0.35 - Math.sin(ph) * 0.42, s * 1.05);
    } else if (kind === 'boss_chengyuanzhi') {
      ctx.save();
      ctx.translate(7 * s, 10 * s);
      ctx.rotate(-0.52 + Math.sin(ph) * 0.14);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.4 * s;
      ctx.beginPath();
      ctx.moveTo(-18 * s, 0);
      ctx.lineTo(24 * s, 0);
      ctx.stroke();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2.6 * s;
      ctx.stroke();
      ctx.fillStyle = '#eab308';
      ctx.fillRect(20 * s, -3 * s, 5 * s, 6 * s);
      const bg = ctx.createLinearGradient(24 * s, -6 * s, 42 * s, 4 * s);
      bg.addColorStop(0, '#475569');
      bg.addColorStop(0.6, '#cbd5e1');
      bg.addColorStop(1, '#f8fafc');
      ctx.fillStyle = bg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.moveTo(24 * s, -3.5 * s);
      ctx.quadraticCurveTo(35 * s, -9.5 * s, 44 * s, -4 * s);
      ctx.quadraticCurveTo(37 * s, 5 * s, 24 * s, 3.2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(27 * s, -0.5 * s);
      ctx.quadraticCurveTo(34 * s, -3 * s, 39 * s, -2 * s);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Floating glowing amber paper talismans trailing around Shadow Skirmisher!
    if (isArcher && collapseProgress < 0.3) {
      for (let i = 0; i < 2; i++) {
        const tx = (-14 + i * 24 + Math.sin(nowSec * 5 + i * 3) * 3) * s;
        const ty = (-22 - i * 8 + Math.cos(nowSec * 6 + i * 2) * 3) * s;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(Math.sin(nowSec * 4 + i) * 0.4);
        ctx.fillStyle = '#f5d061';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 0.9 * s;
        ctx.fillRect(-2.2 * s, -4 * s, 4.4 * s, 8 * s);
        ctx.strokeRect(-2.2 * s, -4 * s, 4.4 * s, 8 * s);
        ctx.restore();
      }
    }
  }

  private static drawBattleAxe(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    s: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(-6 * s, 0);
    ctx.lineTo(18 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.3 * s;
    ctx.stroke();

    // Double-bit jagged steel war axe head!
    const ag = ctx.createLinearGradient(12 * s, -11 * s, 21 * s, 11 * s);
    ag.addColorStop(0, '#e2e8f0');
    ag.addColorStop(0.5, '#64748b');
    ag.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = ag;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.moveTo(13 * s, -2 * s);
    ctx.quadraticCurveTo(17 * s, -12 * s, 23 * s, -9 * s);
    ctx.quadraticCurveTo(19 * s, 0, 23 * s, 9 * s);
    ctx.quadraticCurveTo(17 * s, 12 * s, 13 * s, 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Renders a true 60 FPS 4-Legged Articulated Galloping Black-Armored Warhorse + Yellow Turban Raider!
   * All 4 legs bend independently at knee/hock joints in realistic 4-beat gallop phase!
   */
  public static drawCavalry(
    ctx: CanvasRenderingContext2D,
    stridePhase: number,
    scale: number,
    nowSec: number,
    stunned: boolean,
    collapseProgress = 0
  ): void {
    const s = scale;
    const ph = stunned ? 0.3 : stridePhase;
    const gallopLift = stunned ? 0 : Math.sin(ph) * 4.5 * s * (1 - collapseProgress);
    const gallopPitch = stunned ? 0 : Math.cos(ph) * 0.13 * (1 - collapseProgress);
    const bodyY = -20 * s - Math.max(0, gallopLift) + collapseProgress * 12 * s;
    const wavePhase = nowSec * 12 - stridePhase;

    // Helper for 2-segment horse leg (shoulder/hip -> knee/hock -> hoof)
    const drawHorseLeg = (
      ox: number,
      oy: number,
      legPh: number,
      isHind: boolean,
      upperCol: string,
      lowerCol: string
    ) => {
      const sw = Math.sin(legPh);
      const reach = Math.cos(legPh);
      const kneeAngle = isHind ? -0.45 + reach * 0.55 : 0.35 + reach * 0.72;
      const shinAngle = kneeAngle + (isHind ? 0.65 - Math.max(0, sw) * 0.6 : -0.55 - Math.max(0, sw) * 0.75);
      const l1 = 10.5 * s;
      const l2 = 10.5 * s;
      const kx = ox + Math.sin(kneeAngle) * l1;
      const ky = oy + Math.cos(kneeAngle) * l1;
      const hx = kx + Math.sin(shinAngle) * l2;
      const hy = Math.min(2 * s, ky + Math.cos(shinAngle) * l2);
      this.drawLimb(ctx, ox, oy, kx, ky, hx, hy, 4.4 * s, 3.0 * s, upperCol, lowerCol, '#141114');
    };

    ctx.save();
    ctx.translate(0, bodyY);
    ctx.rotate(gallopPitch);

    // 1) Far Hind & Far Front Horse Legs (darker shaded for depth)
    drawHorseLeg(-12 * s, 4 * s, ph + 2.6, true, '#1c181d', '#151216');
    drawHorseLeg(12 * s, 4 * s, ph + 0.7, false, '#1c181d', '#151216');

    // 2) Flowing Warhorse Tail
    this.drawRibbon(ctx, -17 * s, -2 * s, 16 * s, 4.5 * s, 2.2 * s, '#18151b', null, wavePhase, 0.25);

    // 3) Armored Warhorse Body + Yellow Tattered Caparison Cloth
    const bg = ctx.createLinearGradient(0, -10 * s, 0, 10 * s);
    bg.addColorStop(0, '#3a3238');
    bg.addColorStop(0.55, '#252026');
    bg.addColorStop(1, '#141117');
    ctx.fillStyle = bg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18.5 * s, 8.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tattered yellow horse barding cloth + riveted iron chest guard
    ctx.fillStyle = '#c49222';
    ctx.beginPath();
    ctx.moveTo(-14 * s, 0);
    ctx.lineTo(13 * s, 0);
    ctx.lineTo(15 * s, 8.5 * s);
    ctx.lineTo(6 * s, 6.5 * s);
    ctx.lineTo(-2 * s, 9.5 * s);
    ctx.lineTo(-10 * s, 7 * s);
    ctx.lineTo(-16 * s, 9 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Iron neck/chest barding plates
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.ellipse(12 * s, -1 * s, 6.5 * s, 6.2 * s, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4) Articulated Horse Neck & Armored Head (bobs in sync with gallop!)
    ctx.save();
    ctx.translate(14 * s, -4 * s);
    ctx.rotate(-0.35 - Math.sin(ph) * 0.16);
    ctx.fillStyle = '#2d262b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(-4 * s, 4 * s);
    ctx.lineTo(4 * s, -12 * s);
    ctx.lineTo(13 * s, -7 * s);
    ctx.lineTo(11 * s, -2 * s);
    ctx.lineTo(2 * s, 3 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Steel horse head chanfron
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(4 * s, -12 * s);
    ctx.lineTo(13.5 * s, -7 * s);
    ctx.lineTo(9.5 * s, -5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Pointed ear
    ctx.fillStyle = '#2d262b';
    ctx.beginPath();
    ctx.moveTo(2 * s, -10 * s);
    ctx.lineTo(5 * s, -15.5 * s);
    ctx.lineTo(7 * s, -10 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 5) Near Hind & Near Front Horse Legs
    drawHorseLeg(-10 * s, 4.5 * s, ph + 1.9, true, '#342c33', '#241e24');
    drawHorseLeg(10 * s, 4.5 * s, ph, false, '#342c33', '#241e24');

    // 6) Yellow Turban Cavalry Rider leaning dynamically in saddle!
    ctx.save();
    ctx.translate(-1 * s, -7 * s);
    ctx.rotate(0.18 - gallopPitch * 0.5);

    // Tall fluttering yellow war-banner pole strapped to back!
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.moveTo(-6 * s, 2 * s);
    ctx.lineTo(-10 * s, -26 * s);
    ctx.stroke();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.3 * s;
    ctx.stroke();
    this.drawRibbon(ctx, -10 * s, -22 * s, 20 * s, 7.5 * s, 3.8 * s, '#eab308', '#854d0e', wavePhase * 1.15, 0.12);

    // Rider torso & helmeted head
    this.drawArmorTorso(ctx, s * 0.85, 13 * s, 15 * s, '#475569', '#1e293b', '#eab308', '#d97706', false);
    ctx.save();
    ctx.translate(1.5 * s, -18.5 * s);
    this.drawHead(ctx, s * 0.86, 'yt_foot', wavePhase);
    ctx.restore();

    // Rider leg braced in stirrup
    this.drawLimb(ctx, 1 * s, -1 * s, 4 * s, 5 * s, 1 * s, 11 * s, 4.2 * s, 3.4 * s, '#334155', '#27201c', '#1c1816');

    // Rider sword arm raising gleaming curved cavalry sabre!
    const sabreWave = Math.sin(ph) * 0.25;
    ctx.save();
    ctx.translate(-2 * s, -11 * s);
    ctx.rotate(-0.4 + sabreWave);
    this.drawLimb(ctx, 0, 0, 4 * s, 4 * s, 10 * s, 2 * s, 3.6 * s, 3.0 * s, '#475569', '#d69d74');
    // Curved steel sabre
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.6 * s;
    ctx.beginPath();
    ctx.moveTo(10 * s, 2 * s);
    ctx.quadraticCurveTo(18 * s, -7 * s, 26 * s, -10 * s);
    ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.0 * s;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  /** Renders an articulated collapsing enemy corpse (knees buckle, arms fling, settles flat onto flagstones!) */
  public static drawCorpse(ctx: CanvasRenderingContext2D, c: TdCorpse, scale: number, nowSec: number): void {
    const collapseProgress = Math.min(1, c.age / (c.isBoss ? 0.5 : 0.34));
    if (c.isCavalry) {
      this.drawCavalry(ctx, 0.4, scale, nowSec, true, collapseProgress);
    } else {
      this.drawInfantryOrBoss(ctx, c.kind, 0.6, scale, nowSec, true, collapseProgress);
    }
  }
}
