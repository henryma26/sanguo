import { TD_HEROES } from './data';
import { HeroRigRenderer } from './HeroRigRenderer';
import { SPINE_HERO_PARTS, SPINE_HERO_RIGS, type SpineHeroRigConfig } from './spineHeroParts';
import type { HeroInstance, TdHeroKind } from './types';

/**
 * 60 FPS Spine-Style Modular Hand-Painted Hero Renderer (v3.8).
 *
 * Combines AAA painterly concept-art craftsmanship (matching the user's Guan Yu
 * Martial Saint template across all 6 Shu Heroes) with true 60 FPS multi-layer
 * skeletal articulation:
 *   Layer 1: Independent billowing embroidered war-cape (plus back quiver on Huang Zhong)
 *   Layer 2: Lv.2/Lv.3 swirling elemental dragon-spirit aura ribbons (from concept sheet!)
 *   Layer 3: Grounded 3/4 armored body & planted war-boots (breathing + strike lean)
 *   Layer 4: Independent sculpted head, war-helm, plume & flowing beard
 *   Layer 5: Independent shoulder-socket pivoted weapon arm + signature relic
 *            — For Huang Zhong: true 2-arm 60 FPS archery cycle (reach behind back to quiver,
 *              pull out fresh feathered arrow, nock onto live flexing bowstring, draw taut to
 *              cheek, and snap-release with vibrating bowstring!).
 */
export class SpineHeroRenderer {
  private static images = new Map<string, HTMLImageElement>();
  private static started = false;

  /** Preloads all 25 embedded WebP modular Spine parts asynchronously */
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

  private static getReadyImg(
    hero: TdHeroKind,
    slot: 'cape' | 'body' | 'head' | 'weaponArm' | 'bowArm' | 'drawArm'
  ): HTMLImageElement | null {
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
    const cfg = SPINE_HERO_RIGS[kind];
    const bodyImg = this.getReadyImg(kind, 'body');
    const headImg = this.getReadyImg(kind, 'head');
    const capeImg = this.getReadyImg(kind, 'cape');

    if (kind === 'huangzhong') {
      const bowArmImg = this.getReadyImg('huangzhong', 'bowArm');
      const drawArmImg = this.getReadyImg('huangzhong', 'drawArm');
      if (!bodyImg || !headImg || !capeImg || !bowArmImg || !drawArmImg) {
        HeroRigRenderer.drawHero(ctx, h, s, nowSec);
        return;
      }
      this.drawHuangZhongArchery(ctx, h, cfg, bodyImg, headImg, capeImg, bowArmImg, drawArmImg, s, nowSec);
      return;
    }

    const armImg = this.getReadyImg(kind, 'weaponArm');
    if (!bodyImg || !headImg || !capeImg || !armImg) {
      HeroRigRenderer.drawHero(ctx, h, s, nowSec);
      return;
    }

    const level = h.level;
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
    let slashIntensity = 0;
    let slashPhase = 0;

    if (h.castAnim > 0.04) {
      const c = Math.sin(Math.min(1, h.castAnim * 1.45) * Math.PI * 0.5);
      bodySkewX = -0.09 * c;
      bodyScaleY = 1 + 0.045 * c;
      capeRot = 0.24 * c + wind * 0.1;
      capeScaleX = 1 + 0.18 * c;
      headRot = -0.1 * c;
      armRot = cfg.armRestRot - 0.62 * c;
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
      } else {
        // Zhuge fan wind-up
        armRot = cfg.armRestRot - 0.44 * ease;
        armTx = -2.0 * s * ease;
      }
    } else if (h.attackAnim > 0.22) {
      // Stage 2: Explosive Strike / Dragon Sweep / Spear Lunge / Fan Flourish!
      const p = (0.74 - h.attackAnim) / 0.52;
      const snap = Math.sin(Math.min(1, p * 2.6) * Math.PI * 0.5);
      const decay = Math.pow(1 - p, 1.25);

      bodySkewX = -0.14 * (1 - snap) + 0.18 * snap * decay;
      bodyScaleX = 1 + 0.055 * decay;
      bodyScaleY = 1 - 0.032 * decay;
      capeRot = 0.3 * snap * decay + wind * 0.05;
      capeScaleX = 1 + 0.16 * snap * decay;
      headRot = 0.08 * snap * decay;

      if (cfg.style === 'cleave') {
        armRot = cfg.armRestRot - 0.78 * (1 - snap) + 0.64 * snap;
        armTx = 4.2 * s * snap * decay;
        armTy = 2.0 * s * snap * decay;
        slashIntensity = p < 0.55 ? 1 - p / 0.55 : 0;
        slashPhase = Math.min(1, p / 0.55);
      } else if (cfg.style === 'thrust') {
        armRot = cfg.armRestRot - 0.16 * (1 - snap) + 0.13 * snap * decay;
        armTx = (-6.5 * (1 - snap) + 11.5 * snap * decay) * s;
        slashIntensity = p < 0.48 ? 1 - p / 0.48 : 0;
        slashPhase = Math.min(1, p / 0.48);
      } else {
        armRot = cfg.armRestRot - 0.44 * (1 - snap) + 0.38 * snap;
        armTx = 3.2 * s * snap * decay;
        slashIntensity = p < 0.5 ? 1 - p / 0.5 : 0;
        slashPhase = Math.min(1, p / 0.5);
      }
    } else if (h.attackAnim > 0) {
      const p = h.attackAnim / 0.22;
      const ease = p * p;
      bodySkewX = 0.06 * ease;
      capeRot = 0.08 * ease + wind * 0.05;
      if (cfg.style === 'cleave') armRot = cfg.armRestRot + 0.24 * ease;
      else if (cfg.style === 'fan') armRot = cfg.armRestRot + 0.15 * ease;
    }

    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, false);
    }

    ctx.save();
    ctx.transform(1, 0, -bodySkewX, 1, 0, 0);
    ctx.scale(bodyScaleX, bodyScaleY);

    // 1) Back Cape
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

    // 3) Sculpted Head, War-Helm, Plume & Flowing Beard
    const hh = bodyH * cfg.headScale;
    const hw = hh * (headImg.naturalWidth / headImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.headDx, bodyH * cfg.headDy + headBobY);
    ctx.rotate(headRot);
    ctx.drawImage(headImg, -hw * cfg.headPx, -hh * cfg.headPy, hw, hh);
    ctx.restore();

    // 4) Articulated Shoulder Pauldron + Arm + Masterwork Signature Weapon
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
    ctx.restore();

    ctx.restore();

    if (slashIntensity > 0.04) {
      this.drawCombatSlashArc(ctx, cfg.style, cfg.auraColor, cfg.auraGlow, level, slashIntensity, slashPhase, bodyH, s);
    }

    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, true);
    }
  }

  /**
   * Dedicated 60 FPS Master-Archer Choreography for Huang Zhong (黃忠 · 百步穿楊):
   * Synced directly to `h.attackTimer` & `h.attackAnim` so every single shot visibly plays:
   *   1) Snap-Release Recoil & Twanging Live Bowstring (u = 0.00 -> 0.18)
   *   2) Right Arm Reaches UP & BACK Behind Shoulder into Back Quiver, Grips & Pulls Fresh Arrow Out! (u = 0.18 -> 0.56)
   *   3) Right Hand Sweeps to Bow, Nocks Arrow & Smoothly Draws Taut Bowstring Back to Cheek! (u = 0.56 -> 1.00)
   *   4) Projectile Launches Right at Full Draw (u = 1.00 -> 0.00)!
   */
  private static drawHuangZhongArchery(
    ctx: CanvasRenderingContext2D,
    h: HeroInstance,
    cfg: SpineHeroRigConfig,
    bodyImg: HTMLImageElement,
    headImg: HTMLImageElement,
    capeImg: HTMLImageElement,
    bowArmImg: HTMLImageElement,
    drawArmImg: HTMLImageElement,
    s: number,
    nowSec: number
  ): void {
    const level = h.level;
    const bodyH = 74.0 * s;
    const bodyW = bodyH * (bodyImg.naturalWidth / bodyImg.naturalHeight);

    const t = nowSec * 3.1 + h.pos.x * 0.03 + h.pos.y * 0.02;
    const breath = Math.sin(t) + 0.25 * Math.sin(t * 2);
    const wind = Math.sin(nowSec * 3.5 + h.pos.x * 0.04);

    // Exact shot cycle progress u in [0..1] synced to TdEngine's real attackTimer!
    const speedBoost = h.level === 3 ? 0.84 : h.level === 2 ? 0.92 : 1;
    const fullInterval = TD_HEROES.huangzhong.attackInterval * speedBoost;
    const isActiveCycle = h.attackTimer > 0.001 || h.attackAnim > 0.01 || h.castAnim > 0.04;
    const u = isActiveCycle ? Math.max(0, Math.min(1, 1 - h.attackTimer / fullInterval)) : -1;

    // Default poised idle archer stance (arrow lightly nocked & ready)
    let bodySkewX = Math.sin(t * 0.5) * 0.018;
    let bodyScaleY = 1 + breath * 0.015;
    let capeRot = wind * 0.06;
    let headRot = Math.sin(t * 0.6) * 0.025;
    let bowRot = 0.05 + Math.sin(t * 0.8) * 0.025;
    let bowFlexX = 1.0;

    // Right drawing arm shoulder-socket transform & live arrow state
    let drawRot = -0.06 + Math.sin(t * 0.8) * 0.03;
    let drawTx = 3.2 * s;
    let drawTy = 1.2 * s;
    let drawPull = 0.16; // 0 = string straight, 1 = full draw to cheek!
    let stringTwang = 0; // post-release damped string oscillation
    let arrowInHandPhase = 0; // 0 = none, 0..1 = sliding out of quiver in hand, 2 = nocked horizontally on bow!
    let releaseFlash = 0;

    if (h.castAnim > 0.04) {
      // Ultimate Volley: Bow aimed proudly skyward-forward, rapid pulsing draw!
      const c = Math.sin(Math.min(1, h.castAnim * 1.4) * Math.PI * 0.5);
      bodySkewX = -0.08 * c;
      capeRot = 0.22 * c + wind * 0.08;
      bowRot = -0.32 * c;
      drawPull = 0.85 * c;
      drawRot = -0.35 * c;
      drawTx = (-4.5 * c) * s;
      arrowInHandPhase = 2;
      bowFlexX = 1 - 0.06 * c;
      releaseFlash = c * 0.7;
    } else if (u >= 0) {
      if (u < 0.18) {
        // PHASE 1: Crisp Release Recoil & Twanging Bowstring!
        const p = u / 0.18;
        const recoil = Math.sin(p * Math.PI);
        bodySkewX = -0.06 * (1 - p);
        bowRot = -0.14 * recoil;
        drawRot = -0.22 * (1 - p * 0.5);
        drawTx = (-6.5 - recoil * 2.5) * s;
        drawTy = (-1.5 * recoil) * s;
        drawPull = 0;
        stringTwang = Math.sin(p * Math.PI * 5.5) * (1 - p) * 3.8 * s;
        arrowInHandPhase = 0; // arrow just left the bow!
        releaseFlash = Math.max(0, 1 - p * 2.2);
        capeRot = 0.18 * (1 - p) + wind * 0.05;
      } else if (u < 0.37) {
        // PHASE 2A: Reach UP & BACK Over Shoulder Directly Into Back Quiver! (響背伸手入箭壺)
        const p = (u - 0.18) / 0.19;
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        bodySkewX = 0.04 * ease; // slight lean forward as right shoulder rotates back to quiver!
        headRot = -0.08 * ease; // subtle glance/focus
        bowRot = 0.14 * ease; // left bow-arm relaxes slightly while right hand reaches back
        drawRot = -0.11 - ease * 1.62; // swings smoothly UP & BACK (-100 deg) directly to quiver feathers!
        drawTx = (-6.5 + ease * 1.5) * s;
        drawTy = (-ease * 4.5) * s;
        drawPull = 0;
        arrowInHandPhase = p > 0.65 ? (p - 0.65) / 0.35 * 0.35 : 0; // fingers grip fresh arrow in quiver!
      } else if (u < 0.56) {
        // PHASE 2B: Pull Fresh Feathered Arrow Out of Back Quiver & Sweep Forward to Bowstring! (拔箭上弦)
        const p = (u - 0.37) / 0.19;
        const ease = 1 - Math.pow(1 - p, 2.4);
        bodySkewX = 0.04 * (1 - ease);
        headRot = -0.08 * (1 - ease);
        bowRot = 0.14 * (1 - ease) - 0.04 * ease; // left bow-arm raises back onto target line!
        drawRot = -1.73 * (1 - ease) + -0.04 * ease; // sweeps smoothly out of quiver down to bow grip!
        drawTx = (-5.0 * (1 - ease) + 8.5 * ease) * s; // hand arrives right at bowstring!
        drawTy = (-4.5 * (1 - ease) + 0.8 * ease) * s;
        drawPull = 0;
        arrowInHandPhase = 0.35 + ease * 0.65; // fresh feathered arrow visibly travels in hand from quiver to bow!
      } else {
        // PHASE 3: Nock onto Bowstring & Smooth Full Draw to Cheek! (搭箭拉滿弓!)
        const p = (u - 0.56) / 0.44;
        const ease = 1 - Math.pow(1 - p, 2.2);
        bodySkewX = -0.075 * ease; // athletic brace against heavy draw weight!
        headRot = 0.04 * ease; // eyes locked down the arrow shaft!
        bowRot = -0.04 - 0.02 * ease;
        bowFlexX = 1 - 0.075 * ease; // recurve bow limbs visibly bend back under full tension!
        drawRot = -0.04 - 0.06 * ease;
        drawTx = (8.5 - ease * 14.5) * s; // right drawing hand pulls STRAIGHT BACK to cheek!
        drawTy = (0.8 - ease * 1.8) * s;
        drawPull = ease;
        arrowInHandPhase = 2; // locked horizontally on bow rest, pulling straight back & charging!
        capeRot = 0.1 * ease + wind * 0.05;
      }
    } else {
      // Relaxed idle ready pose
      arrowInHandPhase = 2;
    }

    if (level >= 2) {
      this.drawConceptPedestalWisps(ctx, cfg.auraColor, cfg.auraGlow, level, s, nowSec, false);
    }

    ctx.save();
    ctx.transform(1, 0, -bodySkewX, 1, 0, 0);
    ctx.scale(1 - breath * 0.01, bodyScaleY);

    // 1) Back Cape + Ornate Leather Arrow Quiver (clearly visible rising over his back-left shoulder!)
    const ch = bodyH * cfg.capeScale;
    const cw = ch * (capeImg.naturalWidth / capeImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.capeDx, bodyH * cfg.capeDy);
    ctx.rotate(capeRot);
    ctx.drawImage(capeImg, -cw * cfg.capePx, -ch * cfg.capePy, cw, ch);
    ctx.restore();

    // 2) Far Bow Arm + Carved Golden Dragon-Horn Recurve Bow (behind torso shoulder, aiming right!)
    const bowH = bodyH * (cfg.bowScale ?? 0.86);
    const bowW = bowH * (bowArmImg.naturalWidth / bowArmImg.naturalHeight);
    const bowPivotX = bodyH * (cfg.bowDx ?? 0.08);
    const bowPivotY = bodyH * (cfg.bowDy ?? -0.76);

    // Compute exact world-local coordinates of top & bottom golden bow-tips for the LIVE flexing bowstring!
    const bowLeft = -bowW * (cfg.bowPx ?? 0.22);
    const bowTop = -bowH * (cfg.bowPy ?? 0.48);
    const localTopTipX = (bowLeft + bowW * 0.44) * bowFlexX;
    const localTopTipY = bowTop + bowH * 0.07;
    const localBotTipX = (bowLeft + bowW * 0.36) * bowFlexX;
    const localBotTipY = bowTop + bowH * 0.93;
    const localRestX = (bowLeft + bowW * 0.84) * bowFlexX;
    const localRestY = bowTop + bowH * 0.49;

    const cosB = Math.cos(bowRot);
    const sinB = Math.sin(bowRot);
    const topTipX = bowPivotX + localTopTipX * cosB - localTopTipY * sinB;
    const topTipY = bowPivotY + localTopTipX * sinB + localTopTipY * cosB;
    const botTipX = bowPivotX + localBotTipX * cosB - localBotTipY * sinB;
    const botTipY = bowPivotY + localBotTipX * sinB + localBotTipY * cosB;
    const restX = bowPivotX + localRestX * cosB - localRestY * sinB;
    const restY = bowPivotY + localRestX * sinB + localRestY * cosB;

    // Draw Far Bow Arm + Carved Golden Bow
    ctx.save();
    ctx.translate(bowPivotX, bowPivotY);
    ctx.rotate(bowRot);
    ctx.scale(bowFlexX, 1);
    ctx.drawImage(bowArmImg, bowLeft, bowTop, bowW, bowH);
    ctx.restore();

    // 3) Core Armored Body & Planted War-Boots
    ctx.drawImage(bodyImg, -bodyW * 0.48, -bodyH * 0.96, bodyW, bodyH);

    // 4) Sculpted Silver-Bearded Head & Phoenix-Winged Helm
    const hh = bodyH * cfg.headScale;
    const hw = hh * (headImg.naturalWidth / headImg.naturalHeight);
    ctx.save();
    ctx.translate(bodyH * cfg.headDx, bodyH * cfg.headDy - breath * 0.65 * s);
    ctx.rotate(headRot);
    ctx.drawImage(headImg, -hw * cfg.headPx, -hh * cfg.headPy, hw, hh);
    ctx.restore();

    // Compute exact right-hand finger position in local hero coordinates!
    const dArmH = bodyH * cfg.armScale;
    const dArmW = dArmH * (drawArmImg.naturalWidth / drawArmImg.naturalHeight);
    const dPivotX = bodyH * cfg.armDx + drawTx;
    const dPivotY = bodyH * cfg.armDy + drawTy;
    // In huangzhong_drawArm.png, the archer thumb-draw hand sits at normalized (0.86, 0.72)
    const handLocalX = dArmW * (0.86 - cfg.armPx);
    const handLocalY = dArmH * (0.72 - cfg.armPy);
    const cosD = Math.cos(drawRot);
    const sinD = Math.sin(drawRot);
    const handX = dPivotX + handLocalX * cosD - handLocalY * sinD;
    const handY = dPivotY + handLocalX * sinD + handLocalY * cosD;

    // 5) LIVE 60 FPS FLEXING BOWSTRING!
    // When drawing (arrowInHandPhase === 2 && drawPull > 0), string locks cleanly onto Huang Zhong's drawing fingers!
    // Otherwise string stretches taut between bow tips with realistic post-shot twang vibration!
    const strMidX =
      arrowInHandPhase === 2 && drawPull > 0.02
        ? handX
        : (topTipX + botTipX) * 0.5 + stringTwang;
    const strMidY =
      arrowInHandPhase === 2 && drawPull > 0.02
        ? handY
        : (topTipY + botTipY) * 0.5;

    ctx.save();
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.92)';
    ctx.lineWidth = Math.max(1.1, 1.35 * s);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(topTipX, topTipY);
    if (arrowInHandPhase === 2 && drawPull > 0.02) {
      ctx.lineTo(strMidX, strMidY);
      ctx.lineTo(botTipX, botTipY);
    } else {
      ctx.quadraticCurveTo(strMidX, strMidY, botTipX, botTipY);
    }
    ctx.stroke();
    ctx.restore();

    // 6) LIVE 60 FPS FEATHERED GOLDEN ARROW!
    // Either sliding visibly out of his back quiver in his right hand (Phase 2A/2B) OR nocked & pulling taut on the bow (Phase 3)!
    if (arrowInHandPhase > 0) {
      const arrowLen = 36 * s;
      let ax0: number;
      let ay0: number;
      let ax1: number;
      let ay1: number;

      if (arrowInHandPhase === 2) {
        // Nocked on bowstring: tail at drawing hand, passing cleanly through bow rest!
        const ang = Math.atan2(restY - handY, restX - handX);
        ax0 = handX - Math.cos(ang) * 3 * s;
        ay0 = handY - Math.sin(ang) * 3 * s;
        ax1 = ax0 + Math.cos(ang) * arrowLen;
        ay1 = ay0 + Math.sin(ang) * arrowLen;
      } else {
        // Being pulled out of back quiver & swung forward in right hand!
        const ang = drawRot + 0.52;
        ax0 = handX - Math.cos(ang) * 6 * s;
        ay0 = handY - Math.sin(ang) * 6 * s;
        ax1 = ax0 + Math.cos(ang) * (arrowLen * (0.55 + arrowInHandPhase * 0.45));
        ay1 = ay0 + Math.sin(ang) * (arrowLen * (0.55 + arrowInHandPhase * 0.45));
      }

      const ang = Math.atan2(ay1 - ay0, ax1 - ax0);
      ctx.save();
      // Arrow shaft with dark ink contour
      ctx.strokeStyle = '#0c0910';
      ctx.lineWidth = 3.2 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax0, ay0);
      ctx.lineTo(ax1, ay1);
      ctx.stroke();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5 * s;
      ctx.stroke();

      // Crimson-gold fletching feathers at nock tail!
      ctx.translate(ax0, ay0);
      ctx.rotate(ang);
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#0c0910';
      ctx.lineWidth = 0.9 * s;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(6.5 * s, -2.8 * s);
      ctx.lineTo(9.5 * s, 0);
      ctx.lineTo(6.5 * s, 2.8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gleaming fiery golden broadhead arrowhead (brightens as full draw charges!)
      const tipDist = Math.hypot(ax1 - ax0, ay1 - ay0);
      ctx.fillStyle = drawPull > 0.55 ? '#fef08a' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(tipDist + 4.5 * s, 0);
      ctx.lineTo(tipDist - 3.5 * s, -3.0 * s);
      ctx.lineTo(tipDist - 1.5 * s, 0);
      ctx.lineTo(tipDist - 3.5 * s, 3.0 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (arrowInHandPhase === 2 && drawPull > 0.35) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = level >= 2 ? 'rgba(254, 240, 138, 0.85)' : 'rgba(251, 146, 60, 0.72)';
        ctx.beginPath();
        ctx.arc(tipDist + 2 * s, 0, (2.2 + drawPull * 2.8) * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7) Near Golden Phoenix Pauldron + Articulated Right Drawing Arm (reaches back to quiver -> pulls string!)
    ctx.save();
    ctx.translate(dPivotX, dPivotY);
    ctx.rotate(drawRot);
    ctx.drawImage(drawArmImg, -dArmW * cfg.armPx, -dArmH * cfg.armPy, dArmW, dArmH);
    ctx.restore();

    // Release spark burst right at the bow rest on the exact frame the arrow launches!
    if (releaseFlash > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = cfg.auraGlow;
      ctx.globalAlpha = releaseFlash * 0.9;
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.arc(restX + 3 * s, restY, (4 + (1 - releaseFlash) * 9) * s, -0.9, 0.9);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end boot-anchored transform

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
