import { TD_HEROES } from './data';
import { HeroRigRenderer } from './HeroRigRenderer';
import { SPINE_HERO_PARTS, SPINE_HERO_RIGS, type SpineHeroRigConfig, type SpinePartSlot } from './spineHeroParts';
import type { HeroInstance, TdHeroKind } from './types';

const INK = '#0c0910';

/**
 * 60 FPS Coordinated Full-Body Spine Hero Renderer (v3.9).
 *
 * Full hierarchical skeletal architecture for all 6 Shu Heroes:
 *   - Planted `legs` (boots 100% locked onto carved pedestal — athletic knee flex, ZERO rubber boot tilt)
 *   - Waist-pivoted `torso` hierarchy (organic upper-body lean, coil & follow-through from waist belt!)
 *   - Secondary-motion `cape` trailing naturally behind torso momentum
 *   - Eye-line counter-stabilized `head` seated with exact ruler-measured collar alignment
 *   - Independent seated beast-head `pauldron` cap (tilts max ±15° — NEVER spins upside-down!)
 *   - Under-pauldron articulated `weaponArm` (melee / strategist) OR
 *   - True Analytic 2-Bone Inverse Kinematics (`solve2BoneIK`) for Huang Zhong's right drawing arm
 *     + properly far-shoulder mounted left bow-arm + live flexing bowstring + arrow pulled straight
 *     out of his back quiver!
 */
export class SpineHeroRenderer {
  private static images = new Map<string, HTMLImageElement>();
  private static started = false;

  /** Preloads all 35 embedded WebP modular Spine parts asynchronously */
  public static preload(): void {
    if (this.started) return;
    this.started = true;
    for (const [key, src] of Object.entries(SPINE_HERO_PARTS)) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      this.images.set(key, img);
    }
  }

  private static getReadyImg(hero: TdHeroKind, slot: SpinePartSlot): HTMLImageElement | null {
    const img = this.images.get(`${hero}_${slot}`);
    if (!img || !img.complete || img.naturalWidth <= 0) return null;
    return img;
  }

  /**
   * Analytic 2-Bone Inverse Kinematics solver (shoulder -> elbow -> targetHand).
   * Guarantees anatomical arm lengths with smooth continuous elbow bending!
   */
  private static solve2BoneIK(
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    l1: number,
    l2: number,
    bendDir: number // +1 = elbow bends down/back, -1 = elbow bends up/back
  ): { ex: number; ey: number; hx: number; hy: number } {
    const dx = tx - sx;
    const dy = ty - sy;
    const rawDist = Math.hypot(dx, dy) || 0.001;
    const maxReach = (l1 + l2) * 0.985;
    const minReach = Math.abs(l1 - l2) + 1.5;
    const d = Math.max(minReach, Math.min(maxReach, rawDist));

    const hx = sx + (dx / rawDist) * d;
    const hy = sy + (dy / rawDist) * d;

    const baseAng = Math.atan2(hy - sy, hx - sx);
    const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
    const a = Math.acos(cosA);
    const upperAng = baseAng + bendDir * a;

    return {
      ex: sx + Math.cos(upperAng) * l1,
      ey: sy + Math.sin(upperAng) * l1,
      hx,
      hy,
    };
  }

  /**
   * Draws a painterly-matched tapered anatomical arm segment (matching Huang Zhong's crimson silk sleeve
   * & engraved bronze-gold archer vambrace!) cleanly under his real painted golden dragon pauldron.
   */
  private static drawArcherIKSegment(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r0: number,
    r1: number,
    colLight: string,
    colMid: string,
    colDark: string,
    goldCuff: boolean,
    s: number
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    const rm = (r0 + r1) * 0.54;

    ctx.save();
    const g = ctx.createLinearGradient(mx - nx * rm, my - ny * rm, mx + nx * rm, my + ny * rm);
    g.addColorStop(0, colDark);
    g.addColorStop(0.45, colMid);
    g.addColorStop(0.85, colLight);
    g.addColorStop(1, colMid);

    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 + nx * r0, y0 + ny * r0);
    ctx.quadraticCurveTo(mx + nx * rm * 1.06, my + ny * rm * 1.06, x1 + nx * r1, y1 + ny * r1);
    ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
    ctx.quadraticCurveTo(mx - nx * rm * 1.02, my - ny * rm * 1.02, x0 - nx * r0, y0 - ny * r0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (goldCuff) {
      // Ornate engraved bronze-gold archery vambrace bracer rim
      for (const frac of [0.22, 0.84]) {
        const cx = x0 + dx * frac;
        const cy = y0 + dy * frac;
        const cr = (r0 + (r1 - r0) * frac) * 1.06;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6 * s;
        ctx.beginPath();
        ctx.moveTo(cx - nx * cr, cy - ny * cr);
        ctx.lineTo(cx + nx * cr, cy + ny * cr);
        ctx.stroke();
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 1.3 * s;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Main 60 FPS Entry Point: Renders a fully coordinated Spine Hero anchored cleanly at planted boots (0, 0),
   * facing +X natively (caller applies horizontal facingBlend flip).
   */
  public static drawHero(
    ctx: CanvasRenderingContext2D,
    h: HeroInstance,
    s: number,
    nowSec: number
  ): void {
    this.preload();

    const kind = h.kind;
    const cfg = SPINE_HERO_RIGS[kind];
    const legsImg = this.getReadyImg(kind, 'legs');
    const torsoImg = this.getReadyImg(kind, 'torso');
    const headImg = this.getReadyImg(kind, 'head');
    const capeImg = this.getReadyImg(kind, 'cape');

    if (kind === 'huangzhong') {
      const bowArmImg = this.getReadyImg('huangzhong', 'bowArm');
      const pauldronImg = this.getReadyImg('huangzhong', 'pauldron');
      if (!legsImg || !torsoImg || !headImg || !capeImg || !bowArmImg || !pauldronImg) {
        HeroRigRenderer.drawHero(ctx, h, s, nowSec);
        return;
      }
      this.drawHuangZhongIKArchery(ctx, h, cfg, legsImg, torsoImg, headImg, capeImg, bowArmImg, pauldronImg, s, nowSec);
      return;
    }

    const armImg = this.getReadyImg(kind, 'weaponArm');
    const pauldronImg = cfg.pauldronScale ? this.getReadyImg(kind, 'pauldron') : null;
    if (!legsImg || !torsoImg || !headImg || !capeImg || !armImg || (cfg.pauldronScale && !pauldronImg)) {
      HeroRigRenderer.drawHero(ctx, h, s, nowSec);
      return;
    }

    const level = h.level;
    const bodyH = 74.0 * s;
    const bodyW = bodyH * (legsImg.naturalWidth / legsImg.naturalHeight);
    // Exact waist belt pivot height in local hero space (feet at y = 0, body top at -0.96 * bodyH)
    const waistPivotY = (-0.96 + cfg.waistY) * bodyH;

    // 1) Continuous 60 FPS Full-Body Coordinated Kinematics (Legs flex -> Waist twists -> Cape lags -> Head stabilizes -> Arm swings under seated pauldron!)
    const t = nowSec * 3.1 + h.pos.x * 0.03 + h.pos.y * 0.02;
    const breath = Math.sin(t) + 0.28 * Math.sin(t * 2 + 0.4);
    const wind = Math.sin(nowSec * 3.4 + h.pos.x * 0.04);

    let legScaleY = 1 + breath * 0.012;
    let waistRot = Math.sin(t * 0.52) * 0.024;
    let waistDropY = -breath * 0.45 * s;

    let capeRot = wind * 0.065;
    let capeScaleX = 1 + Math.sin(nowSec * 3.4 - 0.8 + h.pos.x * 0.04) * 0.045;

    let headIntentRot = Math.sin(t * 0.65) * 0.022;
    let headBobY = -breath * 0.45 * s;

    let armRot = cfg.armRestRot + Math.sin(t * 0.82 + 0.5) * 0.04;
    let armTx = 0;
    let armTy = 0;
    let slashIntensity = 0;
    let slashPhase = 0;

    if (h.castAnim > 0.04) {
      const c = Math.sin(Math.min(1, h.castAnim * 1.45) * Math.PI * 0.5);
      legScaleY = 1 - 0.03 * c;
      waistRot = -0.1 * c;
      waistDropY = -1.8 * s * c;
      capeRot = 0.26 * c + wind * 0.1;
      capeScaleX = 1 + 0.18 * c;
      headIntentRot = -0.07 * c;
      armRot = cfg.armRestRot - 0.58 * c;
      armTy = -2.2 * s * c;
      slashIntensity = c * 0.85;
      slashPhase = 1 - h.castAnim;
    } else if (h.attackAnim > 0.74) {
      // Stage 1: Athletic Knee Dip + Waist Coil Back + Weapon Wind-Up!
      const p = (1 - h.attackAnim) / 0.26;
      const ease = 1 - Math.pow(1 - p, 3);
      legScaleY = 1 - 0.055 * ease;
      waistRot = -0.14 * ease;
      waistDropY = 1.8 * s * ease;
      capeRot = 0.14 * ease;
      capeScaleX = 1 + 0.09 * ease;
      headIntentRot = 0.04 * ease; // gaze stays focused forward on target!

      if (cfg.style === 'cleave') {
        armRot = cfg.armRestRot - 0.72 * ease;
        armTx = -2.2 * s * ease;
        armTy = -2.2 * s * ease;
      } else if (cfg.style === 'thrust') {
        armRot = cfg.armRestRot - 0.15 * ease;
        armTx = -6.2 * s * ease;
        armTy = 1.0 * s * ease;
      } else {
        armRot = cfg.armRestRot - 0.42 * ease;
        armTx = -1.8 * s * ease;
      }
    } else if (h.attackAnim > 0.22) {
      // Stage 2: Explosive Coordinated Waist Drive + Weapon Strike + Trailing Cape Whip!
      const p = (0.74 - h.attackAnim) / 0.52;
      const snap = Math.sin(Math.min(1, p * 2.55) * Math.PI * 0.5);
      const decay = Math.pow(1 - p, 1.25);

      legScaleY = 1 - 0.045 * decay;
      waistRot = -0.14 * (1 - snap) + 0.17 * snap * decay;
      waistDropY = 1.4 * s * decay;
      capeRot = 0.32 * snap * decay + wind * 0.05;
      capeScaleX = 1 + 0.16 * snap * decay;
      headIntentRot = -0.04 * snap * decay;

      if (cfg.style === 'cleave') {
        armRot = cfg.armRestRot - 0.72 * (1 - snap) + 0.56 * snap;
        armTx = 3.8 * s * snap * decay;
        armTy = 1.6 * s * snap * decay;
        slashIntensity = p < 0.55 ? 1 - p / 0.55 : 0;
        slashPhase = Math.min(1, p / 0.55);
      } else if (cfg.style === 'thrust') {
        armRot = cfg.armRestRot - 0.15 * (1 - snap) + 0.12 * snap * decay;
        armTx = (-6.2 * (1 - snap) + 11.2 * snap * decay) * s;
        slashIntensity = p < 0.48 ? 1 - p / 0.48 : 0;
        slashPhase = Math.min(1, p / 0.48);
      } else {
        armRot = cfg.armRestRot - 0.42 * (1 - snap) + 0.36 * snap;
        armTx = 3.0 * s * snap * decay;
        slashIntensity = p < 0.5 ? 1 - p / 0.5 : 0;
        slashPhase = Math.min(1, p / 0.5);
      }
    } else if (h.attackAnim > 0) {
      // Stage 3: Smooth Damped Elastic Return
      const p = h.attackAnim / 0.22;
      const ease = p * p;
      waistRot = 0.06 * ease;
      capeRot = 0.08 * ease + wind * 0.05;
      if (cfg.style === 'cleave') armRot = cfg.armRestRot + 0.2 * ease;
      else if (cfg.style === 'fan') armRot = cfg.armRestRot + 0.14 * ease;
    }

    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, false);
    }

    // --- HIERARCHY STEP 1: Back Cape (child of waist pivot so it flows with upper body!) ---
    ctx.save();
    ctx.translate(0, waistPivotY + waistDropY);
    ctx.rotate(waistRot);
    ctx.translate(0, -waistPivotY);

    const ch = bodyH * cfg.capeScale;
    const cw = ch * (capeImg.naturalWidth / capeImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.capeDx, bodyH * cfg.capeDy);
    ctx.rotate(capeRot - waistRot * 0.35);
    ctx.scale(capeScaleX, 1);
    ctx.drawImage(capeImg, -cw * cfg.capePx, -ch * cfg.capePy, cw, ch);
    ctx.restore();
    ctx.restore();

    // --- HIERARCHY STEP 2: Planted Legs & Boots (anchored rock-solid at (0, 0), ONLY vertical knee flex!) ---
    ctx.save();
    ctx.scale(1 + (1 - legScaleY) * 0.35, legScaleY);
    ctx.drawImage(legsImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);
    ctx.restore();

    // --- HIERARCHY STEP 3: Waist-Pivoted Upper Torso, Counter-Stabilized Head, Weapon Arm & Seated Pauldron ---
    ctx.save();
    ctx.translate(0, waistPivotY + waistDropY);
    ctx.rotate(waistRot);
    ctx.translate(0, -waistPivotY);

    // 3a) Upper Torso & Chestplate
    ctx.drawImage(torsoImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);

    // 3b) Eye-Line Stabilized Head (counter-rotates 55% of waist lean so hero's gaze stays locked on enemies!)
    const hh = bodyH * cfg.headScale;
    const hw = hh * (headImg.naturalWidth / headImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.headDx, bodyH * cfg.headDy + headBobY);
    ctx.rotate(-waistRot * 0.55 + headIntentRot);
    ctx.drawImage(headImg, -hw * cfg.headPx, -hh * cfg.headPy, hw, hh);
    ctx.restore();

    // 3c) Under-Pauldron Articulated Weapon Arm
    const awH = bodyH * cfg.armScale * (armImg.naturalHeight / Math.max(armImg.naturalWidth, armImg.naturalHeight));
    const awW = awH * (armImg.naturalWidth / armImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.armDx + armTx, bodyH * cfg.armDy + armTy);
    ctx.rotate(armRot);
    ctx.drawImage(armImg, -awW * cfg.armPx, -awH * cfg.armPy, awW, awH);

    if (level === 3) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const tipX = awW * (1 - cfg.armPx) - 10 * s;
      const tipY = -awH * cfg.armPy + 12 * s;
      ctx.strokeStyle = cfg.auraGlow;
      ctx.globalAlpha = 0.28 + Math.sin(nowSec * 6.5 + h.pos.x) * 0.12;
      ctx.lineWidth = 1.8 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tipX - 10 * s, tipY + 6 * s);
      ctx.quadraticCurveTo(
        tipX - 2 * s,
        tipY - 2 * s + Math.sin(nowSec * 9) * 3 * s,
        tipX + 6 * s,
        tipY - 6 * s
      );
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 3d) Independent Seated Beast-Head Shoulder Pauldron Cap (tilts gently ±15°, NEVER flips upside-down!)
    if (pauldronImg && cfg.pauldronScale && cfg.pauldronDx !== undefined && cfg.pauldronDy !== undefined) {
      const ph = bodyH * cfg.pauldronScale;
      const pw = ph * (pauldronImg.naturalWidth / pauldronImg.naturalHeight);
      const pauldronTilt = Math.max(-0.24, Math.min(0.24, armRot * 0.22));
      ctx.save();
      ctx.translate(bodyH * cfg.pauldronDx + armTx * 0.15, bodyH * cfg.pauldronDy + armTy * 0.15);
      ctx.rotate(pauldronTilt);
      ctx.drawImage(pauldronImg, -pw * 0.5, -ph * 0.5, pw, ph);
      ctx.restore();
    }

    ctx.restore(); // end waist-pivoted upper body

    if (slashIntensity > 0.04) {
      this.drawCombatSlashArc(ctx, cfg.style, cfg.auraColor, cfg.auraGlow, level, slashIntensity, slashPhase, bodyH, s);
    }

    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, true);
    }
  }

  /**
   * Dedicated 60 FPS True 2-Bone Inverse Kinematics Archery Renderer for Huang Zhong (黃忠 · 百步穿楊):
   * - Planted `legs` + Waist-pivoted `torso`
   * - Left `bowArm` anchored accurately at his FAR SHOULDER (`bowDx = +0.165, bowDy = -0.82`) extending
   *   cleanly forward out in front of his body!
   * - Right drawing arm driven by real Analytic 2-Bone IK (`shoulder -> bending elbow -> hand`) tucked
   *   cleanly UNDER his seated golden roaring-dragon `pauldron` cap!
   * - Full 4-Stage Cycle synced 1:1 with actual arrow firing (`h.attackTimer`):
   *     1) Release Follow-Through & Twanging Live Bowstring (u = 0.00 -> 0.17)
   *     2) Reach UP & BACK Behind Shoulder into Visible Back Quiver (`響背拿箭`, u = 0.17 -> 0.38)
   *     3) Pull Fresh Red-Fletched Arrow Out of Quiver & Arc Forward to Bowstring (`拔箭搭弦`, u = 0.38 -> 0.56)
   *     4) Lock onto Live Bowstring & Draw Elbow Straight Back Horizontally to Cheek (`拉滿弓弦`, u = 0.56 -> 1.00)
   */
  private static drawHuangZhongIKArchery(
    ctx: CanvasRenderingContext2D,
    h: HeroInstance,
    cfg: SpineHeroRigConfig,
    legsImg: HTMLImageElement,
    torsoImg: HTMLImageElement,
    headImg: HTMLImageElement,
    capeImg: HTMLImageElement,
    bowArmImg: HTMLImageElement,
    pauldronImg: HTMLImageElement,
    s: number,
    nowSec: number
  ): void {
    const level = h.level;
    const bodyH = 74.0 * s;
    const bodyW = bodyH * (legsImg.naturalWidth / legsImg.naturalHeight);
    const waistPivotY = (-0.96 + cfg.waistY) * bodyH;

    const t = nowSec * 3.1 + h.pos.x * 0.03 + h.pos.y * 0.02;
    const breath = Math.sin(t) + 0.25 * Math.sin(t * 2);
    const wind = Math.sin(nowSec * 3.4 + h.pos.x * 0.04);

    // Exact shot cycle u in [0..1] synced 1:1 with TdEngine's real projectile launch timer!
    const speedBoost = h.level === 3 ? 0.84 : h.level === 2 ? 0.92 : 1;
    const fullInterval = TD_HEROES.huangzhong.attackInterval * speedBoost;
    const isActiveCycle = h.attackTimer > 0.001 || h.attackAnim > 0.01 || h.castAnim > 0.04;
    const u = isActiveCycle ? Math.max(0, Math.min(1, 1 - h.attackTimer / fullInterval)) : -1;

    // Anatomical sockets in upper-body local space:
    const shX = -0.13 * bodyH; // near right shoulder socket (under golden dragon pauldron)
    const shY = -0.80 * bodyH;
    const quiverX = -0.25 * bodyH; // exact red-fletched quiver mouth over back shoulder!
    const quiverY = -1.03 * bodyH;
    const L1 = 0.215 * bodyH; // crimson upper arm length
    const L2 = 0.205 * bodyH; // bronze-gold vambrace forearm length

    // Default idle poised archer state
    let legScaleY = 1 + breath * 0.012;
    let waistRot = Math.sin(t * 0.5) * 0.018;
    let waistDropY = -breath * 0.4 * s;
    let capeRot = wind * 0.06;
    let headIntentRot = Math.sin(t * 0.6) * 0.02;

    let bowRot = 0.04 + Math.sin(t * 0.8) * 0.02;
    let bowFlexX = 1.0;

    // Bowstring anchor coordinates (computed dynamically from far-shoulder bowArm!)
    const bowH = bodyH * (cfg.bowScale ?? 0.86);
    const bowW = bowH * (bowArmImg.naturalWidth / bowArmImg.naturalHeight);
    const bowPivotX = bodyH * (cfg.bowDx ?? 0.165);
    const bowPivotY = bodyH * (cfg.bowDy ?? -0.82);
    const bowLeft = -bowW * (cfg.bowPx ?? 0.12);
    const bowTop = -bowH * (cfg.bowPy ?? 0.38);

    // Helper to evaluate resting bowstring center & arrow rest for a given bowRot/bowFlexX
    const getBowPoints = (bRot: number, bFlex: number) => {
      const c = Math.cos(bRot);
      const sn = Math.sin(bRot);
      const xform = (lx: number, ly: number) => ({
        x: bowPivotX + lx * c - ly * sn,
        y: bowPivotY + lx * sn + ly * c,
      });
      return {
        topTip: xform((bowLeft + bowW * 0.44) * bFlex, bowTop + bowH * 0.07),
        botTip: xform((bowLeft + bowW * 0.36) * bFlex, bowTop + bowH * 0.93),
        rest: xform((bowLeft + bowW * 0.82) * bFlex, bowTop + bowH * 0.51),
      };
    };

    // Default idle target hand position (resting lightly on nocked arrow)
    let handTargetX = 0.16 * bodyH;
    let handTargetY = -0.71 * bodyH;
    let ikBendDir = 1; // +1 = elbow down/back (natural draw/hold), -1 = elbow up/back (reaching over shoulder to quiver!)
    let drawPull = 0.2;
    let stringTwang = 0;
    let arrowMode: 'none' | 'quiver' | 'nocked' = 'nocked';
    let quiverProgress = 0;
    let releaseFlash = 0;

    if (h.castAnim > 0.04) {
      // Ultimate Volley: Heroic high-angle draw!
      const c = Math.sin(Math.min(1, h.castAnim * 1.4) * Math.PI * 0.5);
      legScaleY = 1 - 0.03 * c;
      waistRot = -0.1 * c;
      bowRot = -0.28 * c;
      bowFlexX = 1 - 0.07 * c;
      handTargetX = (0.16 - 0.18 * c) * bodyH;
      handTargetY = (-0.72 - 0.06 * c) * bodyH;
      drawPull = 0.9 * c;
      arrowMode = 'nocked';
      releaseFlash = c * 0.65;
      capeRot = 0.24 * c + wind * 0.08;
    } else if (u >= 0) {
      if (u < 0.17) {
        // PHASE 1: Crisp Release Follow-Through & Twanging Live Bowstring!
        const p = u / 0.17;
        const recoil = Math.sin(p * Math.PI);
        waistRot = -0.09 * (1 - p);
        legScaleY = 1 - 0.025 * (1 - p);
        bowRot = -0.11 * recoil;
        handTargetX = (-0.06 - recoil * 0.05) * bodyH;
        handTargetY = (-0.78 - recoil * 0.03) * bodyH;
        ikBendDir = 1;
        drawPull = 0;
        stringTwang = Math.sin(p * Math.PI * 5.5) * (1 - p) * 3.8 * s;
        arrowMode = 'none';
        releaseFlash = Math.max(0, 1 - p * 2.2);
        capeRot = 0.18 * (1 - p) + wind * 0.05;
      } else if (u < 0.38) {
        // PHASE 2A: Reach UP & BACK Behind Shoulder Directly Into Back Quiver! (響背伸手拿箭)
        const p = (u - 0.17) / 0.21;
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        waistRot = 0.07 * ease; // natural forward lean as right arm reaches behind back!
        headIntentRot = -0.06 * ease;
        bowRot = 0.14 * ease; // left bow arm lowers comfortably while reaching for fresh arrow
        // Smooth curved arc from ear up-back into quiver mouth!
        const startX = -0.06 * bodyH;
        const startY = -0.78 * bodyH;
        handTargetX = startX + (quiverX - startX) * ease;
        handTargetY = startY + (quiverY - startY) * ease - Math.sin(ease * Math.PI) * 0.04 * bodyH;
        ikBendDir = 1; // bends elbow gracefully out-back so upper arm & forearm fold cleanly up behind shoulder!
        drawPull = 0;
        arrowMode = p > 0.68 ? 'quiver' : 'none';
        quiverProgress = p > 0.68 ? ((p - 0.68) / 0.32) * 0.3 : 0;
      } else if (u < 0.56) {
        // PHASE 2B: Pull Fresh Red-Fletched Arrow UP & OUT of Back Quiver -> Sweep Forward to Bowstring! (拔箭上弦)
        const p = (u - 0.38) / 0.18;
        const ease = 1 - Math.pow(1 - p, 2.3);
        waistRot = 0.07 * (1 - ease);
        headIntentRot = -0.06 * (1 - ease);
        bowRot = 0.14 * (1 - ease) - 0.02 * ease; // left bow arm lifts smoothly back to aim!
        const bp = getBowPoints(bowRot, 1.0);
        const nockX = (bp.topTip.x + bp.botTip.x) * 0.5 - 2 * s;
        const nockY = bp.rest.y;
        // High sweeping arc lifting arrow cleanly out of quiver over shoulder down onto the bowstring!
        handTargetX = quiverX + (nockX - quiverX) * ease;
        handTargetY = quiverY + (nockY - quiverY) * ease - Math.sin(ease * Math.PI) * 0.14 * bodyH;
        ikBendDir = 1;
        drawPull = 0;
        arrowMode = 'quiver';
        quiverProgress = 0.3 + ease * 0.7;
      } else {
        // PHASE 3: Nock onto Live Bowstring & Draw Elbow Straight Back Horizontally to Cheek! (搭箭拉滿弓!)
        const p = (u - 0.56) / 0.44;
        const ease = 1 - Math.pow(1 - p, 2.1);
        legScaleY = 1 - 0.035 * ease; // athletic brace into pedestal!
        waistRot = -0.09 * ease; // upper torso braces naturally against heavy draw tension!
        headIntentRot = 0.04 * ease; // eyes sight right down the arrow shaft!
        bowRot = -0.02 - 0.02 * ease;
        bowFlexX = 1 - 0.07 * ease; // golden dragon-horn bow visibly flexes!
        const bp = getBowPoints(bowRot, bowFlexX);
        const nockStartX = (bp.topTip.x + bp.botTip.x) * 0.5 - 2 * s;
        const nockStartY = bp.rest.y;
        const cheekX = -0.015 * bodyH;
        const cheekY = -0.77 * bodyH;
        handTargetX = nockStartX + (cheekX - nockStartX) * ease;
        handTargetY = nockStartY + (cheekY - nockStartY) * ease;
        ikBendDir = 1; // draws elbow cleanly back horizontally behind shoulder!
        drawPull = ease;
        arrowMode = 'nocked';
        capeRot = 0.11 * ease + wind * 0.05;
      }
    }

    const bp = getBowPoints(bowRot, bowFlexX);
    const ik = this.solve2BoneIK(shX, shY, handTargetX, handTargetY, L1, L2, ikBendDir);
    const upperArmAng = Math.atan2(ik.ey - shY, ik.ex - shX);

    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, false);
    }

    // --- LAYER 1: Back Cape + Visible Arrow Quiver (child of waist pivot) ---
    ctx.save();
    ctx.translate(0, waistPivotY + waistDropY);
    ctx.rotate(waistRot);
    ctx.translate(0, -waistPivotY);

    const ch = bodyH * cfg.capeScale;
    const cw = ch * (capeImg.naturalWidth / capeImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.capeDx, bodyH * cfg.capeDy);
    ctx.rotate(capeRot - waistRot * 0.35);
    ctx.drawImage(capeImg, -cw * cfg.capePx, -ch * cfg.capePy, cw, ch);
    ctx.restore();

    // --- LAYER 2: Far Left Bow-Arm + Carved Golden Recurve Bow (mounted cleanly at FAR shoulder!) ---
    ctx.save();
    ctx.translate(bowPivotX, bowPivotY);
    ctx.rotate(bowRot);
    ctx.scale(bowFlexX, 1);
    ctx.drawImage(bowArmImg, bowLeft, bowTop, bowW, bowH);
    ctx.restore();
    ctx.restore();

    // --- LAYER 3: Planted Armored Legs & War-Boots (locked on pedestal!) ---
    ctx.save();
    ctx.scale(1 + (1 - legScaleY) * 0.35, legScaleY);
    ctx.drawImage(legsImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);
    ctx.restore();

    // --- LAYER 4: Waist-Pivoted Upper Torso, Head, Live Bowstring, Arrow, 2-Bone IK Draw Arm & Seated Pauldron ---
    ctx.save();
    ctx.translate(0, waistPivotY + waistDropY);
    ctx.rotate(waistRot);
    ctx.translate(0, -waistPivotY);

    // 4a) Upper Torso
    ctx.drawImage(torsoImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);

    // 4b) Eye-Line Counter-Stabilized Head
    const hh = bodyH * cfg.headScale;
    const hw = hh * (headImg.naturalWidth / headImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.headDx, bodyH * cfg.headDy - breath * 0.4 * s);
    ctx.rotate(-waistRot * 0.55 + headIntentRot);
    ctx.drawImage(headImg, -hw * cfg.headPx, -hh * cfg.headPy, hw, hh);
    ctx.restore();

    // 4c) LIVE 60 FPS FLEXING BOWSTRING!
    const isDrawingString = arrowMode === 'nocked' && drawPull > 0.02;
    const strMidX = isDrawingString ? ik.hx : (bp.topTip.x + bp.botTip.x) * 0.5 + stringTwang;
    const strMidY = isDrawingString ? ik.hy : (bp.topTip.y + bp.botTip.y) * 0.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.94)';
    ctx.lineWidth = Math.max(1.1, 1.35 * s);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(bp.topTip.x, bp.topTip.y);
    if (isDrawingString) {
      ctx.lineTo(strMidX, strMidY);
      ctx.lineTo(bp.botTip.x, bp.botTip.y);
    } else {
      ctx.quadraticCurveTo(strMidX, strMidY, bp.botTip.x, bp.botTip.y);
    }
    ctx.stroke();
    ctx.restore();

    // 4d) LIVE 60 FPS FEATHERED GOLDEN ARROW (emerging from back quiver OR nocked & pulling taut on bow!)
    if (arrowMode !== 'none') {
      const arrowLen = 35 * s;
      let ax0: number;
      let ay0: number;
      let ax1: number;
      let ay1: number;

      if (arrowMode === 'nocked') {
        const ang = Math.atan2(bp.rest.y - ik.hy, bp.rest.x - ik.hx);
        ax0 = ik.hx - Math.cos(ang) * 2.5 * s;
        ay0 = ik.hy - Math.sin(ang) * 2.5 * s;
        ax1 = ax0 + Math.cos(ang) * arrowLen;
        ay1 = ay0 + Math.sin(ang) * arrowLen;
      } else {
        // Sliding cleanly out of back quiver & tilting horizontally as hand sweeps toward bow!
        const ang = -1.25 * (1 - quiverProgress) + 0.08 * quiverProgress;
        const visLen = arrowLen * (0.58 + quiverProgress * 0.42);
        ax0 = ik.hx - Math.cos(ang) * 5 * s;
        ay0 = ik.hy - Math.sin(ang) * 5 * s;
        ax1 = ax0 + Math.cos(ang) * visLen;
        ay1 = ay0 + Math.sin(ang) * visLen;
      }

      const ang = Math.atan2(ay1 - ay0, ax1 - ax0);
      const tipDist = Math.hypot(ax1 - ax0, ay1 - ay0);
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.1 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax0, ay0);
      ctx.lineTo(ax1, ay1);
      ctx.stroke();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.45 * s;
      ctx.stroke();

      ctx.translate(ax0, ay0);
      ctx.rotate(ang);
      // Crimson-gold fletching feathers
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.9 * s;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(6.2 * s, -2.6 * s);
      ctx.lineTo(9.0 * s, 0);
      ctx.lineTo(6.2 * s, 2.6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Fiery golden broadhead arrowhead
      ctx.fillStyle = drawPull > 0.55 ? '#fef08a' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(tipDist + 4.4 * s, 0);
      ctx.lineTo(tipDist - 3.4 * s, -2.8 * s);
      ctx.lineTo(tipDist - 1.4 * s, 0);
      ctx.lineTo(tipDist - 3.4 * s, 2.8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (arrowMode === 'nocked' && drawPull > 0.35) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = level >= 2 ? 'rgba(254, 240, 138, 0.85)' : 'rgba(251, 146, 60, 0.72)';
        ctx.beginPath();
        ctx.arc(tipDist + 2 * s, 0, (2.0 + drawPull * 2.6) * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4e) TRUE 2-BONE IK RIGHT DRAWING ARM (Crimson silk upper arm -> bending elbow -> Bronze-gold vambrace forearm -> Archer Hand!)
    this.drawArcherIKSegment(ctx, shX, shY, ik.ex, ik.ey, 4.2 * s, 3.6 * s, '#b91c2c', '#7c1420', '#3d0810', false, s);
    this.drawArcherIKSegment(ctx, ik.ex, ik.ey, ik.hx, ik.hy, 3.5 * s, 2.5 * s, '#c68228', '#7c4516', '#3a1c08', true, s);

    // Clenched warm-shaded archer thumb-draw hand gripping arrow nock / bowstring
    ctx.save();
    ctx.fillStyle = '#d49e76';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.ellipse(ik.hx, ik.hy, 3.0 * s, 2.5 * s, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 4f) INDEPENDENT SEATED GOLDEN ROARING-DRAGON SHOULDER PAULDRON CAP (never flips upside-down!)
    const ph = bodyH * (cfg.pauldronScale ?? 0.24);
    const pw = ph * (pauldronImg.naturalWidth / pauldronImg.naturalHeight);
    // Subtle organic shoulder elevation tilt (±14° max)
    const pTilt = Math.max(-0.26, Math.min(0.22, (upperArmAng - 0.6) * 0.16));
    ctx.save();
    ctx.translate(bodyH * (cfg.pauldronDx ?? -0.13), bodyH * (cfg.pauldronDy ?? -0.82));
    ctx.rotate(pTilt);
    ctx.drawImage(pauldronImg, -pw * 0.5, -ph * 0.5, pw, ph);
    ctx.restore();

    // Crisp arrow-release wind flash at bow rest
    if (releaseFlash > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = cfg.auraGlow;
      ctx.globalAlpha = releaseFlash * 0.9;
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.arc(bp.rest.x + 3 * s, bp.rest.y, (4 + (1 - releaseFlash) * 9) * s, -0.9, 0.9);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end waist-pivoted upper body

    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, true);
    }
  }

  /** Swirling elemental spirit wisps rising around boots on pedestal (concept-art aura!) */
  private static drawConceptPedestalWisps(
    ctx: CanvasRenderingContext2D,
    auraColor: string,
    auraGlow: string,
    level: 1 | 2 | 3,
    s: number,
    nowSec: number,
    isFront: boolean
  ): void {
    const count = level === 3 ? 3 : 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let i = 0; i < count; i++) {
      const phase = nowSec * 2.1 + (i / count) * Math.PI * 2;
      const sinP = Math.sin(phase);
      if (isFront ? sinP < -0.1 : sinP >= -0.1) continue;

      const rx = (21 + i * 4.5) * s;
      const rise = (level === 3 ? 28 : 16) * s;
      const a0 = phase - 0.65;
      const a1 = phase + 0.55;
      const x0 = Math.cos(a0) * rx;
      const y0 = Math.sin(a0) * 8 * s - 2 * s;
      const xm = Math.cos(phase) * (rx * 1.12);
      const ym = Math.sin(phase) * 9 * s - rise * 0.55;
      const x1 = Math.cos(a1) * (rx * 0.85);
      const y1 = Math.sin(a1) * 7 * s - rise;

      const alpha = (level === 3 ? 0.52 : 0.28) * (0.65 + Math.abs(sinP) * 0.35);
      ctx.strokeStyle = auraColor;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = (level === 3 ? 3.2 : 2.1) * s;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(xm, ym, x1, y1);
      ctx.stroke();

      ctx.strokeStyle = auraGlow;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Luminous concept-art crescent sweep ("青龍橫掃") / thrust streak / fan arcane arc */
  private static drawCombatSlashArc(
    ctx: CanvasRenderingContext2D,
    style: 'cleave' | 'thrust' | 'bow' | 'fan',
    auraColor: string,
    auraGlow: string,
    level: 1 | 2 | 3,
    intensity: number,
    phase: number,
    bodyH: number,
    s: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const tierBoost = 1 + (level - 1) * 0.14;

    if (style === 'cleave') {
      const cx = 6 * s;
      const cy = -bodyH * 0.48;
      const r = (44 + phase * 10) * tierBoost * s;
      const startA = -1.25 + phase * 0.45;
      const endA = 0.65 + phase * 0.25;

      ctx.strokeStyle = auraColor;
      ctx.globalAlpha = intensity * 0.72;
      ctx.lineWidth = (10 + intensity * 7) * s;
      ctx.beginPath();
      ctx.arc(cx, cy, r, startA, endA);
      ctx.stroke();

      ctx.strokeStyle = auraGlow;
      ctx.globalAlpha = intensity * 0.95;
      ctx.lineWidth = (3.2 + intensity * 2.5) * s;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2 * s, startA + 0.12, endA);
      ctx.stroke();
    } else if (style === 'thrust') {
      const y = -bodyH * 0.56;
      const x0 = 18 * s;
      const x1 = (58 + phase * 18) * tierBoost * s;
      const g = ctx.createLinearGradient(x0, y, x1, y);
      g.addColorStop(0, `${auraColor}00`);
      g.addColorStop(0.5, auraColor);
      g.addColorStop(1, '#ffffff');
      ctx.strokeStyle = g;
      ctx.globalAlpha = intensity * 0.9;
      ctx.lineWidth = (5.5 + intensity * 4) * s;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y - 8 * s);
      ctx.stroke();
    } else if (style === 'fan') {
      const cx = 14 * s;
      const cy = -bodyH * 0.54;
      const r = (28 + phase * 12) * tierBoost * s;
      ctx.strokeStyle = auraGlow;
      ctx.globalAlpha = intensity * 0.8;
      ctx.lineWidth = 3.5 * s;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -0.95, 0.75);
      ctx.stroke();
    }
    ctx.restore();
  }
}
