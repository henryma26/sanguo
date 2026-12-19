import { HeroRigRenderer } from './HeroRigRenderer';
import { SPINE_HERO_PARTS, SPINE_HERO_RIGS } from './spineHeroParts';
import type { HeroInstance, TdHeroKind } from './types';

/**
 * 60 FPS Spine-Style Modular Hand-Painted Hero Renderer (v3.7).
 *
 * Combines AAA painterly concept-art craftsmanship (matching the user's Guan Yu
 * Martial Saint template across all 6 Shu Heroes) with true 60 FPS multi-layer
 * skeletal articulation:
 *   Layer 1: Independent billowing embroidered war-cape
 *   Layer 2: Lv.3 swirling elemental dragon-spirit aura ribbons (from concept sheet!)
 *   Layer 3: Grounded 3/4 armored body & planted war-boots (breathing + strike lean)
 *   Layer 4: Independent sculpted head, war-helm, plume & flowing beard
 *   Layer 5: Independent shoulder-socket pivoted weapon arm + signature relic
 *            with live 60 FPS sweeping crescent slash / thrust / bow-recoil / fan-arc VFX!
 */
export class SpineHeroRenderer {
  private static images = new Map<string, HTMLImageElement>();
  private static started = false;

  /** Preloads all 24 embedded WebP modular Spine parts asynchronously */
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

  private static getReadyImg(hero: TdHeroKind, slot: 'cape' | 'body' | 'head' | 'weaponArm'): HTMLImageElement | null {
    const img = this.images.get(`${hero}_${slot}`);
    if (!img || !img.complete || img.naturalWidth <= 0) return null;
    return img;
  }

  /**
   * Renders a live 60 FPS articulated hand-painted Spine Hero anchored cleanly at planted boots (0, 0),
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
    const bodyImg = this.getReadyImg(kind, 'body');
    const headImg = this.getReadyImg(kind, 'head');
    const capeImg = this.getReadyImg(kind, 'cape');
    const armImg = this.getReadyImg(kind, 'weaponArm');

    // Graceful instant fallback during first 1-2 frames while data-URI WebPs decode
    if (!bodyImg || !headImg || !capeImg || !armImg) {
      HeroRigRenderer.drawHero(ctx, h, s, nowSec);
      return;
    }

    const cfg = SPINE_HERO_RIGS[kind];
    const level = h.level;

    // Fixed uniform heroic stature across ALL levels (Lv.1 -> Lv.2 -> Lv.3 NEVER bloats in size!)
    // Matches the user's "IN-GAME UNIT SCALE" proportion cleanly on top of the carved 3D pedestal (~76px visual height)
    const bodyH = 74.0 * s;
    const bodyW = bodyH * (bodyImg.naturalWidth / bodyImg.naturalHeight);

    // 1) Continuous 60 FPS Multi-Joint Kinematic Phase Evaluation
    const t = nowSec * 3.15 + h.pos.x * 0.03 + h.pos.y * 0.02;
    const breath = Math.sin(t) + 0.28 * Math.sin(t * 2 + 0.4);
    const wind = Math.sin(nowSec * 3.5 + h.pos.x * 0.04);

    let bodySkewX = Math.sin(t * 0.52) * 0.022;
    let bodyScaleX = 1 - breath * 0.011;
    let bodyScaleY = 1 + breath * 0.016;

    let capeRot = wind * 0.065;
    let capeScaleX = 1 + Math.sin(nowSec * 3.5 - 0.8 + h.pos.x * 0.04) * 0.05;

    let headRot = Math.sin(t * 0.65) * 0.03;
    let headBobY = -breath * 0.7 * s;

    let armRot = cfg.armRestRot + Math.sin(t * 0.85 + 0.5) * 0.042;
    let armTx = 0;
    let armTy = 0;
    let armScaleX = 1;
    let slashIntensity = 0;
    let slashPhase = 0;

    if (h.castAnim > 0.04) {
      // Heroic Ultimate Surge Pose — weapon/fan raised skyward, cape billowing!
      const c = Math.sin(Math.min(1, h.castAnim * 1.45) * Math.PI * 0.5);
      bodySkewX = -0.09 * c;
      bodyScaleY = 1 + 0.045 * c;
      capeRot = 0.24 * c + wind * 0.1;
      capeScaleX = 1 + 0.18 * c;
      headRot = -0.1 * c;
      armRot = cfg.armRestRot - (cfg.style === 'bow' ? 0.22 : 0.62) * c;
      armTy = -3.0 * s * c;
      slashIntensity = c * 0.85;
      slashPhase = 1 - h.castAnim;
    } else if (h.attackAnim > 0.74) {
      // Stage 1: Coiled Wind-up Anticipation
      const p = (1 - h.attackAnim) / 0.26;
      const ease = 1 - Math.pow(1 - p, 3);
      bodySkewX = -0.14 * ease;
      bodyScaleX = 1 + 0.035 * ease;
      bodyScaleY = 1 - 0.042 * ease;
      capeRot = 0.16 * ease;
      capeScaleX = 1 + 0.1 * ease;
      headRot = -0.07 * ease;

      if (cfg.style === 'cleave') {
        armRot = cfg.armRestRot - 0.78 * ease;
        armTx = -2.5 * s * ease;
        armTy = -2.8 * s * ease;
      } else if (cfg.style === 'thrust') {
        armRot = cfg.armRestRot - 0.16 * ease;
        armTx = -6.5 * s * ease;
        armTy = 1.2 * s * ease;
      } else if (cfg.style === 'bow') {
        armRot = cfg.armRestRot - 0.09 * ease;
        armScaleX = 1 - 0.04 * ease;
        armTx = -1.8 * s * ease;
      } else {
        // Zhuge fan wind-up
        armRot = cfg.armRestRot - 0.44 * ease;
        armTx = -2.0 * s * ease;
      }
    } else if (h.attackAnim > 0.22) {
      // Stage 2: Explosive Strike / Dragon Sweep / Lunge / Arrow Release!
      const p = (0.74 - h.attackAnim) / 0.52; // 0 -> 1
      const snap = Math.sin(Math.min(1, p * 2.6) * Math.PI * 0.5);
      const decay = Math.pow(1 - p, 1.25);

      bodySkewX = -0.14 * (1 - snap) + 0.18 * snap * decay;
      bodyScaleX = 1 + 0.055 * decay;
      bodyScaleY = 1 - 0.032 * decay;
      capeRot = 0.3 * snap * decay + wind * 0.05;
      capeScaleX = 1 + 0.16 * snap * decay;
      headRot = 0.08 * snap * decay;

      if (cfg.style === 'cleave') {
        // Huge Guan Yu "青龍橫掃" / Ma Chao sweeping arc!
        armRot = cfg.armRestRot - 0.78 * (1 - snap) + 0.64 * snap;
        armTx = 4.2 * s * snap * decay;
        armTy = 2.0 * s * snap * decay;
        slashIntensity = p < 0.55 ? 1 - p / 0.55 : 0;
        slashPhase = Math.min(1, p / 0.55);
      } else if (cfg.style === 'thrust') {
        // Violent Zhang Fei / Zhao Yun spear lunge!
        armRot = cfg.armRestRot - 0.16 * (1 - snap) + 0.13 * snap * decay;
        armTx = (-6.5 * (1 - snap) + 11.5 * snap * decay) * s;
        slashIntensity = p < 0.48 ? 1 - p / 0.48 : 0;
        slashPhase = Math.min(1, p / 0.48);
      } else if (cfg.style === 'bow') {
        // Crisp archery release recoil kick!
        const kick = Math.sin(Math.min(1, p * 3.2) * Math.PI);
        armRot = cfg.armRestRot - 0.14 * kick;
        armTx = -3.4 * s * kick;
        armScaleX = 1 + 0.03 * kick;
        slashIntensity = p < 0.3 ? 1 - p / 0.3 : 0;
        slashPhase = Math.min(1, p / 0.3);
      } else {
        // Graceful Zhuge Liang Crane Fan flourish!
        armRot = cfg.armRestRot - 0.44 * (1 - snap) + 0.38 * snap;
        armTx = 3.2 * s * snap * decay;
        slashIntensity = p < 0.5 ? 1 - p / 0.5 : 0;
        slashPhase = Math.min(1, p / 0.5);
      }
    } else if (h.attackAnim > 0) {
      // Stage 3: Smooth Damped Elastic Recovery to Guard
      const p = h.attackAnim / 0.22;
      const ease = p * p;
      bodySkewX = 0.06 * ease;
      capeRot = 0.08 * ease + wind * 0.05;
      if (cfg.style === 'cleave') armRot = cfg.armRestRot + 0.24 * ease;
      else if (cfg.style === 'fan') armRot = cfg.armRestRot + 0.15 * ease;
    }

    // --- LAYER 0: Subtle Swirling Elemental Dragon-Spirit Aura behind Hero (Lv.2 subtle, Lv.3 full concept-art glory!) ---
    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, false);
    }

    // --- LAYER 1..4: Unified Boot-Anchored Spine Hierarchy ---
    ctx.save();
    // Apply subtle breathing & combat coil anchored directly at planted boots (0, 0)!
    ctx.transform(1, 0, -bodySkewX, 1, 0, 0);
    ctx.scale(bodyScaleX, bodyScaleY);

    // 1) Back Cape (pivoted at upper shoulder collar — sways & billows independently at 60 FPS!)
    const ch = bodyH * cfg.capeScale;
    const cw = ch * (capeImg.naturalWidth / capeImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.capeDx, bodyH * cfg.capeDy);
    ctx.rotate(capeRot);
    ctx.scale(capeScaleX, 1);
    ctx.drawImage(capeImg, -cw * cfg.capePx, -ch * cfg.capePy, cw, ch);
    ctx.restore();

    // 2) Core Armored Body & Planted War-Boots
    ctx.drawImage(bodyImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);

    // 3) Sculpted Head, War-Helm, Plume & Flowing Beard (pivoted at neck collar!)
    const hh = bodyH * cfg.headScale;
    const hw = hh * (headImg.naturalWidth / headImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.headDx, bodyH * cfg.headDy + headBobY);
    ctx.rotate(headRot);
    ctx.drawImage(headImg, -hw * cfg.headPx, -hh * cfg.headPy, hw, hh);
    ctx.restore();

    // 4) Articulated Shoulder Pauldron + Arm + Masterwork Signature Weapon (pivoted at near shoulder socket!)
    const awH = bodyH * cfg.armScale * (armImg.naturalHeight / Math.max(armImg.naturalWidth, armImg.naturalHeight));
    const awW = awH * (armImg.naturalWidth / armImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.armDx + armTx, bodyH * cfg.armDy + armTy);
    ctx.rotate(armRot);
    ctx.scale(armScaleX, 1);
    ctx.drawImage(armImg, -awW * cfg.armPx, -awH * cfg.armPy, awW, awH);

    // Subtle Lv.3 blade-tip elemental shimmer wisps riding cleanly along the weapon tip (ZERO cheap round balls!)
    if (level === 3 && cfg.style !== 'bow') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const tipX = awW * (1 - cfg.armPx) - 10 * s;
      const tipY = -awH * cfg.armPy + 12 * s;
      const wispAlpha = 0.28 + Math.sin(nowSec * 6.5 + h.pos.x) * 0.12;
      ctx.strokeStyle = cfg.auraGlow;
      ctx.globalAlpha = wispAlpha;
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
    ctx.restore(); // end weapon arm

    ctx.restore(); // end boot-anchored Spine hierarchy

    // --- LAYER 5: Sweeping Kinetic Combat Slash / Thrust / Fan VFX (Concept Sheet "青龍橫掃" Style!) ---
    if (slashIntensity > 0.04) {
      this.drawCombatSlashArc(ctx, cfg.style, cfg.auraColor, cfg.auraGlow, level, slashIntensity, slashPhase, bodyH, s);
    }

    // --- LAYER 6: Foreground Swirling Emerald/Gold Spirit Ribbons Around Boots on Lv.2 & Lv.3! ---
    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, true);
    }
  }

  /**
   * Draws graceful swirling elemental spirit wisps rising around the Hero's boots on the pedestal,
   * directly inspired by the swirling emerald aura in the user's Guan Yu concept art!
   */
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
      // Split front vs back half of orbital ribbon cleanly for true 3D wrap-around depth!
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

  /** Draws luminous concept-art crescent sweep ("青龍橫掃") / thrust streak / fan arcane arc during active strike */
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

      // Outer radiant crescent ribbon
      ctx.strokeStyle = auraColor;
      ctx.globalAlpha = intensity * 0.72;
      ctx.lineWidth = (10 + intensity * 7) * s;
      ctx.beginPath();
      ctx.arc(cx, cy, r, startA, endA);
      ctx.stroke();

      // Razor bright inner jade/gold core edge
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
    } else if (style === 'bow') {
      // Crisp fiery bow-release flash spark at arrow rest
      const bx = 34 * s;
      const by = -bodyH * 0.58;
      ctx.fillStyle = auraGlow;
      ctx.globalAlpha = intensity * 0.85;
      ctx.beginPath();
      ctx.arc(bx, by, (5 + intensity * 4) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
