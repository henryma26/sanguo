import {
  ENEMY_SPAWN_POS,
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
import type { TdEngine } from './TdEngine';
import type { EnemyEntity, FriendlySoldier, HeroInstance, Vec2 } from './types';

const INK = '#0c0908';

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
    for (let i = 0; i < 30; i++) {
      this.embers.push({
        x: Math.random() * TD_WORLD_W,
        y: Math.random() * TD_WORLD_H,
        vy: 14 + Math.random() * 20,
        vx: -8 + Math.random() * 16,
        size: 1.4 + Math.random() * 2.2,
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
    ctx.fillStyle = '#0a090c';
    ctx.fillRect(0, 0, width, height);

    const shakeX = engine.screenShake > 0.2 ? (Math.random() - 0.5) * engine.screenShake : 0;
    const shakeY = engine.screenShake > 0.2 ? (Math.random() - 0.5) * engine.screenShake : 0;
    ctx.translate(shakeX, shakeY);

    // 1. Dramatic Twilight Ink-Wash Canyon Background
    const mapImg = this.atlas.get('map_twilight');
    const mapW = TD_WORLD_W * scale;
    const mapH = TD_WORLD_H * scale;
    if (mapImg) {
      ctx.drawImage(mapImg, ox, oy, mapW, mapH);
      // Subtle atmospheric ink vignette around edges for ultra-sharp hero contrast
      const vig = ctx.createRadialGradient(
        ox + mapW * 0.5,
        oy + mapH * 0.5,
        mapW * 0.28,
        ox + mapW * 0.5,
        oy + mapH * 0.5,
        mapW * 0.65
      );
      vig.addColorStop(0, 'rgba(10, 9, 12, 0.04)');
      vig.addColorStop(1, 'rgba(6, 5, 8, 0.42)');
      ctx.fillStyle = vig;
      ctx.fillRect(ox, oy, mapW, mapH);
    } else {
      ctx.fillStyle = '#1e1b22';
      ctx.fillRect(ox, oy, mapW, mapH);
    }

    // 2. Weathered Han Slate Stone War Road
    this.drawWarRoad(engine, nowSec);

    // 3. 6 Ornate Obsidian-Gold Bagua Hero Pedestals (八卦點將台)
    this.drawHeroPedestals(engine, nowSec);

    // 4. Yellow Turban War Gate & Shu Imperial Twilight Fortress
    this.drawGates(engine, nowSec);

    // 5. Depth-sorted Heroic Units (Heroes, Shu Garrison Soldiers, Yellow Turban Enemies)
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];
    for (const h of engine.heroes.values()) {
      items.push({ y: h.pos.y + 4, draw: () => this.drawHero(h, nowSec) });
    }
    for (const s of engine.soldiers) {
      items.push({ y: s.pos.y + 2, draw: () => this.drawSoldier(s, nowSec) });
    }
    for (const e of engine.enemies) {
      items.push({ y: e.pos.y + 3, draw: () => this.drawEnemy(e, nowSec) });
    }
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();

    // 6. Projectiles, VFX, Floating Combat Text & Drifting Twilight Fire Embers
    this.drawProjectiles(engine);
    this.drawEffects(engine);
    this.drawEmbers(nowSec);
    this.drawFloatingTexts(engine);
    this.drawArmedPreview(engine, nowSec);

    ctx.restore();
  }

  private drawWarRoad(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const pts = STAGE1_PATH.map((p) => this.worldToScreen(p));

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer recessed canyon trench shadow
    tracePath();
    ctx.strokeStyle = 'rgba(8, 7, 10, 0.86)';
    ctx.lineWidth = 48 * s;
    ctx.stroke();

    // Rim gilded bronze-stone kerb
    tracePath();
    ctx.strokeStyle = 'rgba(130, 102, 68, 0.55)';
    ctx.lineWidth = 42 * s;
    ctx.stroke();

    // Weathered dark slate-sandstone battle road
    tracePath();
    ctx.strokeStyle = 'rgba(54, 46, 40, 0.92)';
    ctx.lineWidth = 37 * s;
    ctx.stroke();

    // Inner worn warm dust center track
    tracePath();
    ctx.strokeStyle = 'rgba(88, 73, 58, 0.72)';
    ctx.lineWidth = 22 * s;
    ctx.stroke();

    // Glowing ember flow line showing enemy march direction cleanly
    ctx.strokeStyle = engine.waveInProgress ? 'rgba(248, 113, 113, 0.58)' : 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = Math.max(1.8, 2.4 * s);
    ctx.setLineDash([9 * s, 20 * s]);
    ctx.lineDashOffset = -nowSec * 30 * s;
    tracePath();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }

  private drawHeroPedestals(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    for (const ped of STAGE1_HERO_PEDESTALS) {
      const sp = this.worldToScreen(ped.pos);
      const hero = engine.heroes.get(ped.id);
      const isSelected = engine.selectedPedestalId === ped.id;
      const def = hero ? TD_HEROES[hero.kind] : null;
      const accent = def ? def.color : '#e2b857';

      ctx.save();
      // Range ring when selected!
      if (isSelected) {
        const rangeOrigin = def && def.style === 'melee' ? this.worldToScreen(ped.guardAnchor) : sp;
        const rad = def ? def.attackRange : 145;
        ctx.fillStyle = def ? `${accent}1e` : 'rgba(226, 184, 87, 0.12)';
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(1.8, 2.4 * s);
        ctx.setLineDash([7 * s, 5 * s]);
        ctx.beginPath();
        ctx.arc(rangeOrigin.x, rangeOrigin.y, rad * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Connector line to road anchor for melee deployment clarity
      if (!hero || (def && def.style === 'melee')) {
        const anchorS = this.worldToScreen(ped.guardAnchor);
        ctx.strokeStyle = hero ? `${accent}77` : 'rgba(226, 184, 87, 0.36)';
        ctx.lineWidth = Math.max(1.2, 1.6 * s);
        ctx.setLineDash([4 * s, 4 * s]);
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(anchorS.x, anchorS.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Deep ambient shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 6 * s, 32 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Obsidian stone platform with glowing gold-rune bevel
      const pulse = 0.65 + Math.sin(nowSec * 3.6 + ped.pos.x * 0.02) * 0.25;
      const grad = ctx.createRadialGradient(sp.x, sp.y - 3 * s, 3 * s, sp.x, sp.y, 29 * s);
      grad.addColorStop(0, hero ? '#27232c' : '#32261c');
      grad.addColorStop(0.7, '#161318');
      grad.addColorStop(1, '#0c0a0d');
      ctx.fillStyle = grad;
      ctx.strokeStyle = isSelected ? '#ffffff' : accent;
      ctx.globalAlpha = isSelected ? 1 : hero ? 0.96 : pulse + 0.15;
      ctx.lineWidth = Math.max(2, (isSelected ? 3.2 : 2.3) * s);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 28 * s, 17 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating inner Bagua-inspired 8-tick arcane circle
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.scale(1, 0.61);
      ctx.rotate(nowSec * (hero ? 0.55 : 0.28));
      ctx.strokeStyle = hero ? `${accent}aa` : 'rgba(250, 204, 21, 0.52)';
      ctx.lineWidth = Math.max(1.1, 1.5 * s);
      ctx.beginPath();
      ctx.arc(0, 0, 19 * s, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 15 * s, Math.sin(a) * 15 * s);
        ctx.lineTo(Math.cos(a) * 21 * s, Math.sin(a) * 21 * s);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      if (!hero) {
        // Center imperial seal glyph for empty pedestal
        ctx.fillStyle = '#fde047';
        ctx.font = `900 ${Math.max(11, Math.round(13 * s))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('將', sp.x, sp.y);
      }

      // Label pill below pedestal
      ctx.font = `900 ${Math.max(9, Math.round(10 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      const lbl = hero ? `${def!.name} Lv.${hero.level}` : `${ped.name}`;
      ctx.strokeText(lbl, sp.x, sp.y + 23 * s);
      ctx.fillStyle = hero ? accent : '#f6d68a';
      ctx.fillText(lbl, sp.x, sp.y + 23 * s);
      ctx.restore();
    }
  }

  private drawGates(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    // Yellow Turban War Gate (Top-Left)
    const ep = this.worldToScreen(ENEMY_SPAWN_POS);
    const eImg = this.atlas.get('fort_enemy');
    ctx.save();
    if (eImg) {
      const dh = 96 * s;
      const dw = dh * (eImg.naturalWidth / eImg.naturalHeight);
      ctx.drawImage(eImg, ep.x - dw * 0.45, ep.y - dh * 0.72, dw, dh);
    }
    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.strokeText('黃巾妖營', ep.x + 12 * s, ep.y + 26 * s);
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('黃巾妖營', ep.x + 12 * s, ep.y + 26 * s);

    // Pulsing Call-Wave badge on enemy gate
    if (
      engine.status !== 'victory' &&
      engine.status !== 'defeat' &&
      engine.waveIndex < 7 &&
      (!engine.waveInProgress || engine.nextWaveCountdown > 0)
    ) {
      const pulse = 1 + Math.sin(nowSec * 6) * 0.08;
      ctx.save();
      ctx.translate(ep.x + 28 * s, ep.y - 48 * s);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(153, 27, 27, 0.94)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.roundRect(-42 * s, -12 * s, 84 * s, 24 * s, 6 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = `900 ${Math.max(9, Math.round(10 * s))}px system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚔ 第 ${engine.waveIndex + 2} 波`, 0, 0.5);
      ctx.restore();
    }
    ctx.restore();

    // Shu Imperial Twilight Fortress Gate (Bottom-Right — 10 Lives!)
    const gp = this.worldToScreen(SHU_GATE_POS);
    const sImg = this.atlas.get('fort_shu');
    ctx.save();
    if (engine.gateFlashTimer > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${engine.gateFlashTimer * 0.55})`;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 72 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    if (sImg) {
      const dh = 114 * s;
      const dw = dh * (sImg.naturalWidth / sImg.naturalHeight);
      ctx.drawImage(sImg, gp.x - dw * 0.52, gp.y - dh * 0.72, dw, dh);
    }

    // Sleek dark-gold Defense Line Badge
    const low = engine.lives <= 3;
    const bw = 104 * s;
    const bh = 22 * s;
    const bx = gp.x - 10 * s;
    const by = gp.y + 30 * s;
    ctx.fillStyle = low ? 'rgba(127, 29, 29, 0.95)' : 'rgba(14, 24, 20, 0.92)';
    ctx.strokeStyle = low ? '#f87171' : '#34d399';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.roundRect(bx - bw * 0.5, by - bh * 0.5, bw, bh, 6 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = low ? '#fecaca' : '#d1fae5';
    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🏯 據點 ${engine.lives} / ${TD_MAX_LIVES}`, bx, by + 0.5);
    ctx.restore();
  }

  private drawHero(h: HeroInstance, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const sp = this.worldToScreen(h.pos);
    const def = TD_HEROES[h.kind];

    ctx.save();
    if (!h.alive) {
      const ap = this.worldToScreen(h.anchorPos);
      ctx.fillStyle = 'rgba(12, 10, 14, 0.82)';
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(ap.x, ap.y, 19 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fecaca';
      ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.ceil(h.respawnTimer)}s`, ap.x, ap.y);
      ctx.restore();
      return;
    }

    // Glowing hero elemental aura ring beneath feet
    const pulse = 0.65 + Math.sin(nowSec * 5.2 + h.pos.x) * 0.25;
    const aura = ctx.createRadialGradient(sp.x, sp.y + 4 * s, 2 * s, sp.x, sp.y + 4 * s, 26 * s);
    aura.addColorStop(0, `${def.color}55`);
    aura.addColorStop(1, `${def.color}00`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 26 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = h.invulnTimer > 0 ? '#7dd3fc' : def.color;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = Math.max(1.8, 2.4 * s);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 20 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Ground contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 5 * s, 18 * s, 7.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tall stylish GuoChao Hero Sprite!
    const img = this.atlas.get(def.spriteKey);
    const bob = Math.sin(nowSec * 4.5 + h.pos.y) * 1.4 * s;
    const lunge = h.attackAnim > 0 ? Math.sin(h.attackAnim * Math.PI) * 8 * s * (h.facingLeft ? -1 : 1) : 0;
    const lvScale = 1 + (h.level - 1) * 0.06;
    const dh = 80 * lvScale * s;

    if (img) {
      const dw = dh * (img.naturalWidth / img.naturalHeight);
      const flip = def.naturalFacingLeft ? !h.facingLeft : h.facingLeft;
      ctx.save();
      ctx.translate(sp.x + lunge, sp.y + 6 * s + bob);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(img, -dw * 0.5, -dh * 0.9, dw, dh);
      ctx.restore();
    }

    // Crisp sleek HP Bar + Hero Nameplate
    const bw = 46 * s;
    const bh = 4.6 * s;
    const by = sp.y - dh * 0.9 - 6 * s;
    ctx.fillStyle = 'rgba(8, 7, 10, 0.9)';
    ctx.fillRect(sp.x - bw * 0.5 - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = h.invulnTimer > 0 ? '#38bdf8' : def.color;
    ctx.fillRect(sp.x - bw * 0.5, by, bw * Math.max(0, h.hp / h.maxHp), bh);

    const stars = '★'.repeat(h.level);
    ctx.font = `900 ${Math.max(10, Math.round(11 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.strokeText(`${def.name} ${stars}`, sp.x, by - 8 * s);
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(`${def.name} ${stars}`, sp.x, by - 8 * s);
    ctx.restore();
  }

  private drawSoldier(sol: FriendlySoldier, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const sp = this.worldToScreen(sol.pos);
    const img = this.atlas.get(sol.kind);

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 13 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 14 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    const lunge = sol.attackAnim > 0 ? Math.sin(sol.attackAnim * Math.PI) * 5 * s * (sol.facingLeft ? -1 : 1) : 0;
    const bob = Math.abs(Math.sin(nowSec * 9 + sol.id)) * 1.8 * s;
    const dh = 54 * s;
    if (img) {
      const dw = dh * (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.translate(sp.x + lunge, sp.y + 5 * s - bob);
      // Both Shu garrison sprites naturally face left!
      if (!sol.facingLeft) ctx.scale(-1, 1);
      ctx.drawImage(img, -dw * 0.5, -dh * 0.9, dw, dh);
      ctx.restore();
    }

    if (sol.hp < sol.maxHp) {
      const bw = 28 * s;
      const bh = 3.5 * s;
      const by = sp.y - dh * 0.9 - 4 * s;
      ctx.fillStyle = 'rgba(8, 7, 10, 0.85)';
      ctx.fillRect(sp.x - bw * 0.5, by, bw, bh);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(sp.x - bw * 0.5, by, bw * Math.max(0, sol.hp / sol.maxHp), bh);
    }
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
      const glow = ctx.createRadialGradient(sp.x, sp.y + 4 * s, 4, sp.x, sp.y + 4 * s, 36 * s);
      glow.addColorStop(0, 'rgba(239, 68, 68, 0.45)');
      glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4 * s, 36 * s, 17 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 5 * s, 26 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 15 * sc * s, 6.5 * sc * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const bob = e.stunTimer > 0 ? 0 : Math.abs(Math.sin(nowSec * 9 + e.id)) * 2.1 * s;
    const dh = (def.isBoss ? 76 : 56) * sc * s;
    if (img) {
      const dw = dh * (img.naturalWidth / img.naturalHeight);
      const flip = def.naturalFacingLeft ? !e.facingLeft : e.facingLeft;
      ctx.save();
      ctx.translate(sp.x, sp.y + 6 * s - bob);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(img, -dw * 0.5, -dh * 0.9, dw, dh);
      if (e.hitFlash > 0.3) {
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, -dh * 0.48, 14 * sc * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const headY = sp.y - dh * 0.9 - 5 * s;
    if (e.burnTimer > 0) {
      ctx.font = `900 ${Math.max(10, Math.round(11 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('🔥', sp.x + 14 * s, headY);
    }
    if (e.stunTimer > 0) {
      ctx.fillStyle = '#fde047';
      ctx.font = `900 ${Math.max(10, Math.round(11 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('💫暈', sp.x, headY - 12 * s);
    }

    // Crisp HP bar
    const bw = (def.isBoss ? 62 : 30) * s;
    const bh = (def.isBoss ? 5.8 : 3.8) * s;
    ctx.fillStyle = 'rgba(8, 7, 10, 0.92)';
    ctx.fillRect(sp.x - bw * 0.5 - 1, headY - 1, bw + 2, bh + 2);
    ctx.fillStyle = def.isBoss ? '#f59e0b' : e.armor >= 0.45 ? '#eab308' : '#ef4444';
    ctx.fillRect(sp.x - bw * 0.5, headY, bw * Math.max(0, e.hp / e.maxHp), bh);

    if (def.isBoss) {
      ctx.font = `900 ${Math.max(10.5, Math.round(11.5 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.strokeText(`👹 ${def.name}`, sp.x, headY - 9 * s);
      ctx.fillStyle = '#fde047';
      ctx.fillText(`👹 ${def.name}`, sp.x, headY - 9 * s);
    }
    ctx.restore();
  }

  private drawProjectiles(engine: TdEngine): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    for (const p of engine.projectiles) {
      if (p.progress < 0) continue;
      const t = Math.min(1, p.progress);
      const lift = Math.sin(t * Math.PI) * p.arcHeight;
      const sp = this.worldToScreen({ x: p.pos.x, y: p.pos.y - lift });
      const ang = Math.atan2(p.targetPos.y - p.from.y, p.targetPos.x - p.from.x);

      ctx.save();
      if (p.kind === 'gold_arrow' || p.kind === 'fire_arrow' || p.kind === 'enemy_arrow') {
        ctx.translate(sp.x, sp.y);
        ctx.rotate(ang);
        ctx.strokeStyle = p.kind === 'fire_arrow' ? '#fb923c' : p.kind === 'enemy_arrow' ? '#f87171' : '#fde047';
        ctx.lineWidth = Math.max(2, (p.kind === 'fire_arrow' ? 3.4 : 2.3) * s);
        ctx.beginPath();
        ctx.moveTo(-10 * s, 0);
        ctx.lineTo(10 * s, 0);
        ctx.stroke();
        if (p.kind === 'fire_arrow') {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(8 * s, 0, 4 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.kind === 'bagua_orb') {
        const g = ctx.createRadialGradient(sp.x, sp.y, 1, sp.x, sp.y, 13 * s);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.4, '#c084fc');
        g.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 13 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawEffects(engine: TdEngine): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    for (const fx of engine.effects) {
      const t = fx.age / fx.duration;
      const alpha = Math.max(0, 1 - t);
      const sp = this.worldToScreen(fx.pos);
      const r = fx.radius * (0.32 + t * 0.72) * s;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (fx.kind === 'dragon_slash') {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = Math.max(4, 11 * (1 - t) * s);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, -Math.PI * 0.85, Math.PI * 0.45);
        ctx.stroke();
        ctx.fillStyle = 'rgba(34, 197, 94, 0.24)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r * 0.88, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'bagua_storm') {
        // Rotating violet-gold Bagua thunder storm!
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(t * 4.5);
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = Math.max(2.5, 4 * s);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35);
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          ctx.stroke();
        }
        ctx.restore();
        const g = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, r);
        g.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
        g.addColorStop(0.5, 'rgba(168, 85, 247, 0.32)');
        g.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'lance_charge') {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = Math.max(3, 7 * (1 - t) * s);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r * 0.9, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'arrow_rain') {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = Math.max(2, 3 * s);
        for (let i = 0; i < 9; i++) {
          const ox = Math.cos(i * 1.9) * r * 0.72;
          const oy = Math.sin(i * 2.3) * r * 0.52;
          ctx.beginPath();
          ctx.moveTo(sp.x + ox - 14 * s, sp.y + oy - 38 * s * (1 - t));
          ctx.lineTo(sp.x + ox, sp.y + oy);
          ctx.stroke();
        }
      } else if (fx.kind === 'lightning') {
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = Math.max(2.2, 4.2 * s);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + t * 3.5;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x + Math.cos(a) * r, sp.y + Math.sin(a) * r);
          ctx.stroke();
        }
      } else if (fx.kind === 'explosion' || fx.kind === 'fire_burst') {
        const g = ctx.createRadialGradient(sp.x, sp.y, 2, sp.x, sp.y, r);
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.55, fx.color);
        g.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = Math.max(2.5, 5 * (1 - t) * s);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawEmbers(nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    ctx.save();
    for (const em of this.embers) {
      const y = ((em.y - nowSec * em.vy) % TD_WORLD_H + TD_WORLD_H) % TD_WORLD_H;
      const x = ((em.x + Math.sin(nowSec * 1.4 + em.phase) * 18 + nowSec * em.vx * 0.25) % TD_WORLD_W + TD_WORLD_W) % TD_WORLD_W;
      const sp = this.worldToScreen({ x, y });
      const alpha = 0.28 + Math.sin(nowSec * 5 + em.phase) * 0.22;
      ctx.fillStyle = `rgba(251, 146, 60, ${Math.max(0.08, alpha)})`;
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
      ctx.font = `900 ${Math.max(10, Math.round((ft.big ? 13.5 : 11) * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.4;
      ctx.strokeText(ft.text, sp.x, sp.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sp.x, sp.y);
      ctx.restore();
    }
  }

  private drawArmedPreview(engine: TdEngine, nowSec: number): void {
    if (!engine.armedMode || !this.pointerWorld) return;
    const ctx = this.ctx;
    const s = this.transform.scale;
    const sp = this.worldToScreen(this.pointerWorld);
    const pulse = 0.72 + Math.sin(nowSec * 9) * 0.22;

    ctx.save();
    ctx.strokeStyle = `rgba(52, 211, 153, ${pulse})`;
    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 30 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
