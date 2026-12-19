import type { HeroInstance } from './types';

const INK = '#0c0910';

/**
 * Dedicated 60 FPS Kingdom-Rush-style 2.5D Unit Renderer for Zhuge Liang (諸葛亮 · 臥龍),
 * faithfully built from the user's `zhuge_liang_spritesheet.png` + `zhuge_liang_atlas.json` package!
 *
 * Matches the compact 3-head TD proportions, bold readability, crisp `#0c0910` ink contours,
 * and warm twilight lighting of GuanYuUnitRenderer & EnemyRigRenderer.
 *
 * Implements all 3 choreographies from `zhuge_liang_atlas.json`:
 *   - `idle`: Serene breathing, fluttering dark silk crown tails, pulsing cyan feather fan & Bagua ring
 *   - `attack`: Fan wind-up -> crisp forward arcane sweep with glowing cyan wind arc
 *   - `ultimate`: Expanded golden-cyan Bagua pedestal array, slight levitation & sweeping full circular arc
 */
export class ZhugeLiangUnitRenderer {
  /** Draws the luminous cyan-jade & gold Bagua compass ring resting on the stone dais */
  private static drawBaguaBaseRing(
    ctx: CanvasRenderingContext2D,
    level: 1 | 2 | 3,
    expand: number, // 0 = normal idle ring, 1 = expanded ultimate array
    s: number,
    nowSec: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(0, -1 * s);
    ctx.scale(1, 0.45);
    ctx.rotate(nowSec * (expand > 0.1 ? 1.85 : 0.42));

    const r = (24 + expand * 16 + (level - 1) * 2) * s;
    const alpha = 0.42 + expand * 0.45 + Math.sin(nowSec * 3.5) * 0.08;

    // Outer segmented cyan trigram ring
    ctx.strokeStyle = level === 3 ? `rgba(250, 204, 21, ${alpha})` : `rgba(34, 211, 238, ${alpha})`;
    ctx.lineWidth = (2.4 + expand * 1.4) * s;
    ctx.setLineDash([7 * s, 4.5 * s]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inner golden compass ring
    ctx.strokeStyle = `rgba(253, 224, 71, ${alpha * 0.85})`;
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // 8 trigram radial ticks
    ctx.strokeStyle = `rgba(103, 232, 249, ${alpha * 0.9})`;
    ctx.lineWidth = 1.6 * s;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
      ctx.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
      ctx.stroke();
    }

    ctx.restore();
  }

  /** Draws Zhuge Liang's iconic glowing cyan-white Crane Feather Fan (白羽扇) */
  private static drawFeatherFan(
    ctx: CanvasRenderingContext2D,
    level: 1 | 2 | 3,
    s: number,
    nowSec: number,
    glowBoost = 0
  ): void {
    ctx.save();

    // Carved sandalwood/gold handle
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4 * s, 0);
    ctx.lineTo(8 * s, 0);
    ctx.stroke();
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 1.8 * s;
    ctx.stroke();

    // Soft cyan arcane glow around the fan feathers
    const pulse = 0.75 + Math.sin(nowSec * 5.0) * 0.16 + glowBoost * 0.4;
    const fanGlowCol = level === 3 ? '250, 204, 21' : '34, 211, 238';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(16 * s, 0, 2 * s, 16 * s, 0, (18 + glowBoost * 6) * s);
    gr.addColorStop(0, `rgba(224, 242, 254, ${Math.min(0.95, 0.55 * pulse)})`);
    gr.addColorStop(0.55, `rgba(${fanGlowCol}, ${Math.min(0.75, 0.36 * pulse)})`);
    gr.addColorStop(1, `rgba(${fanGlowCol}, 0)`);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(16 * s, 0, (18 + glowBoost * 6) * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Layered fan body (clean bold Kingdom-Rush silhouette!)
    const fg = ctx.createLinearGradient(7 * s, -9 * s, 26 * s, 9 * s);
    if (level === 3) {
      fg.addColorStop(0, '#fef9c3');
      fg.addColorStop(0.55, '#a5f3fc');
      fg.addColorStop(1, '#ffffff');
    } else if (level === 2) {
      fg.addColorStop(0, '#67e8f9');
      fg.addColorStop(0.6, '#e0f2fe');
      fg.addColorStop(1, '#ffffff');
    } else {
      fg.addColorStop(0, '#cffafe');
      fg.addColorStop(0.65, '#f0f9ff');
      fg.addColorStop(1, '#ffffff');
    }

    ctx.fillStyle = fg;
    ctx.strokeStyle = level === 3 ? '#0e7490' : '#0891b2';
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.moveTo(6.5 * s, 0);
    ctx.quadraticCurveTo(10 * s, -12 * s, 22 * s, -8.5 * s);
    ctx.quadraticCurveTo(28.5 * s, 0, 22 * s, 8.5 * s);
    ctx.quadraticCurveTo(10 * s, 12 * s, 6.5 * s, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle feathered quill lines
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.35)';
    ctx.lineWidth = 0.85 * s;
    for (const ang of [-0.42, -0.2, 0, 0.2, 0.42]) {
      ctx.beginPath();
      ctx.moveTo(7.5 * s, 0);
      ctx.lineTo(7.5 * s + Math.cos(ang) * 14.5 * s, Math.sin(ang) * 14.5 * s);
      ctx.stroke();
    }

    // Small turquoise/gold stud at fan collar
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9 * s;
    ctx.beginPath();
    ctx.arc(7.2 * s, 0, 1.9 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Main 60 FPS Entry Point: Renders Zhuge Liang anchored cleanly at planted feet (0, 0),
   * facing +X natively (caller applies horizontal `facingBlend` flip).
   */
  public static draw(
    ctx: CanvasRenderingContext2D,
    h: HeroInstance,
    s: number,
    nowSec: number
  ): void {
    const level = h.level;
    const t = nowSec * 3.1 + h.pos.x * 0.03;
    const breath = Math.sin(t) + 0.2 * Math.sin(t * 2);
    const wind = Math.sin(nowSec * 4.5 + h.pos.x * 0.04);

    // Compact 3-head Kingdom-Rush proportions matching GuanYuUnitRenderer & zhuge_liang_spritesheet.png
    const robeTopW = 14.5 * s;
    const robeBotW = 24.5 * s;
    const robeH = 33.5 * s;

    let floatY = -breath * 1.1 * s;
    let bodyLean = Math.sin(t * 0.45) * 0.02;
    let fanX = 8.5 * s;
    let fanY = -22.5 * s;
    let fanRot = -0.35 + Math.sin(t * 0.8) * 0.07;
    let fanGlow = 0;
    let ringExpand = 0;
    let arcAlpha = 0;
    let arcStart = -1.2;
    let arcEnd = 0.6;
    let arcRadius = 26 * s;

    if (h.castAnim > 0.02) {
      // === ULTIMATE: 14-Frame Bagua Tempest (借東風・八陣天雷) ===
      const p = 1 - h.castAnim;
      if (p < 0.25) {
        const e = p / 0.25;
        const ease = 1 - Math.pow(1 - e, 2.2);
        ringExpand = ease;
        floatY = -5.5 * s * ease;
        bodyLean = -0.1 * ease;
        fanX = 6 * s;
        fanY = -26 * s - 6 * s * ease;
        fanRot = -1.2 * ease;
        fanGlow = ease;
      } else if (p < 0.85) {
        const e = (p - 0.25) / 0.6;
        ringExpand = 1.0;
        floatY = -5.5 * s - Math.sin(e * Math.PI * 2) * 2.0 * s;
        bodyLean = Math.sin(e * Math.PI * 2) * 0.08;
        fanRot = -1.2 + e * Math.PI * 2.2;
        fanX = 8.5 * s + Math.cos(e * Math.PI * 2) * 4 * s;
        fanY = -25 * s + Math.sin(e * Math.PI * 2) * 5 * s;
        fanGlow = 1.0;
        arcAlpha = e < 0.12 ? e / 0.12 : e > 0.88 ? (1 - e) / 0.12 : 0.92;
        arcStart = -2.2 + e * 3.8;
        arcEnd = arcStart + 2.3;
        arcRadius = 31 * s;
      } else {
        const e = (p - 0.85) / 0.15;
        ringExpand = 1 - e;
        floatY = -5.5 * s * (1 - e);
        fanGlow = (1 - e) * 0.5;
      }
    } else if (h.attackAnim > 0.01) {
      // === ATTACK: 10-Frame Fan Sweep with Glowing Cyan Arcane Arc ===
      const p = 1 - h.attackAnim;
      if (p < 0.36) {
        const e = p / 0.36;
        const ease = 1 - Math.pow(1 - e, 2.4);
        bodyLean = -0.1 * ease;
        fanX = 7.5 * s;
        fanY = -22.5 * s - 6.5 * s * ease;
        fanRot = -0.35 - 0.9 * ease;
        fanGlow = 0.65 * ease;
      } else if (p < 0.72) {
        const e = (p - 0.36) / 0.36;
        const snap = Math.sin(Math.min(1, e * 2.2) * Math.PI * 0.5);
        bodyLean = -0.1 * (1 - snap) + 0.14 * snap * (1 - e * 0.4);
        fanX = 11.5 * s;
        fanY = -29 * s * (1 - snap) + -16.5 * s * snap;
        fanRot = -1.25 * (1 - snap) + 0.78 * snap;
        fanGlow = 0.95 * (1 - e * 0.35);
        arcAlpha = e < 0.15 ? e / 0.15 : Math.pow(1 - e, 1.1);
        arcStart = -1.3 + e * 0.45;
        arcEnd = 0.75 + e * 0.3;
        arcRadius = 26 * s;
      } else {
        const e = (p - 0.72) / 0.28;
        const ease = 1 - Math.pow(1 - e, 2);
        bodyLean = 0.08 * (1 - ease);
        fanX = 11.5 * s * (1 - ease) + 8.5 * s * ease;
        fanY = -16.5 * s * (1 - ease) + -22.5 * s * ease;
        fanRot = 0.78 * (1 - ease) + -0.35 * ease;
      }
    }

    // 1) Rotating Bagua Base Array on Pedestal Dais
    this.drawBaguaBaseRing(ctx, level, ringExpand, s, nowSec);

    // Subtle soft hover shadow under robe hem
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, -1 * s, 11.5 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(0, -2.5 * s + floatY);
    ctx.rotate(bodyLean);

    // 2) Flowing Ivory-to-Deep-Teal Crane Daoist Robe (八卦鶴氅 — exact match to spritesheet!)
    const hemWave = wind * 1.4 * s;
    const rg = ctx.createLinearGradient(0, -robeH, 0, 0);
    rg.addColorStop(0, '#f8fafc');
    rg.addColorStop(0.38, '#e2e8f0');
    rg.addColorStop(0.75, '#4c7c88');
    rg.addColorStop(1, '#1e3a4a');

    ctx.fillStyle = rg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.55 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-robeTopW * 0.5, -robeH);
    ctx.lineTo(robeTopW * 0.5, -robeH);
    ctx.quadraticCurveTo(robeBotW * 0.44, -robeH * 0.45, robeBotW * 0.5 + hemWave, 0);
    ctx.quadraticCurveTo(0, 2.2 * s, -robeBotW * 0.5 + hemWave, 0);
    ctx.quadraticCurveTo(-robeBotW * 0.44, -robeH * 0.45, -robeTopW * 0.5, -robeH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle dark-navy crossed Y-lapel collar framing neck (matching zhuge_liang_spritesheet.png!)
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(-robeTopW * 0.44, -robeH);
    ctx.lineTo(0, -robeH + 10.5 * s);
    ctx.lineTo(robeTopW * 0.44, -robeH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner pale silk V-collar
    ctx.strokeStyle = level === 3 ? '#fde047' : '#e2e8f0';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(-robeTopW * 0.24, -robeH);
    ctx.lineTo(0, -robeH + 7.2 * s);
    ctx.lineTo(robeTopW * 0.24, -robeH);
    ctx.stroke();

    // Delicate glowing cyan/gold Bagua circle emblem on lower front robe
    ctx.strokeStyle = level === 3 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(103, 232, 249, 0.72)';
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.arc(hemWave * 0.35, -10.5 * s, 5.2 * s, 0, Math.PI * 2);
    ctx.stroke();

    // Lv.2 / Lv.3 subtle golden robe shoulder mantle trim
    if (level >= 2) {
      ctx.strokeStyle = level === 3 ? '#fde047' : '#38bdf8';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.moveTo(-robeTopW * 0.56, -robeH + 2 * s);
      ctx.quadraticCurveTo(0, -robeH + 7.5 * s, robeTopW * 0.56, -robeH + 2 * s);
      ctx.stroke();
    }

    // 3) Serene Strategist Head, Tall Black-Gold Guan Crown & Fluttering Dark Silk Ribbons!
    const headY = -robeH - 5.2 * s;
    const hr = 6.9 * s;
    ctx.save();
    ctx.translate(0, headY);

    // Fluttering dark silk crown ribbons streaming back-left
    const rWave = Math.sin(nowSec * 6.2) * 2.4 * s;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hr * 0.78, -hr * 0.35);
    ctx.quadraticCurveTo(-hr * 1.45, -hr * 0.2 + rWave * 0.5, -hr * 1.95, hr * 0.85 + rWave);
    ctx.stroke();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.7 * s;
    ctx.stroke();

    // Warm scholar face
    const fg = ctx.createRadialGradient(hr * 0.15, -hr * 0.15, 0.8, 0, 0, hr * 1.05);
    fg.addColorStop(0, '#f5d2b3');
    fg.addColorStop(0.65, '#cfa07b');
    fg.addColorStop(1, '#926546');
    ctx.fillStyle = fg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0.3 * s, hr * 0.9, hr * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Calm wise eyes & arched brows
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-hr * 0.28, -hr * 0.04, 0.95 * s, 0, Math.PI * 2);
    ctx.arc(hr * 0.32, -hr * 0.04, 0.95 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hr * 0.54, -hr * 0.26);
    ctx.quadraticCurveTo(-hr * 0.28, -hr * 0.36, -hr * 0.08, -hr * 0.24);
    ctx.moveTo(hr * 0.1, -hr * 0.24);
    ctx.quadraticCurveTo(hr * 0.3, -hr * 0.36, hr * 0.56, -hr * 0.26);
    ctx.stroke();

    // Subtle nose line & neat thin goatee positioned cleanly below mouth!
    ctx.strokeStyle = 'rgba(110, 68, 42, 0.65)';
    ctx.lineWidth = 0.9 * s;
    ctx.beginPath();
    ctx.moveTo(hr * 0.04, -hr * 0.02);
    ctx.lineTo(hr * 0.06, hr * 0.26);
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-hr * 0.18, hr * 0.54);
    ctx.lineTo(hr * 0.2, hr * 0.54);
    ctx.lineTo(0.02 * hr, hr * 1.15);
    ctx.closePath();
    ctx.fill();

    // Iconic Tall Dark-Indigo & Gold Silk Strategist Crown (諸葛綸巾) with Cyan Jade Gem
    const cg = ctx.createLinearGradient(-hr, -hr * 1.3, hr, -hr * 0.2);
    cg.addColorStop(0, '#334155');
    cg.addColorStop(0.55, '#1e293b');
    cg.addColorStop(1, '#090d16');
    ctx.fillStyle = cg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.roundRect(-hr * 0.92, -hr * 1.25, hr * 1.84, hr * 0.96, 2.5 * s);
    ctx.fill();
    ctx.stroke();

    // Gold crown band & glowing cyan jade jewel
    ctx.strokeStyle = level === 3 ? '#fef08a' : '#eab308';
    ctx.lineWidth = 1.5 * s;
    ctx.strokeRect(-hr * 0.9, -hr * 0.65, hr * 1.8, hr * 0.34);

    ctx.fillStyle = level === 3 ? '#fde047' : '#22d3ee';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9 * s;
    ctx.beginPath();
    ctx.arc(0.04 * hr, -hr * 0.72, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore(); // end head

    // 4) Hand & Luminous Feather Fan (白羽扇)
    ctx.save();
    ctx.translate(fanX, fanY);
    ctx.rotate(fanRot);
    this.drawFeatherFan(ctx, level, s, nowSec, fanGlow);
    // Holding hand
    ctx.fillStyle = '#e7c0a0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 2.4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // end float/lean

    // 5) Crisp Cyan Arcane Wind Slash Arc (Row 1 Frames 5-9 & Row 2 Frames 6-13!)
    if (arcAlpha > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(34, 211, 238, ${arcAlpha * 0.92})`;
      ctx.lineWidth = (5.2 + ringExpand * 2.5) * s;
      ctx.beginPath();
      ctx.arc(4 * s, -22 * s, arcRadius, arcStart, arcEnd);
      ctx.stroke();

      ctx.strokeStyle = `rgba(224, 242, 254, ${arcAlpha * 0.85})`;
      ctx.lineWidth = 2.0 * s;
      ctx.beginPath();
      ctx.arc(4 * s, -22 * s, arcRadius, arcStart + 0.12, arcEnd - 0.08);
      ctx.stroke();
      ctx.restore();
    }
  }
}
