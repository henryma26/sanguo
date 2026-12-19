import type { HeroInstance } from './types';

const INK = '#0c0910';

/**
 * Dedicated 60 FPS Kingdom-Rush-style 2.5D Unit Renderer for Guan Yu (關羽 · 武聖),
 * faithfully redesigned from the user's `guan_yu_spritesheet.png` + `guan_yu_atlas.json` package!
 *
 * Matches the compact 3-head heroic TD proportions, bold readability, crisp `#0c0910` ink contours,
 * and warm twilight lighting of EnemyRigRenderer & the illustrated battlefield so Guan Yu blends
 * 100% seamlessly into the game world — zero "pasted-in realistic portrait" disconnect!
 *
 * Implements all 3 choreographies from `guan_yu_atlas.json` continuously at 60 FPS:
 *   - `idle`: Heroic ready stance with breathing, billowing crimson plume/cape & pulsing jade blade
 *   - `attack`: High two-handed overhead wind-up -> explosive downward cleave with double emerald crescent arc
 *   - `ultimate`: Full 360° spinning whirlwind cleave with dual orbital emerald & golden dragon rings
 */
export class GuanYuUnitRenderer {
  /** Draws Guan Yu's iconic glowing Green Dragon Crescent Blade (青龍偃月刀) centered on grip (0, 0) */
  private static drawCrescentBlade(
    ctx: CanvasRenderingContext2D,
    level: 1 | 2 | 3,
    s: number,
    nowSec: number,
    glowBoost = 0
  ): void {
    ctx.save();

    // 1) Long lacquered dark shaft with gold grip rings & butt spear spike (鐓)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-25 * s, 0);
    ctx.lineTo(18 * s, 0);
    ctx.stroke();

    ctx.strokeStyle = '#5c3416';
    ctx.lineWidth = 2.3 * s;
    ctx.stroke();

    // Gold decorative shaft bands & sharp butt finial
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(-24 * s, -2.1 * s);
    ctx.lineTo(-30.5 * s, 0);
    ctx.lineTo(-24 * s, 2.1 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillRect(-14 * s, -1.8 * s, 3.2 * s, 3.6 * s);
    ctx.fillRect(6 * s, -1.8 * s, 3.5 * s, 3.6 * s);

    // 2) Fluttering crimson silk tassel hanging from dragon collar
    const tWave = Math.sin(nowSec * 8.5) * 2.4 * s;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8 * s;
    ctx.beginPath();
    ctx.moveTo(15 * s, 2 * s);
    ctx.quadraticCurveTo(13 * s, 8.5 * s, 9.5 * s + tWave, 13 * s);
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.1 * s;
    ctx.stroke();

    // 3) Sculpted Golden Dragon-Head Collar (龍頭吞口)
    const dg = ctx.createLinearGradient(13 * s, -4 * s, 22 * s, 4 * s);
    dg.addColorStop(0, '#fef08a');
    dg.addColorStop(0.5, '#eab308');
    dg.addColorStop(1, '#854d0e');
    ctx.fillStyle = dg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.moveTo(14 * s, -3.5 * s);
    ctx.lineTo(21.5 * s, -4.4 * s);
    ctx.lineTo(24 * s, 0);
    ctx.lineTo(21.5 * s, 4.4 * s);
    ctx.lineTo(14 * s, 3.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4) Luminous Emerald-Jade Blade Aura (matching the glowing jade blade in guan_yu_spritesheet.png!)
    const pulse = 0.72 + Math.sin(nowSec * 5.2) * 0.16 + glowBoost * 0.35;
    const auraRadius = (level === 3 ? 21 : level === 2 ? 17.5 : 15) * s;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bgGlow = ctx.createRadialGradient(34 * s, -1.5 * s, 2 * s, 34 * s, -1.5 * s, auraRadius);
    bgGlow.addColorStop(0, `rgba(110, 231, 183, ${Math.min(0.95, 0.58 * pulse)})`);
    bgGlow.addColorStop(0.55, `rgba(16, 185, 129, ${Math.min(0.75, 0.32 * pulse)})`);
    bgGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = bgGlow;
    ctx.beginPath();
    ctx.ellipse(34 * s, -1.5 * s, auraRadius * 1.15, auraRadius * 0.65, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5) Crisp Sculpted Jade-Emerald Crescent Broad-Blade with Dorsal Hook
    const bladeGrad = ctx.createLinearGradient(21 * s, -8 * s, 48 * s, 6 * s);
    bladeGrad.addColorStop(0, '#047857');
    bladeGrad.addColorStop(0.42, '#34d399');
    bladeGrad.addColorStop(0.82, '#a7f3d0');
    bladeGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = bladeGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.55 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(21 * s, -2.5 * s);
    ctx.lineTo(31 * s, -3.5 * s);
    ctx.lineTo(29.5 * s, -6.5 * s); // dorsal barb
    ctx.lineTo(35.5 * s, -4.4 * s);
    ctx.quadraticCurveTo(42.5 * s, -5.0 * s, 49.5 * s, -7.2 * s); // sharp curved point
    ctx.quadraticCurveTo(45.5 * s, 6.2 * s, 31.5 * s, 8.0 * s); // wide crescent cutting belly
    ctx.lineTo(23.5 * s, 3.6 * s);
    ctx.lineTo(21 * s, 2.2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner bright jade energy ridge
    ctx.strokeStyle = level === 3 ? '#fef9c3' : '#ecfdf5';
    ctx.lineWidth = (level === 3 ? 1.5 : 1.1) * s;
    ctx.beginPath();
    ctx.moveTo(24.5 * s, 1.0 * s);
    ctx.quadraticCurveTo(36 * s, 2.5 * s, 45.5 * s, -4.5 * s);
    ctx.stroke();

    ctx.restore();
  }

  /** Draws one sculpted golden dragon-head shoulder pauldron with emerald jewel inlay */
  private static drawGoldenPauldron(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    rx: number,
    ry: number,
    rot: number,
    level: 1 | 2 | 3,
    s: number
  ): void {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);

    // Lower lamellar shoulder skirt rim
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.44, rx * 0.9, ry * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Main domed gold-lacquered dragon pauldron
    const pg = ctx.createRadialGradient(-rx * 0.25, -ry * 0.3, 0.8, 0, 0, rx * 1.15);
    pg.addColorStop(0, '#fef08a');
    pg.addColorStop(0.45, '#eab308');
    pg.addColorStop(0.82, '#a16207');
    pg.addColorStop(1, '#451a03');
    ctx.fillStyle = pg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Iconic emerald jade inlay stud matching guan_yu_spritesheet.png!
    ctx.fillStyle = level >= 2 ? '#6ee7b7' : '#34d399';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9 * s;
    ctx.beginPath();
    ctx.arc(0, 0.4 * s, (level === 3 ? 2.1 : 1.7) * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lv.3 flared dragon wing-crest on shoulder
    if (level === 3) {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1 * s;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.72, -ry * 0.3);
      ctx.lineTo(-rx * 1.15, -ry * 1.1);
      ctx.lineTo(-rx * 0.12, -ry * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Main 60 FPS Entry Point: Renders Guan Yu cleanly anchored at planted boots (0, 0),
   * facing +X natively (caller applies horizontal `facingBlend` scale).
   */
  public static draw(
    ctx: CanvasRenderingContext2D,
    h: HeroInstance,
    s: number,
    nowSec: number
  ): void {
    const level = h.level;
    const t = nowSec * 3.6 + h.pos.x * 0.03;
    const breath = Math.sin(t) + 0.25 * Math.sin(t * 2);
    const wind = Math.sin(nowSec * 5.4 + h.pos.x * 0.04);

    // Compact heroic 3-head Kingdom-Rush TD proportions (matches EnemyRigRenderer & user's spritesheet!)
    // Total visual height ~58-64px at s = 1 — bold, solid, zero visual disconnect!
    const torsoW = 21.5 * s;
    const torsoH = 21.5 * s;
    const skirtH = 11.5 * s;
    const footLift = 4.5 * s;

    // 1) Evaluate 60 FPS Animation State: `ultimate` (10-frame spin) vs `attack` (8-frame cleave) vs `idle` (6-frame ready)
    let bodyBobY = -breath * 0.85 * s;
    let bodyPitch = Math.sin(t * 0.5) * 0.024;
    let bodySquashY = 1 + breath * 0.016;
    let bodySquashX = 1 - breath * 0.012;
    let bodyShiftX = 0;

    // Blade rig: pivot in front of torso, angle in radians (0 = right, -PI/2 = straight up overhead, +PI/2 = straight down)
    let bladeX = 2.5 * s;
    let bladeY = -21.5 * s;
    let bladeRot = -0.34 + Math.sin(t * 0.85) * 0.045;
    let bladeGlow = 0;
    let capeFlare = wind * 2.2 * s;

    // Attack crescent slash arc (row 1 frames 3-5)
    let cleaveArcAlpha = 0;
    let cleaveArcProgress = 0;

    // Ultimate 360° dual whirlwind rings (row 2 frames 3-8)
    let ultRingAlpha = 0;
    let ultSpinAngle = 0;
    let ultChargeRing = 0;
    let spinSquashX = 1; // smooth 3D spin turn during Ultimate!

    if (h.castAnim > 0.02) {
      // === ULTIMATE: 10-Frame Spinning Dragon Sweep (青龍橫掃) ===
      const p = 1 - h.castAnim; // 0 -> 1
      if (p < 0.22) {
        // Frames 0-2: Coiled wind-up + emerald ring igniting beneath boots!
        const e = p / 0.22;
        const ease = 1 - Math.pow(1 - e, 2.5);
        bodySquashY = 1 - 0.08 * ease;
        bodySquashX = 1 + 0.07 * ease;
        bodyPitch = -0.14 * ease;
        bladeX = -2 * s * ease;
        bladeY = -28 * s - 5 * s * ease;
        bladeRot = -0.34 - 1.48 * ease; // hoists blade high overhead!
        bladeGlow = ease * 0.8;
        ultChargeRing = ease;
        capeFlare = 7 * s * ease;
      } else if (p < 0.86) {
        // Frames 3-8: Full 360° Spinning Whirlwind with dual emerald-jade & golden orbital energy rings!
        const e = (p - 0.22) / 0.64; // 0 -> 1
        ultSpinAngle = e * Math.PI * 4.0; // 2 full heroic whirlwind rotations!
        ultRingAlpha = e < 0.15 ? e / 0.15 : e > 0.82 ? (1 - e) / 0.18 : 1;
        spinSquashX = Math.cos(ultSpinAngle);
        if (Math.abs(spinSquashX) < 0.22) spinSquashX = spinSquashX < 0 ? -0.22 : 0.22;
        bodyPitch = Math.sin(ultSpinAngle) * 0.12;
        bodyBobY = -2.2 * s * Math.sin(e * Math.PI);
        bladeX = Math.cos(ultSpinAngle) * 5 * s;
        bladeY = -19 * s;
        bladeRot = 0.22 + Math.sin(ultSpinAngle * 2) * 0.28;
        bladeGlow = 1.0;
        capeFlare = 11 * s;
      } else {
        // Frame 9: Crisp landing recovery
        const e = (p - 0.86) / 0.14;
        const ease = 1 - e;
        bodySquashY = 1 - 0.04 * ease;
        bladeRot = -0.34 + 0.32 * ease;
        bladeGlow = ease * 0.4;
      }
    } else if (h.attackAnim > 0.01) {
      // === ATTACK: 8-Frame Overhead Wind-up -> Explosive Downward Emerald Crescent Cleave ===
      const p = 1 - h.attackAnim; // 0 -> 1
      if (p < 0.3) {
        // Frames 0-2: Two-handed high overhead wind-up (blade straight up overhead!)
        const e = p / 0.3;
        const ease = 1 - Math.pow(1 - e, 2.8);
        bodyPitch = -0.16 * ease;
        bodySquashY = 1 - 0.06 * ease;
        bodySquashX = 1 + 0.05 * ease;
        bodyShiftX = -2.8 * s * ease;
        bladeX = -1.5 * s * ease;
        bladeY = -21.5 * s - 9.5 * s * ease;
        bladeRot = -0.34 - 1.38 * ease; // swings straight overhead (-1.72 rad)!
        bladeGlow = 0.45 * ease;
        capeFlare = 5.5 * s * ease;
      } else if (p < 0.68) {
        // Frames 3-5: Explosive downward-forward smash + HUGE double-layered glowing emerald crescent arc!
        const e = (p - 0.3) / 0.38; // 0 -> 1
        const snap = Math.sin(Math.min(1, e * 2.4) * Math.PI * 0.5);
        const decay = 1 - e;
        bodyPitch = -0.16 * (1 - snap) + 0.22 * snap * (0.4 + 0.6 * decay);
        bodySquashY = 1 - 0.05 * decay;
        bodySquashX = 1 + 0.06 * decay;
        bodyShiftX = 4.6 * s * snap * (0.35 + 0.65 * decay);
        bladeX = 4.5 * s * snap;
        bladeY = -31 * s * (1 - snap) + -16.5 * s * snap;
        bladeRot = -1.72 * (1 - snap) + 1.18 * snap; // slams all the way down-forward!
        bladeGlow = 0.95 * (1 - e * 0.4);
        capeFlare = 9.5 * s * snap;
        cleaveArcAlpha = e < 0.14 ? e / 0.14 : Math.pow(1 - e, 1.15);
        cleaveArcProgress = e;
      } else {
        // Frames 6-7: Smooth elastic return to diagonal ready guard!
        const e = (p - 0.68) / 0.32;
        const ease = 1 - Math.pow(1 - e, 2.2);
        bodyPitch = 0.08 * (1 - ease);
        bodyShiftX = 1.6 * s * (1 - ease);
        bladeX = 4.5 * s * (1 - ease) + 2.5 * s * ease;
        bladeY = -16.5 * s * (1 - ease) + -21.5 * s * ease;
        bladeRot = 1.18 * (1 - ease) + -0.34 * ease;
        bladeGlow = 0.35 * (1 - ease);
      }
    }

    // --- LAYER 0: Ultimate Charge Ring & Back Half of Dual Orbital Whirlwind Rings ---
    if (ultChargeRing > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(52, 211, 153, ${ultChargeRing * 0.85})`;
      ctx.lineWidth = 2.0 * s;
      ctx.beginPath();
      ctx.ellipse(0, -1 * s, (22 + ultChargeRing * 10) * s, (10 + ultChargeRing * 4) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (ultRingAlpha > 0.02) {
      this.drawUltimateWhirlwindRings(ctx, ultSpinAngle, ultRingAlpha, s, false);
    }

    // Lv.2 / Lv.3 Subtle Swirling Emerald Dragon-Spirit Wisps behind boots (classy, zero round blobs!)
    if (level >= 2) {
      this.drawDragonSpiritWisps(ctx, level, s, nowSec, false);
    }

    // --- LAYER 1..5: Compact Heroic 2.5D Guan Yu Character Rig (Foot-Anchored at (0, 0)) ---
    ctx.save();
    ctx.translate(bodyShiftX, 0);
    ctx.scale(bodySquashX * spinSquashX, bodySquashY);

    // 1) Planted Armored Boots (anchored solidly onto carved pedestal!)
    for (const bx of [-5.8, 5.8]) {
      ctx.fillStyle = '#3b2616';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.ellipse(bx * s, -2.2 * s, 4.6 * s, 2.6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#d4a234';
      ctx.lineWidth = 0.9 * s;
      ctx.beginPath();
      ctx.arc(bx * s, -2.5 * s, 3.0 * s, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }

    // Apply upper-body pitch & breathing bob above boots
    ctx.save();
    ctx.translate(0, -footLift + bodyBobY);
    ctx.rotate(bodyPitch);

    // 2) Flowing Dark-Emerald Gold-Trimmed Back War-Cape (matching guan_yu_spritesheet.png!)
    ctx.save();
    const cg = ctx.createLinearGradient(-torsoW * 0.7, -torsoH * 1.2, -torsoW * 1.1, 2 * s);
    cg.addColorStop(0, '#14532d');
    cg.addColorStop(0.65, '#0b361c');
    cg.addColorStop(1, '#061f10');
    ctx.fillStyle = cg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.36, -torsoH - skirtH * 0.65);
    ctx.quadraticCurveTo(-torsoW * 0.82 - capeFlare * 0.5, -skirtH * 1.1, -torsoW * 0.98 - capeFlare, 1.5 * s);
    ctx.lineTo(-torsoW * 0.25 - capeFlare * 0.3, 2.5 * s);
    ctx.lineTo(-torsoW * 0.12, -skirtH * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp golden cape border hem
    ctx.strokeStyle = level === 3 ? '#fef08a' : '#eab308';
    ctx.lineWidth = (level >= 2 ? 1.5 : 1.15) * s;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.96 - capeFlare, 0.8 * s);
    ctx.lineTo(-torsoW * 0.28 - capeFlare * 0.3, 1.8 * s);
    ctx.stroke();
    ctx.restore();

    // 3) Emerald Gold-Trimmed Battle Skirt (綠錦戰袍下擺)
    const skg = ctx.createLinearGradient(-torsoW * 0.5, -skirtH, torsoW * 0.5, 2 * s);
    skg.addColorStop(0, '#1f7a44');
    skg.addColorStop(0.55, '#14532d');
    skg.addColorStop(1, '#092b17');
    ctx.fillStyle = skg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.55 * s;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.44, -skirtH);
    ctx.lineTo(torsoW * 0.44, -skirtH);
    ctx.lineTo(torsoW * 0.56, 1.5 * s);
    ctx.lineTo(-torsoW * 0.56, 1.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Golden embroidered robe trim along skirt sides & bottom hem
    ctx.strokeStyle = level === 3 ? '#fef08a' : '#d9a420';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.48, -skirtH + 1.5 * s);
    ctx.lineTo(-torsoW * 0.52, 0.2 * s);
    ctx.lineTo(torsoW * 0.52, 0.2 * s);
    ctx.lineTo(torsoW * 0.48, -skirtH + 1.5 * s);
    ctx.stroke();

    // 4) Golden Dragon-Scale Breastplate (金漆龍鱗胸甲)
    const chTop = -skirtH - torsoH * 0.86;
    const chBot = -skirtH;
    const armg = ctx.createLinearGradient(-torsoW * 0.5, chTop, torsoW * 0.5, chBot);
    armg.addColorStop(0, '#fef08a');
    armg.addColorStop(0.38, '#d4a024');
    armg.addColorStop(0.78, '#9a6814');
    armg.addColorStop(1, '#583208');
    ctx.fillStyle = armg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.55 * s;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.48, chTop);
    ctx.quadraticCurveTo(0, chTop - 2.5 * s, torsoW * 0.48, chTop);
    ctx.lineTo(torsoW * 0.44, chBot);
    ctx.lineTo(-torsoW * 0.44, chBot);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle lamellar armor scale rows on golden chestplate
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.55)';
    ctx.lineWidth = 0.9 * s;
    for (let i = 1; i <= 2; i++) {
      const ly = chTop + ((chBot - chTop) * i) / 3.1;
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.38, ly);
      ctx.lineTo(torsoW * 0.38, ly);
      ctx.stroke();
    }

    // 5) Iconic Crimson Waist Sash & Round Golden Dragon Belt Buckle
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.48, chBot - 3.6 * s, torsoW * 0.96, 4.4 * s, 1.5 * s);
    ctx.fill();
    ctx.stroke();

    const bkg = ctx.createRadialGradient(-0.5 * s, chBot - 1.8 * s, 0.4, 0, chBot - 1.4 * s, 4.2 * s);
    bkg.addColorStop(0, '#fef9c3');
    bkg.addColorStop(0.55, '#eab308');
    bkg.addColorStop(1, '#713f12');
    ctx.fillStyle = bkg;
    ctx.beginPath();
    ctx.arc(0, chBot - 1.4 * s, 3.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 6) Twin Broad Golden Dragon Shoulder Pauldrons (exact bold Kingdom-Rush silhouette!)
    this.drawGoldenPauldron(ctx, -torsoW * 0.46, chTop + 3.5 * s, 6.8 * s, 5.2 * s, -0.18, level, s);
    this.drawGoldenPauldron(ctx, torsoW * 0.46, chTop + 3.5 * s, 6.8 * s, 5.2 * s, 0.18, level, s);

    // 7) Iconic Martial Saint Head: Crimson Face + Phoenix Eyes + Long Flowing Black Beard + Winged Emerald-Gold Helm + Red Plume!
    const headY = chTop - 5.2 * s;
    const hr = 7.2 * s;
    ctx.save();
    ctx.translate(0, headY);

    // Sweeping crimson horsehair helmet plume (紅纓) fluttering behind helm!
    const pWave = Math.sin(nowSec * 7.2) * 2.2 * s;
    const plg = ctx.createLinearGradient(-hr * 0.2, -hr * 1.4, -hr * 1.8, -hr * 0.3);
    plg.addColorStop(0, '#ef4444');
    plg.addColorStop(0.55, '#b91c1c');
    plg.addColorStop(1, '#450a0a');
    ctx.fillStyle = plg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35 * s;
    ctx.beginPath();
    ctx.moveTo(-hr * 0.15, -hr * 1.0);
    ctx.quadraticCurveTo(-hr * 1.2, -hr * 1.55 + pWave * 0.5, -hr * 1.85 - capeFlare * 0.2, -hr * 0.35 + pWave);
    ctx.quadraticCurveTo(-hr * 1.15, -hr * 0.4 + pWave * 0.4, -hr * 0.35, -hr * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crimson-flushed Martial Saint face (棗紅面)
    const fg = ctx.createRadialGradient(hr * 0.15, -hr * 0.15, 0.8, 0, 0, hr * 1.1);
    fg.addColorStop(0, '#eb7f68');
    fg.addColorStop(0.6, '#c24a38');
    fg.addColorStop(1, '#7f2318');
    ctx.fillStyle = fg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0.4 * s, hr * 0.94, hr * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fierce Phoenix Eyes & Sweeping Brows
    ctx.fillStyle = '#fef2f2';
    ctx.beginPath();
    ctx.ellipse(-hr * 0.3, -hr * 0.05, 1.55 * s, 0.8 * s, 0.15, 0, Math.PI * 2);
    ctx.ellipse(hr * 0.34, -hr * 0.05, 1.55 * s, 0.8 * s, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#140b0e';
    ctx.beginPath();
    ctx.arc(-hr * 0.26, -hr * 0.05, 0.78 * s, 0, Math.PI * 2);
    ctx.arc(hr * 0.38, -hr * 0.05, 0.78 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a0d10';
    ctx.lineWidth = 1.45 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hr * 0.62, -hr * 0.3);
    ctx.lineTo(-hr * 0.1, -hr * 0.18);
    ctx.moveTo(hr * 0.14, -hr * 0.18);
    ctx.lineTo(hr * 0.66, -hr * 0.3);
    ctx.stroke();

    // Winged Emerald-and-Gold Dragon General Helmet (將盔) — raised cleanly above brows & eyes!
    const hg = ctx.createLinearGradient(-hr, -hr * 1.65, hr, -hr * 0.5);
    hg.addColorStop(0, '#2ea45b');
    hg.addColorStop(0.55, '#156c35');
    hg.addColorStop(1, '#082c16');
    ctx.fillStyle = hg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.arc(0, -hr * 0.52, hr * 0.96, Math.PI * 0.96, Math.PI * 2.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp raised gold helmet brow rim (stays cleanly above eyebrows!)
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-hr * 0.96, -hr * 0.72, hr * 1.92, 1.85 * s);
    ctx.strokeRect(-hr * 0.96, -hr * 0.72, hr * 1.92, 1.85 * s);

    // Winged gold helmet crown (extra regal twin dragon horns on Lv.2 & Lv.3!)
    ctx.fillStyle = level === 3 ? '#fef08a' : '#eab308';
    ctx.beginPath();
    ctx.moveTo(-hr * 0.3, -hr * 0.72);
    ctx.lineTo(0, -hr * (level === 3 ? 1.65 : 1.42));
    ctx.lineTo(hr * 0.3, -hr * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (level >= 2) {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * hr * 0.4, -hr * 0.7);
        ctx.lineTo(side * hr * (level === 3 ? 1.12 : 0.88), -hr * (level === 3 ? 1.52 : 1.24));
        ctx.lineTo(side * hr * 0.66, -hr * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Subtle sculpted nose bridge & stern mouth line right above the beard
    ctx.strokeStyle = 'rgba(72, 18, 12, 0.72)';
    ctx.lineWidth = 1.0 * s;
    ctx.beginPath();
    ctx.moveTo(hr * 0.04, -hr * 0.02);
    ctx.lineTo(hr * 0.08, hr * 0.26);
    ctx.lineTo(-hr * 0.02, hr * 0.3);
    ctx.stroke();

    // Iconic Long Flowing Glossy Black Beard (美髯公 — sits cleanly below mouth, revealing crimson cheeks!)
    const bSway = Math.sin(nowSec * 4.5) * 1.4 * s;
    const bg = ctx.createLinearGradient(0, hr * 0.48, 0, hr * 2.4);
    bg.addColorStop(0, '#27232d');
    bg.addColorStop(0.55, '#131018');
    bg.addColorStop(1, '#08060c');
    ctx.fillStyle = bg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(-hr * 0.36, hr * 0.56);
    ctx.quadraticCurveTo(0, hr * 0.44, hr * 0.36, hr * 0.56);
    ctx.quadraticCurveTo(hr * 0.48 + bSway * 0.5, hr * 1.42, hr * 0.28 + bSway, hr * 2.15);
    ctx.quadraticCurveTo(bSway, hr * 2.45, -hr * 0.28 + bSway, hr * 2.15);
    ctx.quadraticCurveTo(-hr * 0.48 + bSway * 0.5, hr * 1.42, -hr * 0.36, hr * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Neat parted mustache (八字鬍) framing the stern mouth cleanly
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.0 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hr * 0.38, hr * 0.52);
    ctx.quadraticCurveTo(0, hr * 0.34, hr * 0.38, hr * 0.52);
    ctx.stroke();

    // Subtle gloss streak in beard
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 0.8 * s;
    ctx.beginPath();
    ctx.moveTo(-hr * 0.1, hr * 0.78);
    ctx.quadraticCurveTo(-hr * 0.05 + bSway * 0.6, hr * 1.45, -hr * 0.08 + bSway, hr * 2.0);
    ctx.stroke();

    ctx.restore(); // end head

    // 8) Two-Handed Green Dragon Crescent Blade + Articulated Crimson Gripping Hands!
    ctx.save();
    ctx.translate(bladeX, bladeY);
    ctx.rotate(bladeRot);
    this.drawCrescentBlade(ctx, level, s, nowSec, bladeGlow);

    // Two sculpted armored hands gripping the shaft cleanly (rear hand at -11*s, lead hand at +7*s)
    for (const hx of [-11, 7]) {
      ctx.fillStyle = '#c85b48';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.25 * s;
      ctx.beginPath();
      ctx.ellipse(hx * s, 0, 3.1 * s, 2.7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore(); // end upper-body pitch/bob
    ctx.restore(); // end character rig

    // --- LAYER 6: Crisp Double-Layered Emerald Crescent Cleave Arc (Row 1 Frames 3-5!) ---
    if (cleaveArcAlpha > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const arcX = 4 * s;
      const arcY = -24 * s;
      const r = (34 + cleaveArcProgress * 8) * s;
      const a0 = -1.35 + cleaveArcProgress * 0.25;
      const a1 = 1.25 + cleaveArcProgress * 0.15;

      // Wide glowing emerald bloom outer arc
      ctx.strokeStyle = `rgba(16, 185, 129, ${cleaveArcAlpha * 0.62})`;
      ctx.lineWidth = 12 * s;
      ctx.beginPath();
      ctx.arc(arcX, arcY, r, a0, a1);
      ctx.stroke();

      // Primary bright jade arc
      ctx.strokeStyle = `rgba(52, 211, 153, ${cleaveArcAlpha * 0.95})`;
      ctx.lineWidth = 5.2 * s;
      ctx.beginPath();
      ctx.arc(arcX, arcY, r, a0, a1);
      ctx.stroke();

      // Secondary inner concentric neon-mint arc (signature look from guan_yu_spritesheet.png!)
      ctx.strokeStyle = `rgba(167, 243, 208, ${cleaveArcAlpha * 0.92})`;
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.arc(arcX, arcY, r - 6.5 * s, a0 + 0.15, a1 - 0.1);
      ctx.stroke();
      ctx.restore();
    }

    // --- LAYER 7: Front Half of Dual Orbital Whirlwind Rings (Row 2 Frames 3-8!) ---
    if (ultRingAlpha > 0.02) {
      this.drawUltimateWhirlwindRings(ctx, ultSpinAngle, ultRingAlpha, s, true);
    }

    // Lv.2 / Lv.3 Foreground Swirling Emerald Spirit Wisps
    if (level >= 2) {
      this.drawDragonSpiritWisps(ctx, level, s, nowSec, true);
    }
  }

  /** Draws the iconic dual concentric emerald-jade & golden-amber 360° whirlwind arcs from row 2 of guan_yu_spritesheet.png! */
  private static drawUltimateWhirlwindRings(
    ctx: CanvasRenderingContext2D,
    spinAngle: number,
    alpha: number,
    s: number,
    isFront: boolean
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.translate(0, -14 * s);
    ctx.scale(1, 0.46); // Isometric 2.5D elliptical ground-plane perspective!

    const startFront = 0;
    const endFront = Math.PI;
    const startBack = Math.PI;
    const endBack = Math.PI * 2;

    // Inner bright jade ground ring
    ctx.strokeStyle = `rgba(110, 231, 183, ${alpha * 0.72})`;
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 32 * s, isFront ? startFront : startBack, isFront ? endFront : endBack);
    ctx.stroke();

    // Rotating emerald dragon whirlwind arc
    const a1 = spinAngle % (Math.PI * 2);
    const drawSpinArc = (radius: number, offset: number, span: number, col: string, lw: number) => {
      const sa = (a1 + offset) % (Math.PI * 2);
      const mid = (sa + span * 0.5) % (Math.PI * 2);
      const frontHalf = mid < Math.PI;
      if (frontHalf !== isFront) return;
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, radius, sa, sa + span);
      ctx.stroke();
    };

    drawSpinArc(44 * s, 0, 2.2, `rgba(52, 211, 153, ${alpha * 0.92})`, 8.5 * s);
    drawSpinArc(44 * s, 0.15, 1.8, `rgba(209, 250, 229, ${alpha * 0.9})`, 3.2 * s);
    drawSpinArc(47 * s, Math.PI, 1.9, `rgba(250, 204, 21, ${alpha * 0.85})`, 6.2 * s);
    drawSpinArc(38 * s, Math.PI * 0.55, 1.5, `rgba(52, 211, 153, ${alpha * 0.75})`, 5.2 * s);

    ctx.restore();
  }

  /** Subtle emerald dragon-spirit ribbons rising gracefully around Guan Yu's boots on Lv.2 & Lv.3 */
  private static drawDragonSpiritWisps(
    ctx: CanvasRenderingContext2D,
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
      const phase = nowSec * 2.2 + (i / count) * Math.PI * 2;
      const sinP = Math.sin(phase);
      if (isFront ? sinP < -0.1 : sinP >= -0.1) continue;
      const rx = (18 + i * 3.5) * s;
      const rise = (level === 3 ? 24 : 14) * s;
      const a0 = phase - 0.65;
      const a1 = phase + 0.55;
      ctx.strokeStyle = level === 3 ? '#34d399' : '#10b981';
      ctx.globalAlpha = (level === 3 ? 0.52 : 0.28) * (0.65 + Math.abs(sinP) * 0.35);
      ctx.lineWidth = (level === 3 ? 2.8 : 1.9) * s;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * rx, Math.sin(a0) * 7 * s - 2 * s);
      ctx.quadraticCurveTo(
        Math.cos(phase) * (rx * 1.12),
        Math.sin(phase) * 8 * s - rise * 0.55,
        Math.cos(a1) * (rx * 0.85),
        Math.sin(a1) * 6 * s - rise
      );
      ctx.stroke();
    }
    ctx.restore();
  }
}
