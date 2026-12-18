import {
  ENEMY_SPAWN_POS,
  MAP_BRAZIERS,
  SHU_GATE_POS,
  STAGE1_HERO_PEDESTALS,
  STAGE1_PATH,
  TD_ENEMIES,
  TD_HEROES,
  TD_MAX_LIVES,
  TD_WORLD_H,
  TD_WORLD_W,
} from './data';
import type { StylishAtlas } from './StylishAtlas';
import type { StylishSpriteKey } from './stylishSprites';
import type { TdEngine } from './TdEngine';
import type { EnemyEntity, HeroInstance, Vec2 } from './types';

const INK = '#0a080c';

interface Transform {
  scale: number;
  ox: number;
  oy: number;
  width: number;
  height: number;
}

interface Ember {
  x: number;
  y: number;
  vy: number;
  vx: number;
  size: number;
  phase: number;
}

export class TdRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: StylishAtlas;
  public pointerWorld: Vec2 | null = null;
  private transform: Transform = { scale: 1, ox: 0, oy: 0, width: 1000, height: 600 };
  private embers: Ember[] = [];

  constructor(canvas: HTMLCanvasElement, atlas: StylishAtlas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.atlas = atlas;
    for (let i = 0; i < 36; i++) {
      this.embers.push({
        x: Math.random() * TD_WORLD_W,
        y: Math.random() * TD_WORLD_H,
        vy: 12 + Math.random() * 20,
        vx: -6 + Math.random() * 14,
        size: 1.2 + Math.random() * 2.1,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const cssW = parent ? parent.clientWidth : window.innerWidth;
    const cssH = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fill viewport cleanly (cover-safe letterbox or crisp 16:9 fit)
    const scale = Math.min(cssW / TD_WORLD_W, cssH / TD_WORLD_H);
    const ox = (cssW - TD_WORLD_W * scale) * 0.5;
    const oy = (cssH - TD_WORLD_H * scale) * 0.5;
    this.transform = { scale, ox, oy, width: cssW, height: cssH };
  }

  public screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.transform.ox) / this.transform.scale,
      y: (sy - this.transform.oy) / this.transform.scale,
    };
  }

  public worldToScreen(p: Vec2): Vec2 {
    return {
      x: this.transform.ox + p.x * this.transform.scale,
      y: this.transform.oy + p.y * this.transform.scale,
    };
  }

  public render(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const { scale, ox, oy, width, height } = this.transform;

    ctx.save();
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, width, height);

    const shakeX = engine.screenShake > 0.2 ? (Math.random() - 0.5) * engine.screenShake : 0;
    const shakeY = engine.screenShake > 0.2 ? (Math.random() - 0.5) * engine.screenShake : 0;
    ctx.translate(shakeX, shakeY);

    // 1. True Top-Down AAA Painted Han Canyon Cobblestone Map (NO flat vector road slapped on top!)
    const mapImg = this.atlas.get('map_twilight');
    const mapW = TD_WORLD_W * scale;
    const mapH = TD_WORLD_H * scale;
    if (mapImg) {
      ctx.drawImage(mapImg, ox, oy, mapW, mapH);
    } else {
      ctx.fillStyle = '#1b1d24';
      ctx.fillRect(ox, oy, mapW, mapH);
    }

    // 2. Subtle Glowing Directional Runes on the Painted Cobblestones (only gentle golden wisps before wave starts!)
    this.drawSubtleRoadGuidance(engine, nowSec);

    // 3. Real Flickering Amber Firelight Halos over the 6 Painted Bronze Braziers!
    this.drawBrazierLighting(nowSec);

    // 4. Entry & Exit Gate Portals / Defense Marker
    this.drawEntranceAndExitMarkers(engine, nowSec);

    // 5. Selected Pedestal Range Ring (under units for crisp clarity!)
    this.drawSelectedRangeRing(engine, nowSec);

    // 6. Empty Pedestal Subtle Golden Seal Rings
    this.drawEmptyPedestals(engine, nowSec);

    // 7. Depth-Sorted Entities (3D Carved Pedestals + Heroes, and Marching Yellow Turban Enemies)
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];
    for (const h of engine.heroes.values()) {
      items.push({ y: h.pos.y, draw: () => this.drawStationedHero(h, engine, nowSec) });
    }
    for (const e of engine.enemies) {
      items.push({ y: e.pos.y + 4, draw: () => this.drawEnemy(e, nowSec) });
    }
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();

    // 8. Additive Bloom Projectiles, VFX & Sparks!
    this.drawProjectiles(engine);
    this.drawEffects(engine);
    this.drawParticles(engine);
    this.drawAmbientEmbers(nowSec);

    // 9. Crisp Floating Combat Callouts
    this.drawFloatingTexts(engine);

    // 10. Screen Flash + Cinematic Anime Hero Ultimate Cut-In Banner!
    if (engine.screenFlash > 0.01) {
      ctx.fillStyle = `rgba(255, 244, 214, ${engine.screenFlash * 0.25})`;
      ctx.fillRect(ox, oy, mapW, mapH);
    }
    if (engine.activeCutIn) {
      this.drawUltimateCutIn(engine.activeCutIn);
    }

    ctx.restore();
  }

  /** Ultra-subtle golden light trail flowing along the real painted flagstones before Wave 1 or between waves */
  private drawSubtleRoadGuidance(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const pts = STAGE1_PATH.map((p) => this.worldToScreen(p));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);

    // Whisper-soft glowing ember guideline — preserves 100% of the painted stone texture!
    ctx.strokeStyle = engine.waveInProgress ? 'rgba(248, 113, 113, 0.16)' : 'rgba(253, 224, 71, 0.34)';
    ctx.lineWidth = Math.max(1.8, 2.6 * s);
    ctx.setLineDash([7 * s, 26 * s]);
    ctx.lineDashOffset = -nowSec * 36 * s;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawBrazierLighting(nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < MAP_BRAZIERS.length; i++) {
      const bp = this.worldToScreen(MAP_BRAZIERS[i]);
      const flick = 0.85 + Math.sin(nowSec * 11 + i * 2.1) * 0.12 + Math.cos(nowSec * 17 + i) * 0.06;
      const rad = 52 * flick * s;
      const g = ctx.createRadialGradient(bp.x, bp.y - 4 * s, 2, bp.x, bp.y - 4 * s, rad);
      g.addColorStop(0, 'rgba(255, 220, 130, 0.36)');
      g.addColorStop(0.45, 'rgba(249, 115, 22, 0.18)');
      g.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y - 4 * s, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawEntranceAndExitMarkers(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    // Left Enemy Invasion Portal Glow + Call-Wave Indicator
    const ep = this.worldToScreen(ENEMY_SPAWN_POS);
    ctx.save();
    const eg = ctx.createRadialGradient(ep.x, ep.y, 4, ep.x, ep.y, 46 * s);
    eg.addColorStop(0, 'rgba(239, 68, 68, 0.38)');
    eg.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(ep.x, ep.y, 46 * s, 0, Math.PI * 2);
    ctx.fill();

    if (
      engine.status !== 'victory' &&
      engine.status !== 'defeat' &&
      engine.waveIndex < 7 &&
      (!engine.waveInProgress || engine.nextWaveCountdown > 0)
    ) {
      const pulse = 1 + Math.sin(nowSec * 5.5) * 0.07;
      ctx.save();
      ctx.translate(ep.x + 42 * s, ep.y - 36 * s);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(153, 27, 27, 0.92)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.roundRect(-42 * s, -12 * s, 84 * s, 24 * s, 6 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚔ 第 ${engine.waveIndex + 2} 波`, 0, 0.5);
      ctx.restore();
    }
    ctx.restore();

    // Right Shu Fortress Defense Gate Glow & Sleek Life Crest
    const gp = this.worldToScreen(SHU_GATE_POS);
    ctx.save();
    const low = engine.lives <= 3;
    const gg = ctx.createRadialGradient(gp.x, gp.y, 4, gp.x, gp.y, 58 * s);
    if (engine.gateFlashTimer > 0) {
      gg.addColorStop(0, `rgba(239, 68, 68, ${0.4 + engine.gateFlashTimer * 0.45})`);
      gg.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else {
      gg.addColorStop(0, low ? 'rgba(239, 68, 68, 0.35)' : 'rgba(52, 211, 153, 0.32)');
      gg.addColorStop(1, 'rgba(52, 211, 153, 0)');
    }
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(gp.x, gp.y, 58 * s, 0, Math.PI * 2);
    ctx.fill();

    // Crisp compact Shu Gate Shield Badge right on the right road exit
    const bx = gp.x - 38 * s;
    const by = gp.y - 40 * s;
    ctx.fillStyle = low ? 'rgba(127, 29, 29, 0.92)' : 'rgba(11, 24, 20, 0.9)';
    ctx.strokeStyle = low ? '#f87171' : '#34d399';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.roundRect(bx - 46 * s, by - 11 * s, 92 * s, 22 * s, 6 * s);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = low ? '#fecaca' : '#d1fae5';
    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🏯 防線 ${engine.lives}/${TD_MAX_LIVES}`, bx, by + 0.5);
    ctx.restore();
  }

  private drawSelectedRangeRing(engine: TdEngine, nowSec: number): void {
    const pedId = engine.selectedPedestalId;
    if (!pedId) return;
    const ped = STAGE1_HERO_PEDESTALS.find((p) => p.id === pedId);
    if (!ped) return;
    const ctx = this.ctx;
    const hero = engine.heroes.get(pedId);
    const sp = this.worldToScreen(ped.pos);
    const s = this.transform.scale;
    const range = hero ? engine.getHeroEffectiveRange(hero) : 185;
    const accent = hero ? TD_HEROES[hero.kind].glowColor : '#fde047';

    ctx.save();
    const rg = ctx.createRadialGradient(sp.x, sp.y, range * 0.45 * s, sp.x, sp.y, range * s);
    rg.addColorStop(0, `${accent}08`);
    rg.addColorStop(1, `${accent}26`);
    ctx.fillStyle = rg;
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.6, 2.2 * s);
    ctx.setLineDash([8 * s, 6 * s]);
    ctx.lineDashOffset = -nowSec * 22 * s;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, range * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  /** Empty stone circles on the map show a refined glowing gold Bagua seal — NO cheap sticker boxes! */
  private drawEmptyPedestals(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    for (const ped of STAGE1_HERO_PEDESTALS) {
      if (engine.heroes.has(ped.id)) continue;
      const sp = this.worldToScreen(ped.pos);
      const isSelected = engine.selectedPedestalId === ped.id;
      const isHovered = this.pointerWorld && Math.hypot(this.pointerWorld.x - ped.pos.x, this.pointerWorld.y - ped.pos.y) <= 36;
      const pulse = 0.55 + Math.sin(nowSec * 3.2 + ped.pos.x * 0.02) * 0.25;

      ctx.save();
      // Subtle translucent golden arcane seal integrated right onto the painted stone terrace!
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(sp.x, sp.y, 4 * s, sp.x, sp.y, 34 * s);
      g.addColorStop(0, isSelected || isHovered ? 'rgba(253, 224, 71, 0.36)' : `rgba(234, 179, 8, ${pulse * 0.26})`);
      g.addColorStop(1, 'rgba(234, 179, 8, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 34 * s, 22 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotating fine antique gold double-ring
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.scale(1, 0.66);
      ctx.rotate(nowSec * 0.38);
      ctx.strokeStyle = isSelected ? '#ffffff' : `rgba(253, 224, 71, ${isHovered ? 0.95 : pulse + 0.15})`;
      ctx.lineWidth = Math.max(1.4, (isSelected || isHovered ? 2.4 : 1.7) * s);
      ctx.beginPath();
      ctx.arc(0, 0, 27 * s, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([6 * s, 6 * s]);
      ctx.beginPath();
      ctx.arc(0, 0, 20 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';

      // Clean gold Seal Glyph + whisper-crisp pedestal name
      ctx.font = `900 ${Math.max(10.5, Math.round(12 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.strokeText('將', sp.x, sp.y);
      ctx.fillStyle = isSelected || isHovered ? '#ffffff' : '#fef08a';
      ctx.fillText('將', sp.x, sp.y);

      if (isHovered || isSelected || engine.waveIndex < 0) {
        ctx.font = `800 ${Math.max(8.5, Math.round(9.5 * s))}px system-ui, sans-serif`;
        ctx.strokeText(ped.name, sp.x, sp.y + 24 * s);
        ctx.fillStyle = '#f6d68a';
        ctx.fillText(ped.name, sp.x, sp.y + 24 * s);
      }
      ctx.restore();
    }
  }

  /** Renders the hand-painted 3D carved Stone/Jade/Imperial Dragon Pedestal + living 2.5D Hero planted firmly on top! */
  private drawStationedHero(h: HeroInstance, engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const sp = this.worldToScreen(h.pos);
    const def = TD_HEROES[h.kind];
    const isSelected = engine.selectedPedestalId === h.pedestalId;
    const facingDir = h.facingLeft ? -1 : 1;

    // Exact stone top dais elevation per pedestal tier so boots sit flush on the carved terrace!
    const footY = sp.y - (h.level === 3 ? 5 : h.level === 2 ? 3.5 : 2) * s;

    ctx.save();

    // 1) Soft ground ambient occlusion shadow beneath carved monument
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 9 * s, 37 * s, 21 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2) Hand-painted 3-tier carved 3D Stone / Jade / Imperial Dragon Pedestal!
    const pedKey: StylishSpriteKey = h.level === 3 ? 'pedestal_lv3' : h.level === 2 ? 'pedestal_lv2' : 'pedestal_lv1';
    const pedImg = this.atlas.get(pedKey);
    if (pedImg) {
      const pdh = (h.level === 3 ? 66 : h.level === 2 ? 62 : 56) * s;
      const pdw = pdh * (pedImg.naturalWidth / pedImg.naturalHeight);
      ctx.drawImage(pedImg, sp.x - pdw * 0.5, sp.y - pdh * 0.56, pdw, pdh);
    }

    // 3) Subtle Additive Bloom Hero Elemental Aura on the dais surface (evolves richer on Lv.2 & Lv.3)
    const auraColor =
      h.kind === 'zhuge' && h.level === 2
        ? '#38bdf8'
        : h.kind === 'zhuge' && h.level === 3
          ? '#f5d0fe'
          : def.glowColor;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.6 + Math.sin(nowSec * 4.5 + h.pos.x) * 0.22;
    const auraBoost = (h.castAnim > 0 ? 1.55 : h.attackAnim > 0.2 ? 1.22 : 1) * (1 + (h.level - 1) * 0.12);
    const ag = ctx.createRadialGradient(sp.x, footY, 2, sp.x, footY, 28 * auraBoost * s);
    ag.addColorStop(0, `${auraColor}${h.castAnim > 0 ? '88' : h.level === 3 ? '72' : '55'}`);
    ag.addColorStop(1, `${auraColor}00`);
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.ellipse(sp.x, footY, 28 * auraBoost * s, 15 * auraBoost * s, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isSelected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2 * s;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 2 * s, 36 * s, 21 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (h.specialCd <= 0 && engine.status === 'playing') {
      ctx.strokeStyle = auraColor;
      ctx.globalAlpha = pulse * 0.72;
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.ellipse(sp.x, footY + 1 * s, 25 * s, 13.5 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 4) Dual-Layer Ground Integration Shadows directly ON the stone pedestal under the Hero's boots!
    let shadowDx = 6;
    let shadowDy = 3;
    let nearestDist = Infinity;
    for (const bp of MAP_BRAZIERS) {
      const dx = h.pos.x - bp.x;
      const dy = h.pos.y - bp.y;
      const d = Math.hypot(dx, dy);
      if (d < nearestDist && d > 1) {
        nearestDist = d;
        shadowDx = (dx / d) * 8.5;
        shadowDy = (dy / d) * 4.2;
      }
    }
    ctx.save();
    ctx.fillStyle = 'rgba(4, 3, 9, 0.38)';
    ctx.beginPath();
    ctx.ellipse(
      sp.x + shadowDx * s,
      footY + shadowDy * 0.6 * s,
      20 * s,
      9.5 * s,
      Math.atan2(shadowDy, shadowDx) * 0.25,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.fillStyle = 'rgba(3, 2, 7, 0.76)';
    ctx.beginPath();
    ctx.ellipse(sp.x, footY + 1 * s, 16.5 * s, 7.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5) Ultimate Surge Pillar behind Hero when unleashing Special Skill
    if (h.castAnim > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = h.castAnim * 0.72;
      const beamW = (34 + (1 - h.castAnim) * 18) * s;
      const beamH = 128 * s;
      const bg = ctx.createLinearGradient(sp.x, footY, sp.x, footY - beamH);
      bg.addColorStop(0, auraColor);
      bg.addColorStop(0.55, `${def.color}66`);
      bg.addColorStop(1, `${def.color}00`);
      ctx.fillStyle = bg;
      ctx.fillRect(sp.x - beamW * 0.5, footY - beamH, beamW, beamH);
      ctx.restore();
    }

    // 6) Behind-Hero Tier Auras (Zhuge Liang evolving Bagua Halo + Lv.3 Hero Spirit Mantles!)
    this.drawHeroBackAura(h, sp.x, footY, s, nowSec);

    // 7) Silky Fluid 5-Stage Foot-Anchored Rigging (Shear + Cubic Easing + Cross-Fade + Ghost Motion Smear!)
    // Fixed uniform Lv.2 physical stature for ALL levels (NO growing bigger on upgrade!)
    const heroWorldScale = (78.5 / 218) * s;

    let scaleX = 1;
    let scaleY = 1;
    let leanX = 0;
    let skewX = 0; // Horizontal shear anchored at boots -> fluid upper-body lean!
    let rot = 0;
    let atkAlpha = 0; // 0 = pure idle, 1 = pure attack pose (smooth cross-fade!)
    let smearAlpha = 0;

    if (h.attackAnim > 0.84) {
      // Stage 1: Smooth cubic wind-up anticipation coil (boots planted!)
      const raw = (1 - h.attackAnim) / 0.16;
      const ease = 1 - Math.pow(1 - raw, 3);
      scaleX = 1 + ease * 0.035;
      scaleY = 1 - ease * 0.045;
      leanX = -ease * 3.4 * s * facingDir;
      skewX = -ease * 0.14 * facingDir;
      rot = -ease * 0.03 * facingDir;
    } else if (h.attackAnim > 0.2) {
      // Stage 2: Explosive kinetic forward swing + smooth cross-fade + motion-smear afterimage!
      const p = (0.84 - h.attackAnim) / 0.64; // 0 -> 1
      const surge = Math.sin(Math.min(1, p * 2.8) * Math.PI * 0.5);
      const decay = Math.pow(1 - p, 1.3);
      scaleX = 1 + 0.075 * decay;
      scaleY = 1 - 0.042 * decay;
      leanX = surge * 6.8 * decay * s * facingDir;
      skewX = 0.19 * decay * facingDir;
      rot = 0.032 * decay * facingDir;

      // Silky 0.05s entry/exit cross-fade between Idle and Attack poses (ZERO harsh pop!)
      if (p < 0.12) atkAlpha = p / 0.12;
      else if (p > 0.86) atkAlpha = (1 - p) / 0.14;
      else atkAlpha = 1;

      if (p < 0.42) smearAlpha = (1 - p / 0.42) * 0.34;
    } else if (h.attackAnim > 0) {
      // Stage 3: Damped elastic spring recovery back into breathing stance
      const p = h.attackAnim / 0.2;
      const spring = Math.sin(p * Math.PI) * p;
      scaleX = 1 - spring * 0.024;
      scaleY = 1 + spring * 0.026;
      skewX = -spring * 0.045 * facingDir;
    } else {
      // Organic Dual-Harmonic Idle Breathing + gentle upper-body combat sway (boots 100% locked!)
      const t = nowSec * 3.1 + h.pos.x * 0.03 + h.pos.y * 0.02;
      const breath = Math.sin(t) + 0.3 * Math.sin(t * 2 + 0.5);
      scaleX = 1 - breath * 0.014;
      scaleY = 1 + breath * 0.02;
      skewX = Math.sin(nowSec * 1.65 + h.pos.x * 0.05) * 0.028;
      rot = Math.sin(nowSec * 1.65 + h.pos.x * 0.05) * 0.012;
    }

    const idleImg = this.atlas.get(def.spriteKey);
    const atkImg = this.atlas.get(def.attackSpriteKey) ?? idleImg;

    // Smooth 3D horizontal turn scale (facingBlend glides across -1..+1!)
    const rawFlip = def.naturalFacingLeft ? -h.facingBlend : h.facingBlend;
    const smoothFlip = Math.abs(rawFlip) < 0.1 ? (rawFlip < 0 ? -0.1 : 0.1) : rawFlip;

    const drawPose = (img: HTMLImageElement, pivot: { ax: number; ay: number }, alpha: number, xShift = 0) => {
      if (alpha <= 0.01) return;
      const dw = img.naturalWidth * heroWorldScale;
      const dh = img.naturalHeight * heroWorldScale;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sp.x + leanX + xShift, footY);
      ctx.transform(1, 0, -skewX, 1, 0, 0);
      ctx.rotate(rot);
      ctx.scale(smoothFlip * scaleX, scaleY);
      ctx.drawImage(img, -dw * pivot.ax, -dh * pivot.ay, dw, dh);
      ctx.restore();
    };

    // Motion-smear trailing afterimage during explosive attack swing!
    if (smearAlpha > 0.02 && atkImg) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawPose(atkImg, def.atkPivot, smearAlpha, -5.5 * s * facingDir);
      ctx.restore();
    }

    if (idleImg && atkAlpha < 0.99) {
      drawPose(idleImg, def.idlePivot, 1 - atkAlpha);
    }
    if (atkImg && atkAlpha > 0.01) {
      drawPose(atkImg, def.atkPivot, atkAlpha);
    }

    // 8) Hero-Specific Lv.2 & Lv.3 Weapon & Fan Visual Evolution (moves seamlessly WITH hero's pose & shear!)
    if (h.level >= 2) {
      ctx.save();
      ctx.translate(sp.x + leanX, footY);
      ctx.transform(1, 0, -skewX, 1, 0, 0);
      ctx.rotate(rot);
      ctx.scale(smoothFlip * scaleX, scaleY);
      this.drawHeroWeaponEvolution(h, atkAlpha > 0.45, s, nowSec);
      ctx.restore();
    }

    // 9) Subtle Pedestal Up-Lighting Bounce Glow softly illuminating the Hero's boots & lower greaves!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const upAlpha = h.castAnim > 0 ? 0.42 : atkAlpha > 0.3 ? 0.30 : h.level === 3 ? 0.24 : 0.18;
    const ug = ctx.createRadialGradient(sp.x, footY, 1, sp.x, footY - 10 * s, 24 * s);
    ug.addColorStop(0, `rgba(255, 224, 150, ${upAlpha})`);
    ug.addColorStop(0.55, `${auraColor}${Math.round(upAlpha * 140).toString(16).padStart(2, '0')}`);
    ug.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ug;
    ctx.beginPath();
    ctx.ellipse(sp.x, footY - 4 * s, 22 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 10) Single ultra-clean gilded base nameplate
    const stars = '★'.repeat(h.level);
    const tag = `${def.name} ${stars}`;
    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = Math.max(54 * s, ctx.measureText(tag).width + 14 * s);
    const ty = sp.y + 24 * s;
    ctx.fillStyle = 'rgba(10, 9, 14, 0.84)';
    ctx.strokeStyle = `${auraColor}aa`;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.roundRect(sp.x - tw * 0.5, ty - 8.5 * s, tw, 17 * s, 8 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = h.level === 3 ? '#fef08a' : '#fef3c7';
    ctx.fillText(tag, sp.x, ty + 0.5);
    ctx.restore();
  }

  /** Renders behind-character visual upgrades: Zhuge Liang's evolving Bagua array + Lv.3 Divine Hero Mantles */
  private drawHeroBackAura(h: HeroInstance, cx: number, footY: number, s: number, nowSec: number): void {
    const ctx = this.ctx;

    if (h.kind === 'zhuge') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const haloX = cx;
      const haloY = footY - 42 * s;
      const boost = h.attackAnim > 0.15 || h.castAnim > 0 ? 1.18 : 1;
      const haloR = (h.level === 3 ? 31 : h.level === 2 ? 28 : 24) * boost * s;
      const haloAlpha = 0.44 + Math.sin(nowSec * 3.4) * 0.1 + (h.attackAnim > 0.15 ? 0.24 : 0);

      // Evolving color palette across Lv.1 (gold-violet) -> Lv.2 (celestial cyan-gold) -> Lv.3 (imperial gold-violet + 7 stars!)
      const primary =
        h.level === 3
          ? `rgba(253, 224, 71, ${haloAlpha * 1.15})`
          : h.level === 2
            ? `rgba(56, 189, 248, ${haloAlpha * 1.1})`
            : `rgba(253, 224, 71, ${haloAlpha})`;
      const secondary =
        h.level === 3
          ? `rgba(232, 121, 249, ${haloAlpha})`
          : h.level === 2
            ? `rgba(253, 224, 71, ${haloAlpha * 0.95})`
            : `rgba(216, 180, 254, ${haloAlpha * 0.9})`;

      const hg = ctx.createRadialGradient(haloX, haloY, 2, haloX, haloY, haloR * 1.3);
      hg.addColorStop(0, h.level === 2 ? `rgba(56, 189, 248, ${haloAlpha * 0.38})` : `rgba(253, 224, 71, ${haloAlpha * 0.36})`);
      hg.addColorStop(0.6, h.level === 2 ? `rgba(14, 165, 233, ${haloAlpha * 0.22})` : `rgba(192, 132, 252, ${haloAlpha * 0.28})`);
      hg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(haloX, haloY, haloR * 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(haloX, haloY);
      ctx.save();
      ctx.rotate(nowSec * (h.attackAnim > 0.15 ? 2.4 : 0.65));
      ctx.strokeStyle = primary;
      ctx.lineWidth = (h.level === 3 ? 1.8 : 1.4) * s;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * haloR, Math.sin(a) * haloR);
        else ctx.lineTo(Math.cos(a) * haloR, Math.sin(a) * haloR);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.arc(0, 0, haloR * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * haloR * 0.72, Math.sin(a) * haloR * 0.72);
        ctx.lineTo(Math.cos(a) * haloR * 0.96, Math.sin(a) * haloR * 0.96);
        ctx.stroke();
      }
      ctx.restore();

      // Lv.2+ counter-rotating inner rune ring; Lv.3 adds 7 orbiting Golden Big Dipper Stars (七星燈)!
      if (h.level >= 2) {
        ctx.save();
        ctx.rotate(-nowSec * 1.1);
        ctx.strokeStyle = secondary;
        ctx.lineWidth = 1.2 * s;
        ctx.setLineDash([4 * s, 4 * s]);
        ctx.beginPath();
        ctx.arc(0, 0, haloR * 1.14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (h.level === 3) {
        for (let i = 0; i < 7; i++) {
          const a = nowSec * 1.35 + (i / 7) * Math.PI * 2;
          const sx = Math.cos(a) * haloR * 1.22;
          const sy = Math.sin(a) * haloR * 0.85;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(sx, sy, 2.3 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      return;
    }

    // Lv.3 Imperial Hero Divine Back-Mantle Auras (distinct silhouette upgrade without enlarging body!)
    if (h.level === 3) {
      const def = TD_HEROES[h.kind];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const cy = footY - 38 * s;
      const r = 29 * s;
      const pulse = 0.75 + Math.sin(nowSec * 4.5 + h.pos.x) * 0.2;

      const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r * 1.25);
      bg.addColorStop(0, `${def.glowColor}44`);
      bg.addColorStop(0.65, `${def.color}22`);
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(cx, cy);
      ctx.rotate(nowSec * 1.4);
      ctx.strokeStyle = def.glowColor;
      ctx.globalAlpha = 0.55 * pulse;
      ctx.lineWidth = 2.0 * s;
      ctx.lineCap = 'round';
      // Twin orbiting divine crescent arcs behind hero shoulders
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, -0.55, 0.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, Math.PI - 0.55, Math.PI + 0.75);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Renders hero-specific weapon enchantments & visual upgrades at Lv.2 and Lv.3 in local hero coordinates */
  private drawHeroWeaponEvolution(h: HeroInstance, isAttacking: boolean, s: number, nowSec: number): void {
    const ctx = this.ctx;
    const isLv3 = h.level === 3;
    const pulse = 0.78 + Math.sin(nowSec * 7.5 + h.pos.x) * 0.22;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (h.kind === 'guanyu') {
      // Sleek blade-aligned emerald dragon qi (Lv.2) -> emerald-gold dragon flame sheath (Lv.3) preserving blade detail!
      const bx = (isAttacking ? 34 : 26) * s;
      const by = (isAttacking ? -22 : -66) * s;
      const len = (isLv3 ? 21 : 15) * pulse * s;
      const wid = (isLv3 ? 8.5 : 6) * s;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(isAttacking ? 0.35 : -0.68);
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, len);
      g.addColorStop(0, isLv3 ? 'rgba(254, 240, 138, 0.56)' : 'rgba(167, 243, 208, 0.48)');
      g.addColorStop(0.5, isLv3 ? 'rgba(52, 211, 153, 0.42)' : 'rgba(34, 197, 94, 0.32)');
      g.addColorStop(1, 'rgba(34, 197, 94, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2);
      ctx.fill();

      // Razor-crisp swirling emerald-gold dragon qi arcs hugging the crescent blade!
      ctx.strokeStyle = isLv3 ? '#bef264' : '#4ade80';
      ctx.lineWidth = (isLv3 ? 2.4 : 1.7) * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, (isLv3 ? 13 : 9.5) * s, nowSec * 4.5, nowSec * 4.5 + Math.PI * 1.1);
      ctx.stroke();
      if (isLv3) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.arc(0, 0, 17.5 * s, -nowSec * 3.8, -nowSec * 3.8 + Math.PI * 0.95);
        ctx.stroke();
      }
      ctx.restore();
    } else if (h.kind === 'zhangfei') {
      // Crimson war-flame & jagged red lightning crackling on serpent spear tip!
      const bx = (isAttacking ? 36 : 33) * s;
      const by = (isAttacking ? -14 : -18) * s;
      const rad = (isLv3 ? 18 : 13) * pulse * s;
      const g = ctx.createRadialGradient(bx, by, 1, bx, by, rad);
      g.addColorStop(0, isLv3 ? 'rgba(254, 215, 170, 0.52)' : 'rgba(252, 165, 165, 0.44)');
      g.addColorStop(0.5, 'rgba(239, 68, 68, 0.38)');
      g.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isLv3 ? '#fde047' : '#f87171';
      ctx.lineWidth = 1.7 * s;
      for (let i = 0; i < (isLv3 ? 3 : 2); i++) {
        const a = nowSec * 8 + i * 2.1;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a) * 10 * s, by + Math.sin(a) * 10 * s);
        ctx.lineTo(bx + Math.cos(a + 0.5) * (isLv3 ? 18 : 13) * s, by + Math.sin(a + 0.5) * (isLv3 ? 18 : 13) * s);
        ctx.stroke();
      }
    } else if (h.kind === 'huangzhong') {
      // Molten golden flame bow (Lv.2) -> Solar Phoenix Flame Bow (Lv.3)!
      const bx = (isAttacking ? 24 : 21) * s;
      const by = (isAttacking ? -46 : -34) * s;
      const rad = (isLv3 ? 18 : 13) * pulse * s;
      const g = ctx.createRadialGradient(bx, by, 1, bx, by, rad);
      g.addColorStop(0, 'rgba(255, 251, 235, 0.48)');
      g.addColorStop(0.45, isLv3 ? 'rgba(249, 115, 22, 0.44)' : 'rgba(250, 204, 21, 0.34)');
      g.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isLv3 ? '#fb923c' : '#fde047';
      ctx.lineWidth = (isLv3 ? 2.4 : 1.6) * s;
      ctx.beginPath();
      ctx.arc(bx - 4 * s, by, (isLv3 ? 16 : 12) * s, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    } else if (h.kind === 'zhuge') {
      // Feather fan CHANGES COLOR cleanly while keeping painted feather detail visible!
      // Lv.2: Celestial Sapphire-Cyan Spirit Fan (玄青星羽扇)
      // Lv.3: Imperial Violet-Gold Starlight Fan (紫金星辰羽扇)
      const fx = (isAttacking ? 34 : 11) * s;
      const fy = (isAttacking ? -48 : -44) * s;
      const rx = (isLv3 ? 12.5 : 10.5) * s;
      const ry = (isLv3 ? 16.5 : 14) * s;

      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(isAttacking ? 0.5 : 0.48);

      // Step 1: Translucent colored glaze tint directly over the feathers (preserves feather lines!)
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = isLv3 ? 'rgba(192, 38, 211, 0.38)' : 'rgba(14, 165, 233, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Step 2: Soft additive spirit rim shimmer + orbiting rune arc
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, ry * 1.25);
      if (isLv3) {
        g.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
        g.addColorStop(0.55, 'rgba(217, 70, 239, 0.34)');
        g.addColorStop(1, 'rgba(168, 85, 247, 0)');
      } else {
        g.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
        g.addColorStop(0.55, 'rgba(56, 189, 248, 0.32)');
        g.addColorStop(1, 'rgba(14, 165, 233, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.35, ry * 1.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isLv3 ? '#fef08a' : '#7dd3fc';
      ctx.lineWidth = (isLv3 ? 1.8 : 1.4) * s;
      ctx.beginPath();
      ctx.arc(0, 0, (isLv3 ? 13.5 : 10.5) * s, nowSec * 3.5, nowSec * 3.5 + Math.PI * 1.05);
      ctx.stroke();
      ctx.restore();
    } else if (h.kind === 'zhaoyun') {
      // Silver-azure dragon wind spiral coiled around dragon spearhead!
      const sx = (isAttacking ? 38 : 34) * s;
      const sy = (isAttacking ? -20 : -24) * s;
      const rad = (isLv3 ? 17 : 12) * pulse * s;
      const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, rad);
      g.addColorStop(0, 'rgba(240, 249, 255, 0.52)');
      g.addColorStop(0.5, 'rgba(56, 189, 248, 0.38)');
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isLv3 ? '#e0f2fe' : '#7dd3fc';
      ctx.lineWidth = (isLv3 ? 2.4 : 1.7) * s;
      ctx.beginPath();
      ctx.arc(sx, sy, (isLv3 ? 13 : 9) * s, nowSec * 6.5, nowSec * 6.5 + Math.PI * 1.3);
      ctx.stroke();
    } else if (h.kind === 'machao') {
      // Crackling golden thunder lance arcs!
      const lx = (isAttacking ? 36 : 16) * s;
      const ly = (isAttacking ? -20 : -68) * s;
      const rad = (isLv3 ? 18 : 12) * pulse * s;
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, rad);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
      g.addColorStop(0.48, 'rgba(250, 204, 21, 0.42)');
      g.addColorStop(1, 'rgba(234, 179, 8, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = (isLv3 ? 2.1 : 1.5) * s;
      for (let i = 0; i < (isLv3 ? 3 : 2); i++) {
        const a = nowSec * 10 + i * 2.1;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + Math.cos(a) * 9 * s, ly + Math.sin(a) * 9 * s);
        ctx.lineTo(lx + Math.cos(a - 0.55) * (isLv3 ? 17 : 12) * s, ly + Math.sin(a - 0.55) * (isLv3 ? 17 : 12) * s);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /** Renders dynamic 2-frame marching / galloping 2.5D Yellow Turban enemies with stride rigging & hit recoil! */
  private drawEnemy(e: EnemyEntity, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const sp = this.worldToScreen(e.pos);
    const def = TD_ENEMIES[e.kind];
    const sc = def.scale ?? 1;

    // Alternate walk-cycle frame synced cleanly to actual travel stride (frozen when stunned!)
    const useFrame2 = e.stunTimer <= 0 && Math.sin(e.stridePhase) < 0;
    const img = this.atlas.get(useFrame2 ? def.walkSpriteKey2 : def.spriteKey) ?? this.atlas.get(def.spriteKey);

    ctx.save();

    if (def.isBoss) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(sp.x, sp.y + 4 * s, 4, sp.x, sp.y + 4 * s, 44 * s);
      glow.addColorStop(0, 'rgba(245, 158, 11, 0.48)');
      glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4 * s, 44 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Dynamic stride wave for smooth 60fps gait interpolation between the 2 keyframes!
    const wave = e.stunTimer > 0 ? 0 : Math.sin(e.stridePhase);
    const lift = e.stunTimer > 0 ? 0 : Math.abs(wave);
    const faceDir = e.facingLeft ? -1 : 1;

    // Grounded contact shadow (expands/contracts subtly with cavalry gallop & footstep lift!)
    const shadowW = (def.isCavalry ? 21 : 15) * sc * (1 - lift * 0.1) * s;
    const shadowH = (def.isCavalry ? 8 : 6.5) * sc * s;
    ctx.fillStyle = 'rgba(4, 3, 8, 0.56)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slowed icy-violet ring under feet
    if (e.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4 * s, (shadowW + 3 * s), (shadowH + 2 * s), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Uniform scale across both walk frames so weapon height changes NEVER cause body-size popping!
    const enemyWorldScale = ((def.isBoss ? 78 : 55) / 172) * sc * s;
    const approxHeadH = (def.isBoss ? 78 : 56) * sc * s;

    if (img) {
      const dw = img.naturalWidth * enemyWorldScale;
      const dh = img.naturalHeight * enemyWorldScale;
      const rawFlip = def.naturalFacingLeft ? -e.facingBlend : e.facingBlend;
      const smoothFlip = Math.abs(rawFlip) < 0.12 ? (rawFlip < 0 ? -0.12 : 0.12) : rawFlip;

      let bounceY = 0;
      let skewX = 0;
      let rot = 0;
      let sx = 1;
      let sy = 1;
      let recoilX = 0;

      if (e.stunTimer > 0) {
        rot = Math.sin(nowSec * 14 + e.id) * 0.04;
      } else if (def.isCavalry) {
        // Energetic warhorse gallop pitch + leap!
        bounceY = lift * 4.8 * s;
        rot = Math.cos(e.stridePhase) * 0.085 * faceDir;
        skewX = 0.075 * faceDir;
        sx = 1 + lift * 0.035;
        sy = 1 - lift * 0.025;
      } else if (def.isBoss) {
        // Heavy menacing warlord stomp!
        bounceY = lift * 2.2 * s;
        rot = wave * 0.032;
        skewX = (0.04 + Math.cos(e.stridePhase) * 0.035) * faceDir;
        sx = 1 + (1 - lift) * 0.04;
        sy = 1 - (1 - lift) * 0.05;
      } else {
        // Crisp marching stride with foot-plant squash & upper-body lean!
        bounceY = lift * 2.6 * s;
        rot = wave * 0.045;
        skewX = (0.055 + Math.cos(e.stridePhase) * 0.04) * faceDir;
        sx = 1 + (1 - lift) * 0.032;
        sy = 1 - (1 - lift) * 0.04;
      }

      // Crisp backward stagger recoil on melee/arrow impact!
      if (e.recoilAnim > 0.01) {
        const rc = e.recoilAnim * e.recoilAnim;
        skewX -= rc * 0.24 * faceDir;
        recoilX = -rc * 4.2 * s * faceDir;
        sx *= 1 + rc * 0.06;
        sy *= 1 - rc * 0.05;
      }

      ctx.save();
      ctx.translate(sp.x + recoilX, sp.y + 5 * s - bounceY);
      ctx.transform(1, 0, -skewX, 1, 0, 0);
      ctx.rotate(rot);
      ctx.scale(smoothFlip * sx, sy);
      ctx.drawImage(img, -dw * 0.5, -dh * 0.94, dw, dh);
      if (e.hitFlash > 0.28) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = e.hitFlash * 0.42;
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(0, -dh * 0.48, 15 * sc * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const headY = sp.y - approxHeadH * 0.92 - 4 * s;
    if (e.stunTimer > 0) {
      ctx.fillStyle = '#fde047';
      ctx.font = `900 ${Math.max(10, Math.round(11 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.strokeText('💫 暈眩', sp.x, headY - 9 * s);
      ctx.fillText('💫 暈眩', sp.x, headY - 9 * s);
    }

    // Sleek minimal HP micro-bar (only show when damaged or Boss!)
    if (e.hp < e.maxHp || def.isBoss) {
      const bw = (def.isBoss ? 64 : 28) * s;
      const bh = (def.isBoss ? 5.5 : 3.5) * s;
      ctx.fillStyle = 'rgba(8, 7, 12, 0.88)';
      ctx.fillRect(sp.x - bw * 0.5 - 1, headY - 1, bw + 2, bh + 2);
      ctx.fillStyle = def.isBoss ? '#f59e0b' : e.armorBreakTimer > 0 ? '#fb7185' : '#ef4444';
      ctx.fillRect(sp.x - bw * 0.5, headY, bw * Math.max(0, e.hp / e.maxHp), bh);
    }
    ctx.restore();
  }

  /** High-Craft Additive-Bloom Glowing Projectiles (Ranged Heroes: Huang Zhong Arrows & Zhuge Liang Bagua Orbs!) */
  private drawProjectiles(engine: TdEngine): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of engine.projectiles) {
      if (p.progress < 0) continue;
      const t = Math.min(1, p.progress);
      const lift = Math.sin(t * Math.PI) * p.arcHeight;
      const sp = this.worldToScreen({ x: p.pos.x, y: p.pos.y - lift });
      const prevLift = Math.sin(Math.max(0, t - 0.12) * Math.PI) * p.arcHeight;
      const pp = this.worldToScreen({ x: p.prevPos.x, y: p.prevPos.y - prevLift });
      const ang = Math.atan2(sp.y - pp.y, sp.x - pp.x);

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(ang);

      if (p.kind === 'gold_arrow' || p.kind === 'fire_arrow' || p.kind === 'silver_spear' || p.kind === 'thunder_lance') {
        const len = (p.kind === 'fire_arrow' ? 18 : 14) * s;
        const g = ctx.createLinearGradient(-len, 0, len * 0.6, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.65, p.color);
        g.addColorStop(1, '#ffffff');
        ctx.strokeStyle = g;
        ctx.lineWidth = (p.kind === 'fire_arrow' ? 4.0 : 2.8) * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(len * 0.6, 0);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(len * 0.55, 0, 3.0 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'bagua_orb') {
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 15 * s);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.4, p.color);
        g.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 15 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawEffects(engine: TdEngine): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fx of engine.effects) {
      const t = fx.age / fx.duration;
      const alpha = Math.max(0, 1 - t);
      const sp = this.worldToScreen(fx.pos);
      const r = fx.radius * (0.28 + t * 0.78) * s;
      const tier = fx.tier ?? 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (fx.kind === 'melee_cleave') {
        // Visceral Close-Range Crescent Blade Slash right across the enemies (NO flying energy ball!)
        const ang = fx.angle ?? 0;
        const isWhirl = fx.radius >= 120;
        const sweepRad = fx.radius * (0.68 + t * 0.34) * s;
        const span = isWhirl ? Math.PI * 1.65 : Math.PI * 0.88;
        const sweepOffset = (t - 0.35) * 0.85;

        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(ang + sweepOffset);

        // Outer jade/gold dragon blade qi (grows richer at Lv.2 & Lv.3!)
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = (isWhirl ? 14 : 9 + tier * 2.5) * (1 - t * 0.65) * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, sweepRad, -span * 0.5, span * 0.5);
        ctx.stroke();

        // Razor-bright metallic steel edge cutting through the arc
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (isWhirl ? 4.5 : 3 + tier * 0.8) * (1 - t * 0.5) * s;
        ctx.beginPath();
        ctx.arc(0, 0, sweepRad * 0.96, -span * 0.44, span * 0.44);
        ctx.stroke();

        if (tier >= 2) {
          // Lv.2 & Lv.3 secondary golden-emerald dragon qi trailing arc!
          ctx.strokeStyle = tier === 3 ? '#fef08a' : '#a7f3d0';
          ctx.lineWidth = (tier === 3 ? 4.2 : 2.6) * (1 - t) * s;
          ctx.beginPath();
          ctx.arc(0, 0, sweepRad * 0.78, -span * 0.48, span * 0.36);
          ctx.stroke();
        }
        ctx.restore();
      } else if (fx.kind === 'melee_slam' && fx.endPos) {
        // Zhang Fei direct spear smash + cracked crimson ground fissure shockwave!
        const ep = this.worldToScreen(fx.endPos);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = (4.5 + tier * 1.2) * (1 - t) * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(ep.x, ep.y);
        ctx.stroke();

        // Ground impact shockwave ellipse + radiating cracks
        const er = fx.radius * (0.3 + t * 0.72) * s;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = (4 + tier) * (1 - t) * s;
        ctx.beginPath();
        ctx.ellipse(ep.x, ep.y, er, er * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.2 * (1 - t) * s;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          ctx.beginPath();
          ctx.moveTo(ep.x, ep.y);
          ctx.lineTo(ep.x + Math.cos(a) * er * 0.85, ep.y + Math.sin(a) * er * 0.48);
          ctx.stroke();
        }
      } else if (fx.kind === 'melee_thrust' && fx.endPos) {
        // Zhao Yun blinding silver-dragon spear thrust directly piercing from spearhead into target!
        const ep = this.worldToScreen(fx.endPos);
        const dx = ep.x - sp.x;
        const dy = ep.y - sp.y;
        const g = ctx.createLinearGradient(sp.x, sp.y, ep.x, ep.y);
        g.addColorStop(0, 'rgba(56, 189, 248, 0.1)');
        g.addColorStop(0.55, fx.color);
        g.addColorStop(1, '#ffffff');
        ctx.strokeStyle = g;
        ctx.lineWidth = (5.5 + tier * 1.5) * (1 - t * 0.7) * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(ep.x + dx * 0.14, ep.y + dy * 0.14);
        ctx.stroke();

        // Crisp piercing burst ring right on the impaled enemy
        const br = (14 + t * 22) * s;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2 * (1 - t) * s;
        ctx.beginPath();
        ctx.arc(ep.x, ep.y, br, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'melee_thunder' && fx.endPos) {
        // Ma Chao close-range golden thunder-lance thrust + forked lightning smash!
        const ep = this.worldToScreen(fx.endPos);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = (5 + tier * 1.4) * (1 - t) * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(ep.x, ep.y);
        ctx.stroke();

        const er = fx.radius * (0.32 + t * 0.7) * s;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 3.2 * (1 - t) * s;
        ctx.beginPath();
        ctx.ellipse(ep.x, ep.y, er, er * 0.58, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Jagged golden lightning arcs crackling around impact
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0 * (1 - t) * s;
        for (let i = 0; i < 4 + tier; i++) {
          const a = (i / (4 + tier)) * Math.PI * 2 + t * 2;
          const mx = ep.x + Math.cos(a + 0.25) * er * 0.45;
          const my = ep.y + Math.sin(a + 0.25) * er * 0.28;
          ctx.beginPath();
          ctx.moveTo(ep.x, ep.y);
          ctx.lineTo(mx, my);
          ctx.lineTo(ep.x + Math.cos(a) * er * 0.9, ep.y + Math.sin(a) * er * 0.52);
          ctx.stroke();
        }
      } else if (fx.kind === 'chain_beam' && fx.endPos) {
        const ep = this.worldToScreen(fx.endPos);
        const mx = (sp.x + ep.x) * 0.5 + (Math.random() - 0.5) * 20 * s;
        const my = (sp.y + ep.y) * 0.5 + (Math.random() - 0.5) * 20 * s;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 4.5 * alpha * s;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(ep.x, ep.y);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8 * alpha * s;
        ctx.stroke();
      } else if (fx.kind === 'dragon_slash') {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = Math.max(4, 12 * (1 - t) * s);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, -Math.PI * 0.85, Math.PI * 0.45);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, 4 * (1 - t) * s);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r * 0.92, -Math.PI * 0.75, Math.PI * 0.35);
        ctx.stroke();
      } else if (fx.kind === 'bagua_storm') {
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(t * 4.5);
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 3.2 * s;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3);
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          ctx.stroke();
        }
        ctx.restore();
        const g = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, r);
        g.addColorStop(0, 'rgba(254, 240, 138, 0.5)');
        g.addColorStop(0.5, 'rgba(168, 85, 247, 0.35)');
        g.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'arrow_rain') {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.6 * s;
        for (let i = 0; i < 12; i++) {
          const ox = Math.cos(i * 1.9) * r * 0.75;
          const oy = Math.sin(i * 2.3) * r * 0.55;
          ctx.beginPath();
          ctx.moveTo(sp.x + ox - 16 * s, sp.y + oy - 48 * s * (1 - t));
          ctx.lineTo(sp.x + ox, sp.y + oy);
          ctx.stroke();
        }
      } else if (fx.kind === 'fire_burst' || fx.kind === 'explosion') {
        const g = ctx.createRadialGradient(sp.x, sp.y, 2, sp.x, sp.y, r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.4, fx.color);
        g.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = Math.max(2.5, 6 * (1 - t) * s);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawParticles(engine: TdEngine): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pt of engine.particles) {
      const alpha = Math.max(0, 1 - pt.age / pt.duration);
      const sp = this.worldToScreen({ x: pt.x, y: pt.y });
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, pt.size * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawAmbientEmbers(nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const em of this.embers) {
      const y = (((em.y - nowSec * em.vy) % TD_WORLD_H) + TD_WORLD_H) % TD_WORLD_H;
      const x = (((em.x + Math.sin(nowSec * 1.4 + em.phase) * 16 + nowSec * em.vx * 0.2) % TD_WORLD_W) + TD_WORLD_W) % TD_WORLD_W;
      const sp = this.worldToScreen({ x, y });
      const alpha = 0.22 + Math.sin(nowSec * 5 + em.phase) * 0.18;
      ctx.fillStyle = `rgba(251, 146, 60, ${Math.max(0.06, alpha)})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, em.size * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFloatingTexts(engine: TdEngine): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    for (const ft of engine.floatingTexts) {
      const alpha = Math.max(0, 1 - ft.age / ft.duration);
      const sp = this.worldToScreen(ft.pos);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.max(10, Math.round((ft.big ? 13.5 : 10.5) * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.strokeText(ft.text, sp.x, sp.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sp.x, sp.y);
      ctx.restore();
    }
  }

  /** Sleek Anime-Style Ultimate Cut-In Flash Banner! */
  private drawUltimateCutIn(cutIn: NonNullable<TdEngine['activeCutIn']>): void {
    const ctx = this.ctx;
    const { width, height } = this.transform;
    const t = cutIn.age / cutIn.duration;
    const slideIn = Math.min(1, t / 0.18);
    const fadeOut = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;

    ctx.save();
    ctx.globalAlpha = fadeOut;
    const bandH = 82;
    const bandY = height * 0.24;
    const shiftX = (1 - slideIn) * -140;

    // Dark translucent oblique slash band
    const bg = ctx.createLinearGradient(0, bandY, width, bandY);
    bg.addColorStop(0, 'rgba(10, 9, 14, 0)');
    bg.addColorStop(0.22, 'rgba(14, 12, 20, 0.92)');
    bg.addColorStop(0.78, 'rgba(14, 12, 20, 0.92)');
    bg.addColorStop(1, 'rgba(10, 9, 14, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(shiftX, bandY, width, bandH);

    // Top & bottom glowing elemental light borders
    ctx.fillStyle = cutIn.color;
    ctx.fillRect(shiftX, bandY, width, 2.5);
    ctx.fillRect(shiftX, bandY + bandH - 2.5, width, 2.5);

    // Hero portrait medallion + calligraphy skill title
    const cx = width * 0.5 + shiftX * 0.5;
    const pImg = this.atlas.get(cutIn.portraitKey);
    if (pImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx - 145, bandY + bandH * 0.5, 34, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(pImg, cx - 179, bandY + bandH * 0.5 - 34, 68, 68);
      ctx.restore();
      ctx.strokeStyle = cutIn.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx - 145, bandY + bandH * 0.5, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillStyle = cutIn.color;
    ctx.fillText(cutIn.heroName, cx - 98, bandY + 26);

    ctx.font = '900 24px system-ui, sans-serif';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.strokeText(cutIn.skillName, cx - 98, bandY + 54);
    ctx.fillStyle = '#fffbeb';
    ctx.fillText(cutIn.skillName, cx - 98, bandY + 54);
    ctx.restore();
  }
}
