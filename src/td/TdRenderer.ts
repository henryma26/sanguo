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

    // 3) Subtle Additive Bloom Hero Elemental Aura on the dais surface
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.6 + Math.sin(nowSec * 4.5 + h.pos.x) * 0.22;
    const auraBoost = h.castAnim > 0 ? 1.55 : h.attackAnim > 0.2 ? 1.25 : 1;
    const ag = ctx.createRadialGradient(sp.x, footY, 2, sp.x, footY, 28 * auraBoost * s);
    ag.addColorStop(0, `${def.glowColor}${h.castAnim > 0 ? '88' : '55'}`);
    ag.addColorStop(1, `${def.glowColor}00`);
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
      // Subtle pulsing ring when Hero's Ultimate is READY!
      ctx.strokeStyle = def.glowColor;
      ctx.globalAlpha = pulse * 0.72;
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.ellipse(sp.x, footY + 1 * s, 25 * s, 13.5 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 4) Dual-Layer Ground Integration Shadows directly ON the stone pedestal under the Hero's boots!
    // Layer A: Soft directional cast shadow leaning away from the nearest painted bronze brazier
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

    // Layer B: Tight dark contact ambient-occlusion shadow directly hugging boots -> ZERO floating look!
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
      bg.addColorStop(0, def.glowColor);
      bg.addColorStop(0.55, `${def.color}66`);
      bg.addColorStop(1, `${def.color}00`);
      ctx.fillStyle = bg;
      ctx.fillRect(sp.x - beamW * 0.5, footY - beamH, beamW, beamH);
      ctx.restore();
    }

    // 6) Zhuge Liang Live Rotating Holographic Golden-Violet Bagua Halo (rendered BEHIND character!)
    if (h.kind === 'zhuge') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const haloX = sp.x;
      const haloY = footY - 40 * s;
      const haloBoost = h.attackAnim > 0.15 || h.castAnim > 0 ? 1.18 : 1;
      const haloR = 26 * haloBoost * s;
      const haloAlpha = 0.42 + Math.sin(nowSec * 3.4) * 0.1 + (h.attackAnim > 0.15 ? 0.25 : 0);

      const hg = ctx.createRadialGradient(haloX, haloY, 2, haloX, haloY, haloR * 1.25);
      hg.addColorStop(0, `rgba(253, 224, 71, ${haloAlpha * 0.35})`);
      hg.addColorStop(0.6, `rgba(192, 132, 252, ${haloAlpha * 0.28})`);
      hg.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(haloX, haloY, haloR * 1.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(haloX, haloY);
      ctx.rotate(nowSec * (h.attackAnim > 0.15 ? 2.4 : 0.65));
      ctx.strokeStyle = `rgba(253, 224, 71, ${haloAlpha})`;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const px = Math.cos(a) * haloR;
        const py = Math.sin(a) * haloR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = `rgba(216, 180, 254, ${haloAlpha * 0.9})`;
      ctx.lineWidth = 1.1 * s;
      ctx.beginPath();
      ctx.arc(0, 0, haloR * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * haloR * 0.74, Math.sin(a) * haloR * 0.74);
        ctx.lineTo(Math.cos(a) * haloR * 0.96, Math.sin(a) * haloR * 0.96);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7) Living 2.5D Character Rigging (Foot-Anchored Breathing + 3-Phase Idle/Attack Pose Switch!)
    // Phase 1 (1.0 -> 0.84): Anticipation coil in Idle pose
    // Phase 2 (0.84 -> 0.20): Dynamic Attack Pose sprite (hero_<k>_atk) with forward kinetic lunge!
    // Phase 3 (0.20 -> 0.00): Follow-through & crisp settle back to Idle
    const useAttackPose = h.attackAnim > 0.2 && h.attackAnim <= 0.85;
    const spriteKey = useAttackPose ? def.attackSpriteKey : def.spriteKey;
    const pivot = useAttackPose ? def.atkPivot : def.idlePivot;
    const img = this.atlas.get(spriteKey) ?? this.atlas.get(def.spriteKey);

    let scaleX = 1;
    let scaleY = 1;
    let leanX = 0;
    let rot = 0;

    if (h.attackAnim > 0.85) {
      // Stage 1: Crisp wind-up anticipation coil (feet stay planted!)
      const p = (1 - h.attackAnim) / 0.15; // 0 -> 1
      scaleX = 1 - p * 0.06;
      scaleY = 1 + p * 0.05;
      leanX = -p * 3.2 * s * facingDir;
      rot = -p * 0.055 * facingDir;
    } else if (useAttackPose) {
      // Stage 2: Active Strike Action Pose — forward lunge + impact stretch!
      const p = (0.85 - h.attackAnim) / 0.65; // 0 -> 1 across attack swing
      const snap = Math.sin(Math.min(1, p * 2.2) * Math.PI * 0.5);
      const decay = 1 - p * 0.65;
      scaleX = 1 + 0.08 * decay;
      scaleY = 1 - 0.05 * decay;
      leanX = snap * 5.8 * decay * s * facingDir;
      rot = 0.045 * decay * facingDir;
    } else if (h.attackAnim > 0) {
      // Stage 3: Smooth recovery settle back into stance
      const p = h.attackAnim / 0.2;
      scaleX = 1 + p * 0.025;
      scaleY = 1 - p * 0.02;
    } else {
      // Organic Foot-Anchored Idle Breathing (ZERO hovering off the pedestal!)
      const breath = Math.sin(nowSec * 3.4 + h.pos.x * 0.03 + h.pos.y * 0.02);
      scaleX = 1 - breath * 0.018;
      scaleY = 1 + breath * 0.026;
      rot = Math.sin(nowSec * 1.7 + h.pos.x) * 0.018;
    }

    if (img) {
      // Uniform physical stature across ALL 12 sprites (scaled evenly at 0.72x in atlas)
      const heroWorldScale = ((74 + (h.level - 1) * 4.5) / 218) * s;
      const dw = img.naturalWidth * heroWorldScale;
      const dh = img.naturalHeight * heroWorldScale;
      const flip = def.naturalFacingLeft ? !h.facingLeft : h.facingLeft;

      ctx.save();
      ctx.translate(sp.x + leanX, footY);
      ctx.rotate(rot);
      ctx.scale((flip ? -1 : 1) * scaleX, scaleY);
      ctx.drawImage(img, -dw * pivot.ax, -dh * pivot.ay, dw, dh);
      ctx.restore();
    }

    // 8) Subtle Pedestal Up-Lighting Bounce Glow softly illuminating the Hero's boots & lower greaves!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const upAlpha = h.castAnim > 0 ? 0.42 : useAttackPose ? 0.30 : 0.18;
    const ug = ctx.createRadialGradient(sp.x, footY, 1, sp.x, footY - 10 * s, 24 * s);
    ug.addColorStop(0, `rgba(255, 224, 150, ${upAlpha})`);
    ug.addColorStop(0.55, `${def.glowColor}${Math.round(upAlpha * 140).toString(16).padStart(2, '0')}`);
    ug.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ug;
    ctx.beginPath();
    ctx.ellipse(sp.x, footY - 4 * s, 22 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 9) Single ultra-clean gilded base nameplate (NO duplicate labels, NO HP bar clutter!)
    const stars = '★'.repeat(h.level);
    const tag = `${def.name} ${stars}`;
    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = Math.max(54 * s, ctx.measureText(tag).width + 14 * s);
    const ty = sp.y + 24 * s;
    ctx.fillStyle = 'rgba(10, 9, 14, 0.84)';
    ctx.strokeStyle = `${def.glowColor}aa`;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.roundRect(sp.x - tw * 0.5, ty - 8.5 * s, tw, 17 * s, 8 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.fillText(tag, sp.x, ty + 0.5);
    ctx.restore();
  }

  private drawEnemy(e: EnemyEntity, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const sp = this.worldToScreen(e.pos);
    const def = TD_ENEMIES[e.kind];
    const img = this.atlas.get(def.spriteKey);
    const sc = def.scale ?? 1;

    ctx.save();

    if (def.isBoss) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(sp.x, sp.y + 4 * s, 4, sp.x, sp.y + 4 * s, 42 * s);
      glow.addColorStop(0, 'rgba(245, 158, 11, 0.45)');
      glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4 * s, 42 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Soft grounded shadow directly on the flagstones
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 15 * sc * s, 6.5 * sc * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slowed icy-violet ring under feet
    if (e.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.8)';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4 * s, 17 * sc * s, 8 * sc * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bob = e.stunTimer > 0 ? 0 : Math.abs(Math.sin(nowSec * 9.5 + e.id)) * 2.2 * s;
    const dh = (def.isBoss ? 78 : 56) * sc * s;
    if (img) {
      const dw = dh * (img.naturalWidth / img.naturalHeight);
      const flip = def.naturalFacingLeft ? !e.facingLeft : e.facingLeft;
      ctx.save();
      ctx.translate(sp.x, sp.y + 6 * s - bob);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(img, -dw * 0.5, -dh * 0.9, dw, dh);
      if (e.hitFlash > 0.32) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(0, -dh * 0.48, 13 * sc * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const headY = sp.y - dh * 0.9 - 4 * s;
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

  /** High-Craft Additive-Bloom Glowing Projectiles (Crescent Blade Waves, Shockwaves, Arrows, Bagua Orbs, Lightning Spears!) */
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

      if (p.kind === 'jade_wave' || p.kind === 'crimson_shock') {
        // Glowing Crescent Blade Wave / War Shockwave!
        const rad = (p.splashRadius > 70 ? 22 : 16) * s;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = (p.splashRadius > 70 ? 5.5 : 4) * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-4 * s, 0, rad, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.arc(-2 * s, 0, rad * 0.92, -Math.PI * 0.34, Math.PI * 0.34);
        ctx.stroke();
      } else if (p.kind === 'gold_arrow' || p.kind === 'fire_arrow' || p.kind === 'silver_spear' || p.kind === 'thunder_lance') {
        const len = (p.kind === 'thunder_lance' ? 22 : p.kind === 'silver_spear' ? 18 : 14) * s;
        const g = ctx.createLinearGradient(-len, 0, len * 0.6, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.65, p.color);
        g.addColorStop(1, '#ffffff');
        ctx.strokeStyle = g;
        ctx.lineWidth = (p.kind === 'fire_arrow' || p.kind === 'thunder_lance' ? 4.2 : 2.8) * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(len * 0.6, 0);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(len * 0.55, 0, 3.2 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'bagua_orb') {
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 15 * s);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.4, '#d8b4fe');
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

      ctx.save();
      ctx.globalAlpha = alpha;
      if (fx.kind === 'chain_beam' && fx.endPos) {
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
