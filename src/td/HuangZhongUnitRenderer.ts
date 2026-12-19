import { TD_HEROES } from './data';
import type { HeroInstance } from './types';

const INK = '#0c0910';

/**
 * Dedicated 60 FPS Kingdom-Rush-style 2.5D Unit Renderer for Huang Zhong (黃忠 · 神射),
 * faithfully built from the user's `huang_zhong_spritesheet.png` + `huang_zhong_atlas.json` package!
 *
 * Matches the compact 3-head TD proportions, crisp `#0c0910` ink contours, and warm twilight lighting
 * of GuanYuUnitRenderer, ZhugeLiangUnitRenderer & EnemyRigRenderer.
 *
 * Implements all 3 choreographies synced directly to `h.attackTimer`:
 *   - `idle`: Planted archer stance, curved golden bow poised, cape & plume breathing
 *   - `attack`: Full draw -> snap release -> right arm clearly reaches UP & BACK to pull a fresh
 *               arrow from the back quiver -> brings forward to nock onto the live bowstring!
 *   - `ultimate`: Blazing solar-gold radial aura -> high-angle charged shot volley (`百步穿楊・萬箭破軍`)
 */
export class HuangZhongUnitRenderer {
  public static draw(
    ctx: CanvasRenderingContext2D,
    h: HeroInstance,
    s: number,
    nowSec: number
  ): void {
    const level = h.level;
    const t = nowSec * 3.3 + h.pos.x * 0.03;
    const breath = Math.sin(t) + 0.2 * Math.sin(t * 2);
    const wind = Math.sin(nowSec * 5.2 + h.pos.x * 0.04);

    // Compact 3-head Kingdom-Rush proportions matching Guan Yu & Zhuge Liang
    const torsoW = 20.5 * s;
    const torsoH = 20.5 * s;
    const skirtH = 11.5 * s;
    const footLift = 4.2 * s;

    // Sync archery cycle directly to actual attackTimer!
    const speedBoost = h.level === 3 ? 0.84 : h.level === 2 ? 0.92 : 1;
    const fullInterval = TD_HEROES.huangzhong.attackInterval * speedBoost;
    const isActive = h.attackTimer > 0.001 || h.attackAnim > 0.01 || h.castAnim > 0.04;
    const u = isActive ? Math.max(0, Math.min(1, 1 - h.attackTimer / fullInterval)) : -1;

    let bodyBobY = -breath * 0.75 * s;
    let bodyPitch = Math.sin(t * 0.45) * 0.02;
    let bowRot = -0.05 + Math.sin(t * 0.8) * 0.03;
    let drawPull = 0.22; // 0 = string straight, 1 = full draw
    let stringTwang = 0;
    let arrowVisible = true;
    let arrowInQuiverHand = false;
    let handTarget = { x: -4 * s, y: -19 * s };
    let ultAuraAlpha = 0;
    let capeFlare = wind * 2.0 * s;

    if (h.castAnim > 0.02) {
      // === ULTIMATE: Blazing Solar-Gold Sky Volley ===
      const p = 1 - h.castAnim;
      ultAuraAlpha = p < 0.2 ? p / 0.2 : p > 0.8 ? (1 - p) / 0.2 : 1.0;
      bodyPitch = -0.14 * ultAuraAlpha;
      bowRot = -0.45 * ultAuraAlpha;
      drawPull = p < 0.55 ? 0.95 : 0.2;
      arrowVisible = p < 0.72;
      handTarget = { x: -6 * s, y: -23 * s };
      capeFlare = 7.5 * s * ultAuraAlpha;
    } else if (u >= 0) {
      if (u < 0.16) {
        // Snap release recoil & vibrating bowstring
        const e = u / 0.16;
        bodyPitch = -0.08 * (1 - e);
        bowRot = -0.16 * Math.sin(e * Math.PI);
        drawPull = 0;
        stringTwang = Math.sin(e * Math.PI * 5.5) * (1 - e) * 3.2 * s;
        arrowVisible = false;
        handTarget = { x: -6.5 * s, y: -20 * s };
        capeFlare = 4.5 * s * (1 - e);
      } else if (u < 0.38) {
        // Right arm clearly reaches UP & BACK behind shoulder to quiver!
        const e = (u - 0.16) / 0.22;
        const ease = 0.5 - 0.5 * Math.cos(e * Math.PI);
        bodyPitch = 0.06 * ease;
        bowRot = 0.08 * ease;
        drawPull = 0;
        arrowVisible = e > 0.72;
        arrowInQuiverHand = true;
        handTarget = { x: -12.5 * s * ease - 5 * s * (1 - ease), y: -33 * s * ease - 20 * s * (1 - ease) };
      } else if (u < 0.58) {
        // Pull fresh golden arrow forward from quiver to bowstring!
        const e = (u - 0.38) / 0.2;
        const ease = 1 - Math.pow(1 - e, 2.2);
        bodyPitch = 0.06 * (1 - ease);
        bowRot = 0.08 * (1 - ease);
        drawPull = 0;
        arrowVisible = true;
        arrowInQuiverHand = e < 0.78;
        handTarget = { x: -12.5 * s * (1 - ease) + 6 * s * ease, y: -33 * s * (1 - ease) + -18.5 * s * ease };
      } else {
        // Smooth full draw back to cheek
        const e = (u - 0.58) / 0.42;
        const ease = 1 - Math.pow(1 - e, 2.0);
        bodyPitch = -0.09 * ease;
        bowRot = -0.05 * ease;
        drawPull = ease;
        arrowVisible = true;
        arrowInQuiverHand = false;
        handTarget = { x: 6 * s * (1 - ease) + -5.5 * s * ease, y: -18.5 * s * (1 - ease) + -19.5 * s * ease };
      }
    }

    // 1) Blazing Solar-Gold Ultimate Charge Halo (matching row 2 of huang_zhong_spritesheet.png!)
    if (ultAuraAlpha > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const ag = ctx.createRadialGradient(0, -20 * s, 4 * s, 0, -20 * s, 46 * s);
      ag.addColorStop(0, `rgba(254, 240, 138, ${ultAuraAlpha * 0.72})`);
      ag.addColorStop(0.5, `rgba(249, 115, 22, ${ultAuraAlpha * 0.45})`);
      ag.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, -20 * s, 46 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2) Planted Armored Boots
    for (const bx of [-5.2, 5.2]) {
      ctx.fillStyle = '#3b2616';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.ellipse(bx * s, -2.1 * s, 4.3 * s, 2.4 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(0, -footLift + bodyBobY);
    ctx.rotate(bodyPitch);

    // 3) Back Quiver Brimming with Feathered Arrows + Crimson-Emerald Back Cape!
    ctx.save();
    ctx.translate(-9.5 * s, -29 * s);
    ctx.rotate(-0.32);
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.roundRect(-3.4 * s, -6 * s, 6.8 * s, 16 * s, 2 * s);
    ctx.fill();
    ctx.stroke();
    for (const fx of [-1.8, 0, 1.8]) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(fx * s, -6 * s);
      ctx.lineTo(fx * 1.3 * s, -12.5 * s);
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(fx * 1.3 * s - 1.1 * s, -13.5 * s, 2.2 * s, 2.6 * s);
    }
    ctx.restore();

    // Crimson back cape with dark emerald-gold outer trim (exact match to huang_zhong_spritesheet.png!)
    ctx.save();
    const cg = ctx.createLinearGradient(-torsoW * 0.6, -torsoH, -torsoW, 2 * s);
    cg.addColorStop(0, '#b91c1c');
    cg.addColorStop(0.7, '#7f1d1d');
    cg.addColorStop(1, '#450a0a');
    ctx.fillStyle = cg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.34, -torsoH - skirtH * 0.65);
    ctx.quadraticCurveTo(-torsoW * 0.85 - capeFlare * 0.5, -skirtH * 1.0, -torsoW * 0.96 - capeFlare, 1.2 * s);
    ctx.lineTo(-torsoW * 0.28 - capeFlare * 0.25, 2.0 * s);
    ctx.lineTo(-torsoW * 0.14, -skirtH * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.36, -torsoH - skirtH * 0.6);
    ctx.quadraticCurveTo(-torsoW * 0.83 - capeFlare * 0.5, -skirtH * 0.96, -torsoW * 0.94 - capeFlare, 0.8 * s);
    ctx.stroke();
    ctx.restore();

    // 4) Crimson-Gold Battle Skirt
    const skg = ctx.createLinearGradient(-torsoW * 0.48, -skirtH, torsoW * 0.48, 2 * s);
    skg.addColorStop(0, '#b91c1c');
    skg.addColorStop(0.6, '#7f1d1d');
    skg.addColorStop(1, '#450a0a');
    ctx.fillStyle = skg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.42, -skirtH);
    ctx.lineTo(torsoW * 0.42, -skirtH);
    ctx.lineTo(torsoW * 0.54, 1.5 * s);
    ctx.lineTo(-torsoW * 0.54, 1.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = level === 3 ? '#fef08a' : '#eab308';
    ctx.lineWidth = 1.3 * s;
    ctx.strokeRect(-torsoW * 0.46, -skirtH + 1.5 * s, torsoW * 0.92, skirtH - 1.5 * s);

    // 5) Golden Lamellar Chestplate & Jade-Emerald Waist Buckle
    const chTop = -skirtH - torsoH * 0.86;
    const chBot = -skirtH;
    const armg = ctx.createLinearGradient(-torsoW * 0.48, chTop, torsoW * 0.48, chBot);
    armg.addColorStop(0, '#fef08a');
    armg.addColorStop(0.45, '#d4a024');
    armg.addColorStop(1, '#78350f');
    ctx.fillStyle = armg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.48, chTop);
    ctx.quadraticCurveTo(0, chTop - 2.2 * s, torsoW * 0.48, chTop);
    ctx.lineTo(torsoW * 0.42, chBot);
    ctx.lineTo(-torsoW * 0.42, chBot);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dark belt with bright jade-emerald buckle (matches huang_zhong_spritesheet.png!)
    ctx.fillStyle = '#1f2937';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.46, chBot - 3.4 * s, torsoW * 0.92, 4.0 * s, 1.5 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.arc(0, chBot - 1.4 * s, 3.0 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Twin golden shoulder pauldrons
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#eab308';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.35 * s;
      ctx.beginPath();
      ctx.ellipse(side * torsoW * 0.44, chTop + 3.2 * s, 5.8 * s, 4.2 * s, side * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 6) Veteran Archer Head: Golden Helm + Crimson Plume + Clear Face + Lower-Seated Flowing Silver Beard!
    const headY = chTop - 5.0 * s;
    const hr = 6.9 * s;
    ctx.save();
    ctx.translate(0, headY);

    // Sweeping crimson plume
    const pWave = Math.sin(nowSec * 6.8) * 2.0 * s;
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.moveTo(-hr * 0.15, -hr * 0.95);
    ctx.quadraticCurveTo(-hr * 1.15, -hr * 1.45 + pWave * 0.5, -hr * 1.7, -hr * 0.3 + pWave);
    ctx.quadraticCurveTo(-hr * 1.0, -hr * 0.38, -hr * 0.35, -hr * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Seasoned warm face
    const fg = ctx.createRadialGradient(hr * 0.15, -hr * 0.15, 0.8, 0, 0, hr * 1.05);
    fg.addColorStop(0, '#f0c49a');
    fg.addColorStop(0.65, '#c48f68');
    fg.addColorStop(1, '#85583a');
    ctx.fillStyle = fg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0.3 * s, hr * 0.92, hr * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sharp eagle eyes & silver veteran brows
    ctx.fillStyle = '#181214';
    ctx.beginPath();
    ctx.arc(-hr * 0.28, -hr * 0.05, 0.95 * s, 0, Math.PI * 2);
    ctx.arc(hr * 0.34, -hr * 0.05, 0.95 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.45 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hr * 0.58, -hr * 0.28);
    ctx.lineTo(-hr * 0.1, -hr * 0.18);
    ctx.moveTo(hr * 0.12, -hr * 0.18);
    ctx.lineTo(hr * 0.6, -hr * 0.28);
    ctx.stroke();

    // Subtle nose line
    ctx.strokeStyle = 'rgba(105, 62, 34, 0.68)';
    ctx.lineWidth = 0.95 * s;
    ctx.beginPath();
    ctx.moveTo(hr * 0.04, -hr * 0.02);
    ctx.lineTo(hr * 0.08, hr * 0.26);
    ctx.stroke();

    // Golden veteran helmet + Lv.3 crown peak — raised cleanly above silver brows & eyes!
    const hg = ctx.createLinearGradient(-hr, -hr * 1.55, hr, -hr * 0.5);
    hg.addColorStop(0, '#fef08a');
    hg.addColorStop(0.55, '#ca8a04');
    hg.addColorStop(1, '#713f12');
    ctx.fillStyle = hg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.arc(0, -hr * 0.52, hr * 0.96, Math.PI * 0.96, Math.PI * 2.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp dark-gold brow rim band cleanly above silver eyebrows
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-hr * 0.95, -hr * 0.7, hr * 1.9, 1.7 * s);
    ctx.strokeRect(-hr * 0.95, -hr * 0.7, hr * 1.9, 1.7 * s);

    if (level >= 2) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-hr * 0.28, -hr * 0.7);
      ctx.lineTo(0, -hr * (level === 3 ? 1.62 : 1.38));
      ctx.lineTo(hr * 0.28, -hr * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Flowing silver-white beard seated cleanly BELOW mouth so face shows clearly!
    const bSway = Math.sin(nowSec * 4.2) * 1.2 * s;
    const wbg = ctx.createLinearGradient(0, hr * 0.46, 0, hr * 1.95);
    wbg.addColorStop(0, '#f8fafc');
    wbg.addColorStop(0.65, '#cbd5e1');
    wbg.addColorStop(1, '#64748b');
    ctx.fillStyle = wbg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.moveTo(-hr * 0.38, hr * 0.52);
    ctx.quadraticCurveTo(0, hr * 0.42, hr * 0.38, hr * 0.52);
    ctx.quadraticCurveTo(hr * 0.44 + bSway * 0.4, hr * 1.35, bSway, hr * 1.92);
    ctx.quadraticCurveTo(-hr * 0.44 + bSway * 0.4, hr * 1.35, -hr * 0.38, hr * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore(); // end head

    // 7) Curved Golden Dragon-Horn Bow + Live Flexing Bowstring + Glowing Golden Arrow!
    ctx.save();
    ctx.translate(10.5 * s, -19.5 * s);
    ctx.rotate(bowRot);

    const flex = drawPull * 3.8 * s;
    const topX = -2 * s - flex;
    const topY = -16.5 * s + flex * 0.25;
    const botX = -2 * s - flex;
    const botY = 16.5 * s - flex * 0.25;
    const strMidX = -2 * s - drawPull * 11 * s + stringTwang;

    // Live bowstring
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.94)';
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    if (drawPull > 0.04) {
      ctx.lineTo(strMidX, 0);
      ctx.lineTo(botX, botY);
    } else {
      ctx.quadraticCurveTo(strMidX, 0, botX, botY);
    }
    ctx.stroke();

    // Ornate golden recurve bow limbs
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(10.5 * s, -7 * s, 9.5 * s, 0);
    ctx.quadraticCurveTo(10.5 * s, 7 * s, botX, botY);
    ctx.stroke();
    ctx.strokeStyle = level === 3 ? '#fef08a' : '#f59e0b';
    ctx.lineWidth = 2.4 * s;
    ctx.stroke();

    // Nocked glowing golden arrow when not reaching into quiver
    if (arrowVisible && !arrowInQuiverHand) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8 * s;
      ctx.beginPath();
      ctx.moveTo(strMidX, 0);
      ctx.lineTo(strMidX + 24 * s, 0);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.45 * s;
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(strMidX + 27.5 * s, 0);
      ctx.lineTo(strMidX + 21.5 * s, -2.5 * s);
      ctx.lineTo(strMidX + 21.5 * s, 2.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (drawPull > 0.45 || ultAuraAlpha > 0.2) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.beginPath();
        ctx.arc(strMidX + 25.5 * s, 0, (2.2 + drawPull * 2.5) * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Left bow-holding hand
    ctx.fillStyle = '#dfb08a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.arc(9.2 * s, 0, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 8) Right Drawing Arm reaching back to quiver / drawing string!
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.5 * s, -22 * s);
    ctx.lineTo(handTarget.x, handTarget.y);
    ctx.stroke();
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();

    if (arrowVisible && arrowInQuiverHand) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(handTarget.x, handTarget.y);
      ctx.lineTo(handTarget.x + 12 * s, handTarget.y - 12 * s);
      ctx.stroke();
    }

    ctx.fillStyle = '#dfb08a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.arc(handTarget.x, handTarget.y, 2.4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // end upper-body bob/pitch
  }
}
