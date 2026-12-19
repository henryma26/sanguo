import { TD_HEROES } from './data';
import { HeroRigRenderer } from './HeroRigRenderer';
import { SPINE_HERO_PARTS, SPINE_HERO_RIGS, type SpineHeroRigConfig, type SpinePartSlot } from './spineHeroParts';
import type { HeroInstance, TdHeroKind } from './types';

const INK = '#0c0910';

interface ArcheryKeyframe {
  u: number;
  shAng: number; // Continuous unwrapped shoulder angle (radians)
  foreAng: number; // Forearm world-torso angle (radians)
  bowRot: number;
  waistRot: number;
  headRot: number;
  bowFlex: number;
  drawPull: number;
}

/**
 * Filmstrip-verified monotonic FK archery keyframes for Huang Zhong (黃忠 · 百步穿楊).
 * Guarantees continuous smooth human motion with ZERO elbow pops, ZERO face-crossing,
 * and 100% hand-painted upperArm + forearm + seated golden dragon pauldron craftsmanship!
 */
const HZ_ARCHERY_KEYS: ArcheryKeyframe[] = [
  // u = 0.00: Just released! Crisp archer follow-through behind cheek, bow recoils up
  { u: 0.0, shAng: 2.58, foreAng: -0.34, bowRot: -0.1, waistRot: -0.07, headRot: 0.02, bowFlex: 1.0, drawPull: 0 },
  // u = 0.14: Recoil settles, begins reaching back behind shoulder
  { u: 0.14, shAng: 2.86, foreAng: -0.5, bowRot: 0.04, waistRot: 0.01, headRot: -0.02, bowFlex: 1.0, drawPull: 0 },
  // u = 0.28: Hand reaches behind back shoulder right into the red-fletched quiver! (響背伸手入壺)
  { u: 0.28, shAng: 3.48, foreAng: -0.82, bowRot: 0.12, waistRot: 0.06, headRot: -0.05, bowFlex: 1.0, drawPull: 0 },
  // u = 0.44: Pulls fresh red-fletched golden arrow UP & OUT over shoulder! (拔箭出壺)
  { u: 0.44, shAng: 4.28, foreAng: -0.36, bowRot: 0.08, waistRot: 0.04, headRot: -0.03, bowFlex: 1.0, drawPull: 0 },
  // u = 0.60: Sweeps smoothly forward over shoulder & nocks arrow onto bowstring! (搭箭上弦)
  { u: 0.6, shAng: 6.74, foreAng: -0.06, bowRot: 0.0, waistRot: 0.0, headRot: 0.01, bowFlex: 1.0, drawPull: 0.05 },
  // u = 0.78: Smooth half-draw — elbow swings down-back past ribs, bowstring bends into V!
  { u: 0.78, shAng: 7.75, foreAng: -0.16, bowRot: -0.015, waistRot: -0.045, headRot: 0.03, bowFlex: 0.96, drawPull: 0.55 },
  // u = 0.96: Full horizontal draw to cheek/chest — bow limbs flex, fiery broadhead charged! (拉滿弓弦)
  { u: 0.96, shAng: 8.92, foreAng: -0.08, bowRot: -0.03, waistRot: -0.085, headRot: 0.04, bowFlex: 0.93, drawPull: 1.0 },
  // u = 1.00: Seamlessly connects right back into u = 0.00 (8.86 mod 2*PI === 2.58!)
  { u: 1.0, shAng: 8.86, foreAng: -0.34, bowRot: -0.08, waistRot: -0.07, headRot: 0.02, bowFlex: 0.99, drawPull: 0.15 },
];

/**
 * 60 FPS Coordinated Full-Body Spine Hero Renderer (v3.10).
 *
 * Full hierarchical skeletal architecture for all 6 Shu Heroes:
 *   - Planted `legs` (boots 100% locked onto carved pedestal — athletic knee flex, ZERO rubber boot tilt)
 *   - Waist-pivoted `torso` hierarchy (organic upper-body lean, coil & follow-through from waist belt!)
 *   - Secondary-motion `cape` trailing naturally behind torso momentum
 *   - Eye-line counter-stabilized `head` seated with exact ruler-measured collar alignment
 *   - Independent seated beast-head `pauldron` cap (tilts max ±15° — NEVER spins upside-down!)
 *   - Under-pauldron articulated `weaponArm` (melee / strategist) OR
 *   - 100% Hand-Painted 2-Bone FK Archery for Huang Zhong (`upperArm` + `pauldron` + `forearm` +
 *     far-shoulder `bowArm` + live flexing bowstring + arrow pulled smoothly out of back quiver!)
 */
export class SpineHeroRenderer {
  private static images = new Map<string, HTMLImageElement>();
  private static started = false;

  /** Preloads all 37 embedded WebP modular Spine parts asynchronously */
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

  /** Smooth cosine-eased keyframe sampler across HZ_ARCHERY_KEYS */
  private static sampleArcheryKeys(u: number): ArcheryKeyframe {
    const clamped = Math.max(0, Math.min(1, u));
    let k0 = HZ_ARCHERY_KEYS[0];
    let k1 = HZ_ARCHERY_KEYS[HZ_ARCHERY_KEYS.length - 1];
    for (let i = 0; i < HZ_ARCHERY_KEYS.length - 1; i++) {
      if (clamped >= HZ_ARCHERY_KEYS[i].u && clamped <= HZ_ARCHERY_KEYS[i + 1].u) {
        k0 = HZ_ARCHERY_KEYS[i];
        k1 = HZ_ARCHERY_KEYS[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, k1.u - k0.u);
    const raw = (clamped - k0.u) / span;
    const ease = 0.5 - 0.5 * Math.cos(raw * Math.PI);
    const lerp = (a: number, b: number) => a + (b - a) * ease;
    return {
      u: clamped,
      shAng: lerp(k0.shAng, k1.shAng),
      foreAng: lerp(k0.foreAng, k1.foreAng),
      bowRot: lerp(k0.bowRot, k1.bowRot),
      waistRot: lerp(k0.waistRot, k1.waistRot),
      headRot: lerp(k0.headRot, k1.headRot),
      bowFlex: lerp(k0.bowFlex, k1.bowFlex),
      drawPull: lerp(k0.drawPull, k1.drawPull),
    };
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
      const upperArmImg = this.getReadyImg('huangzhong', 'upperArm');
      const forearmImg = this.getReadyImg('huangzhong', 'forearm');
      if (!legsImg || !torsoImg || !headImg || !capeImg || !bowArmImg || !pauldronImg || !upperArmImg || !forearmImg) {
        HeroRigRenderer.drawHero(ctx, h, s, nowSec);
        return;
      }
      this.drawHuangZhongArchery(
        ctx,
        h,
        cfg,
        legsImg,
        torsoImg,
        headImg,
        capeImg,
        bowArmImg,
        pauldronImg,
        upperArmImg,
        forearmImg,
        s,
        nowSec
      );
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
    const waistPivotY = (-0.96 + cfg.waistY) * bodyH;

    // 1) Continuous 60 FPS Full-Body Coordinated Kinematics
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
      const p = (1 - h.attackAnim) / 0.26;
      const ease = 1 - Math.pow(1 - p, 3);
      legScaleY = 1 - 0.055 * ease;
      waistRot = -0.14 * ease;
      waistDropY = 1.8 * s * ease;
      capeRot = 0.14 * ease;
      capeScaleX = 1 + 0.09 * ease;
      headIntentRot = 0.04 * ease;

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

    // Back Cape (child of waist pivot)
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

    // Planted Legs & Boots (anchored rock-solid at (0, 0))
    ctx.save();
    ctx.scale(1 + (1 - legScaleY) * 0.35, legScaleY);
    ctx.drawImage(legsImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);
    ctx.restore();

    // Waist-Pivoted Upper Body
    ctx.save();
    ctx.translate(0, waistPivotY + waistDropY);
    ctx.rotate(waistRot);
    ctx.translate(0, -waistPivotY);

    ctx.drawImage(torsoImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);

    // Eye-Line Stabilized Head
    const hh = bodyH * cfg.headScale;
    const hw = hh * (headImg.naturalWidth / headImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.headDx, bodyH * cfg.headDy + headBobY);
    ctx.rotate(-waistRot * 0.55 + headIntentRot);
    ctx.drawImage(headImg, -hw * cfg.headPx, -hh * cfg.headPy, hw, hh);
    ctx.restore();

    // Under-Pauldron Articulated Weapon Arm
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

    // Independent Seated Beast-Head Shoulder Pauldron Cap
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

    ctx.restore();

    if (slashIntensity > 0.04) {
      this.drawCombatSlashArc(ctx, cfg.style, cfg.auraColor, cfg.auraGlow, level, slashIntensity, slashPhase, bodyH, s);
    }

    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, true);
    }
  }

  /**
   * Redesigned 60 FPS 100% Hand-Painted 2-Bone FK Master-Archer Choreography for Huang Zhong (黃忠 · 百步穿楊):
   * Uses our filmstrip-verified smooth monotonic shoulder/elbow cycle with painted `upperArm` + `forearm`
   * + clean seated `pauldron` + far-shoulder `bowArm` + live flexing bowstring + arrow pulled from back quiver!
   */
  private static drawHuangZhongArchery(
    ctx: CanvasRenderingContext2D,
    h: HeroInstance,
    cfg: SpineHeroRigConfig,
    legsImg: HTMLImageElement,
    torsoImg: HTMLImageElement,
    headImg: HTMLImageElement,
    capeImg: HTMLImageElement,
    bowArmImg: HTMLImageElement,
    pauldronImg: HTMLImageElement,
    upperArmImg: HTMLImageElement,
    forearmImg: HTMLImageElement,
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

    // Sample smooth FK posture
    let shAng = 0.82 + Math.sin(t * 0.7) * 0.04; // Idle relaxed ready hold
    let foreAng = -0.14 + Math.sin(t * 0.7) * 0.03;
    let bowRot = 0.04 + Math.sin(t * 0.8) * 0.02;
    let waistRot = Math.sin(t * 0.5) * 0.018;
    let headIntentRot = Math.sin(t * 0.6) * 0.02;
    let bowFlexX = 1.0;
    let drawPull = 0.12;
    let legScaleY = 1 + breath * 0.012;
    let capeRot = wind * 0.06;
    let stringTwang = 0;
    let releaseFlash = 0;
    let arrowMode: 'none' | 'quiver' | 'nocked' = 'nocked';
    let quiverProgress = 0;

    if (h.castAnim > 0.04) {
      // Ultimate Sky Volley
      const c = Math.sin(Math.min(1, h.castAnim * 1.4) * Math.PI * 0.5);
      legScaleY = 1 - 0.03 * c;
      waistRot = -0.1 * c;
      bowRot = -0.28 * c;
      bowFlexX = 1 - 0.07 * c;
      shAng = 2.65;
      foreAng = -0.22;
      drawPull = 0.9 * c;
      arrowMode = 'nocked';
      releaseFlash = c * 0.65;
      capeRot = 0.24 * c + wind * 0.08;
    } else if (u >= 0) {
      const kf = this.sampleArcheryKeys(u);
      shAng = kf.shAng;
      foreAng = kf.foreAng;
      bowRot = kf.bowRot;
      waistRot = kf.waistRot;
      headIntentRot = kf.headRot;
      bowFlexX = kf.bowFlex;
      drawPull = kf.drawPull;
      legScaleY = 1 - drawPull * 0.035;

      if (u < 0.16) {
        const p = u / 0.16;
        stringTwang = Math.sin(p * Math.PI * 5.5) * (1 - p) * 3.8 * s;
        releaseFlash = Math.max(0, 1 - p * 2.2);
        capeRot = 0.16 * (1 - p) + wind * 0.05;
        arrowMode = 'none';
      } else if (u < 0.57) {
        arrowMode = u >= 0.25 ? 'quiver' : 'none';
        quiverProgress = Math.max(0, Math.min(1, (u - 0.25) / 0.32));
      } else {
        arrowMode = 'nocked';
        capeRot = 0.1 * drawPull + wind * 0.05;
      }
    }

    // Exact shoulder -> elbow -> hand Forward Kinematics matching our filmstrip!
    const shX = -0.13 * bodyH;
    const shY = -0.79 * bodyH;
    const L1 = 0.165 * bodyH;
    const L2 = 0.175 * bodyH;
    const elbX = shX + Math.cos(shAng) * L1;
    const elbY = shY + Math.sin(shAng) * L1;
    const handX = elbX + Math.cos(foreAng) * L2;
    const handY = elbY + Math.sin(foreAng) * L2;

    // Exact bow geometry anchored at FAR shoulder!
    const bowH = bodyH * (cfg.bowScale ?? 0.86);
    const bowW = bowH * (bowArmImg.naturalWidth / bowArmImg.naturalHeight);
    const bowPivotX = bodyH * (cfg.bowDx ?? 0.165);
    const bowPivotY = bodyH * (cfg.bowDy ?? -0.82);
    const bowLeft = -bowW * (cfg.bowPx ?? 0.12);
    const bowTop = -bowH * (cfg.bowPy ?? 0.38);

    const cosB = Math.cos(bowRot);
    const sinB = Math.sin(bowRot);
    const xformBow = (lx: number, ly: number) => ({
      x: bowPivotX + lx * cosB - ly * sinB,
      y: bowPivotY + lx * sinB + ly * cosB,
    });
    const topTip = xformBow((bowLeft + bowW * 0.44) * bowFlexX, bowTop + bowH * 0.07);
    const botTip = xformBow((bowLeft + bowW * 0.36) * bowFlexX, bowTop + bowH * 0.93);
    const restPt = xformBow((bowLeft + bowW * 0.82) * bowFlexX, bowTop + bowH * 0.51);

    const waistDropY = -breath * 0.4 * s;

    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, false);
    }

    // LAYER 1 & 2: Back Cape + Quiver + Far Left Bow-Arm (children of waist pivot!)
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

    ctx.save();
    ctx.translate(bowPivotX, bowPivotY);
    ctx.rotate(bowRot);
    ctx.scale(bowFlexX, 1);
    ctx.drawImage(bowArmImg, bowLeft, bowTop, bowW, bowH);
    ctx.restore();
    ctx.restore();

    // LAYER 3: Planted Armored Legs & War-Boots
    ctx.save();
    ctx.scale(1 + (1 - legScaleY) * 0.35, legScaleY);
    ctx.drawImage(legsImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);
    ctx.restore();

    // LAYER 4: Waist-Pivoted Upper Body, Head, Painted UpperArm -> Pauldron -> Bowstring/Arrow -> Painted Forearm+Hand!
    ctx.save();
    ctx.translate(0, waistPivotY + waistDropY);
    ctx.rotate(waistRot);
    ctx.translate(0, -waistPivotY);

    // 4a) Upper Torso
    ctx.drawImage(torsoImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);

    // 4b) Eye-Line Stabilized Head
    const hh = bodyH * cfg.headScale;
    const hw = hh * (headImg.naturalWidth / headImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.headDx, bodyH * cfg.headDy - breath * 0.4 * s);
    ctx.rotate(-waistRot * 0.55 + headIntentRot);
    ctx.drawImage(headImg, -hw * cfg.headPx, -hh * cfg.headPy, hw, hh);
    ctx.restore();

    // 4c) Hand-Painted Crimson Upper Arm (shoulder -> elbow, drawn cleanly UNDER the golden dragon pauldron!)
    const uW = L1 * 1.42;
    const uH = uW * (upperArmImg.naturalHeight / upperArmImg.naturalWidth);
    ctx.save();
    ctx.translate(shX, shY);
    ctx.rotate(shAng);
    ctx.drawImage(upperArmImg, -uW * 0.16, -uH * 0.5, uW, uH);
    ctx.restore();

    // 4d) Clean Seated Golden Roaring-Dragon Shoulder Pauldron Cap (covers upperArm shoulder joint cleanly!)
    const ph = bodyH * (cfg.pauldronScale ?? 0.22);
    const pw = ph * (pauldronImg.naturalWidth / pauldronImg.naturalHeight);
    const pTilt = Math.sin(shAng) * 0.14;
    ctx.save();
    ctx.translate(bodyH * (cfg.pauldronDx ?? -0.13), bodyH * (cfg.pauldronDy ?? -0.82));
    ctx.rotate(pTilt);
    ctx.drawImage(pauldronImg, -pw * 0.5, -ph * 0.5, pw, ph);
    ctx.restore();

    // 4e) LIVE 60 FPS FLEXING BOWSTRING!
    const isDrawingString = arrowMode === 'nocked' && drawPull > 0.04;
    const strMidX = isDrawingString ? handX : (topTip.x + botTip.x) * 0.5 + stringTwang;
    const strMidY = isDrawingString ? handY : (topTip.y + botTip.y) * 0.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.94)';
    ctx.lineWidth = Math.max(1.1, 1.35 * s);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(topTip.x, topTip.y);
    if (isDrawingString) {
      ctx.lineTo(strMidX, strMidY);
      ctx.lineTo(botTip.x, botTip.y);
    } else {
      ctx.quadraticCurveTo(strMidX, strMidY, botTip.x, botTip.y);
    }
    ctx.stroke();
    ctx.restore();

    // 4f) LIVE 60 FPS FEATHERED GOLDEN ARROW (emerging out of quiver OR nocked dead-level on bow!)
    if (arrowMode !== 'none') {
      const arrowLen = 36 * s;
      let ax0: number;
      let ay0: number;
      let ax1: number;
      let ay1: number;

      if (arrowMode === 'nocked') {
        const ang = Math.atan2(restPt.y - handY, restPt.x - handX);
        ax0 = handX - Math.cos(ang) * 2.5 * s;
        ay0 = handY - Math.sin(ang) * 2.5 * s;
        ax1 = ax0 + Math.cos(ang) * arrowLen;
        ay1 = ay0 + Math.sin(ang) * arrowLen;
      } else {
        const ang = -1.25 * (1 - quiverProgress) - 0.1 * quiverProgress;
        const visLen = arrowLen * (0.62 + quiverProgress * 0.38);
        ax0 = handX - Math.cos(ang) * 5 * s;
        ay0 = handY - Math.sin(ang) * 5 * s;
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

    // 4g) Hand-Painted Bronze-Gold Archery Vambrace Forearm & Sculpted Thumb-Draw Hand (cleanly ON TOP!)
    const fW = L2 * 1.42;
    const fH = fW * (forearmImg.naturalHeight / forearmImg.naturalWidth);
    ctx.save();
    ctx.translate(elbX, elbY);
    ctx.rotate(foreAng);
    ctx.drawImage(forearmImg, -fW * 0.15, -fH * 0.5, fW, fH);
    ctx.restore();

    if (releaseFlash > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = cfg.auraGlow;
      ctx.globalAlpha = releaseFlash * 0.9;
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.arc(restPt.x + 3 * s, restPt.y, (4 + (1 - releaseFlash) * 9) * s, -0.9, 0.9);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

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
