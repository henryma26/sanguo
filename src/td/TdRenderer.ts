import type { SpriteKey } from '../assets/spriteData';
import type { SpriteAtlas } from '../engine/SpriteAtlas';
import {
  ENEMY_SPAWN_POS,
  SHU_GATE_POS,
  STAGE1_HERO_PEDESTALS,
  STAGE1_PATH,
  STAGE1_TOWER_SLOTS,
  TD_ENEMIES,
  TD_HEROES,
  TD_MAX_LIVES,
  TD_TOWERS,
  TD_WORLD_H,
  TD_WORLD_W,
} from './data';
import type { TdEngine } from './TdEngine';
import type { EnemyEntity, FriendlySoldier, HeroInstance, TowerInstance, Vec2 } from './types';

const INK = '#1c120a';

interface Transform {
  scale: number;
  ox: number;
  oy: number;
  width: number;
  height: number;
}

export class TdRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: SpriteAtlas;
  public pointerWorld: Vec2 | null = null;
  private transform: Transform = { scale: 1, ox: 0, oy: 0, width: 1000, height: 600 };

  constructor(canvas: HTMLCanvasElement, atlas: SpriteAtlas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.atlas = atlas;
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
    ctx.fillStyle = '#14100b';
    ctx.fillRect(0, 0, width, height);

    // Subtle camera shake on boss hits / leaks / hero ultimates
    const shakeX = engine.screenShake > 0.2 ? (Math.random() - 0.5) * engine.screenShake : 0;
    const shakeY = engine.screenShake > 0.2 ? (Math.random() - 0.5) * engine.screenShake : 0;
    ctx.translate(shakeX, shakeY);

    // 1. Hand-painted Kingdom Rush background map
    const mapImg = this.atlas.get('map_zhuojun');
    const mapW = TD_WORLD_W * scale;
    const mapH = TD_WORLD_H * scale;
    if (mapImg) {
      ctx.drawImage(mapImg, ox, oy, mapW, mapH);
      // Warm gentle vignette for crisp contrast
      ctx.fillStyle = 'rgba(20, 14, 8, 0.14)';
      ctx.fillRect(ox, oy, mapW, mapH);
    } else {
      ctx.fillStyle = '#5f7d3a';
      ctx.fillRect(ox, oy, mapW, mapH);
    }

    // 2. Crisp Winding Stone-Edged Dirt Road
    this.drawRoad(engine, nowSec);

    // 3. Tower Build Pads & Range Rings
    this.drawTowerSlots(engine, nowSec);

    // 4. Golden Hero Pedestals (點將台)
    this.drawHeroPedestals(engine, nowSec);

    // 5. Enemy Spawn Gate & Shu Defended Fortress Gate
    this.drawGates(engine, nowSec);

    // 6. Depth-sorted entities (Towers, Heroes, Friendly Soldiers, Enemies)
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];

    for (const t of engine.towers.values()) {
      items.push({ y: t.pos.y, draw: () => this.drawTower(t, nowSec) });
    }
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

    // 7. Projectiles, VFX & Floating Combat Texts
    this.drawProjectiles(engine);
    this.drawEffects(engine);
    this.drawFloatingTexts(engine);

    // 8. Armed Target Preview (Reinforcements / Barracks Rally)
    this.drawArmedPreview(engine, nowSec);

    ctx.restore();
  }

  private drawRoad(engine: TdEngine, nowSec: number): void {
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

    // Dark earthen border shadow
    tracePath();
    ctx.strokeStyle = 'rgba(42, 26, 13, 0.78)';
    ctx.lineWidth = 48 * s;
    ctx.stroke();

    // Warm ochre-sand road base
    tracePath();
    ctx.strokeStyle = '#c59d67';
    ctx.lineWidth = 40 * s;
    ctx.stroke();

    // Sunlit inner worn wheel track
    tracePath();
    ctx.strokeStyle = '#d9b884';
    ctx.lineWidth = 28 * s;
    ctx.stroke();

    // Subtle animated marching chevrons along road showing enemy invasion direction!
    ctx.strokeStyle = engine.waveInProgress ? 'rgba(220, 38, 38, 0.34)' : 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = Math.max(1.8, 2.5 * s);
    ctx.setLineDash([8 * s, 20 * s]);
    ctx.lineDashOffset = -nowSec * 28 * s;
    tracePath();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }

  private drawTowerSlots(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const padImg = this.atlas.get('build_pad');

    for (const slot of STAGE1_TOWER_SLOTS) {
      const sp = this.worldToScreen(slot.pos);
      const tower = engine.towers.get(slot.id);
      const isSelected = engine.selectedTowerSlotId === slot.id;

      // Range ring when selected!
      if (isSelected) {
        const range = tower ? TD_TOWERS[tower.kind].levels[tower.level - 1].range : 175;
        ctx.save();
        ctx.fillStyle = 'rgba(74, 222, 128, 0.11)';
        ctx.strokeStyle = 'rgba(134, 239, 172, 0.85)';
        ctx.lineWidth = Math.max(1.6, 2.2 * s);
        ctx.setLineDash([7 * s, 5 * s]);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, range * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Barracks rally flag + dashed connector
      if (tower && tower.kind === 'barracks') {
        const rp = this.worldToScreen(tower.rallyPos);
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = Math.max(1.3, 1.8 * s);
        ctx.setLineDash([5 * s, 5 * s]);
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(rp.x, rp.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Rally flag pin on road
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(1.2, 1.5 * s);
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, 11 * s, 6 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(rp.x, rp.y);
        ctx.lineTo(rp.x, rp.y - 16 * s);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(rp.x, rp.y - 16 * s);
        ctx.lineTo(rp.x + 11 * s, rp.y - 12 * s);
        ctx.lineTo(rp.x, rp.y - 8 * s);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (!tower) {
        ctx.save();
        if (padImg) {
          const dh = 46 * s;
          const dw = dh * (padImg.naturalWidth / padImg.naturalHeight);
          ctx.globalAlpha = isSelected ? 1 : 0.92;
          ctx.drawImage(padImg, sp.x - dw * 0.5, sp.y - dh * 0.55, dw, dh);
        } else {
          ctx.fillStyle = 'rgba(120, 82, 42, 0.85)';
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2 * s;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y, 24 * s, 16 * s, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (isSelected) {
          const pulse = 0.7 + Math.sin(nowSec * 7) * 0.25;
          ctx.strokeStyle = `rgba(253, 224, 71, ${pulse})`;
          ctx.lineWidth = 2.6 * s;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y, 29 * s, 19 * s, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.font = `900 ${Math.max(8.5, Math.round(9.5 * s))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.8;
        ctx.strokeText('🔨 建塔', sp.x, sp.y + 18 * s);
        ctx.fillStyle = '#fef3c7';
        ctx.fillText('🔨 建塔', sp.x, sp.y + 18 * s);
        ctx.restore();
      }
    }
  }

  private drawHeroPedestals(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    for (const ped of STAGE1_HERO_PEDESTALS) {
      const sp = this.worldToScreen(ped.pos);
      const anchorS = this.worldToScreen(ped.guardAnchor);
      const hero = engine.heroes.get(ped.id);
      const isSelected = engine.selectedPedestalId === ped.id;

      ctx.save();
      // Guard radius circle if selected or empty pedestal hovered
      if (isSelected) {
        const rad = hero ? TD_HEROES[hero.kind].guardRadius : 122;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.12)';
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.9)';
        ctx.lineWidth = Math.max(1.8, 2.4 * s);
        ctx.setLineDash([7 * s, 5 * s]);
        ctx.beginPath();
        ctx.arc(anchorS.x, anchorS.y, rad * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Golden imperial octagonal hero dais!
      const pulse = 0.72 + Math.sin(nowSec * 4.2) * 0.24;
      ctx.fillStyle = 'rgba(18, 12, 6, 0.45)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 5 * s, 30 * s, 19 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(sp.x, sp.y - 4 * s, 4 * s, sp.x, sp.y, 28 * s);
      grad.addColorStop(0, hero ? '#166534' : '#b45309');
      grad.addColorStop(0.65, hero ? '#14532d' : '#78350f');
      grad.addColorStop(1, '#3b1f0b');
      ctx.fillStyle = grad;
      ctx.strokeStyle = isSelected ? '#ffffff' : `rgba(250, 204, 21, ${hero ? 0.95 : pulse})`;
      ctx.lineWidth = Math.max(2, (isSelected ? 3.2 : 2.5) * s);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 26 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner gold ring
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
      ctx.lineWidth = Math.max(1, 1.4 * s);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 18 * s, 10.5 * s, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Connector line from pedestal to hero's road guard spot
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.setLineDash([4 * s, 4 * s]);
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(anchorS.x, anchorS.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Emblem & label
      ctx.font = `900 ${Math.max(9, Math.round(10 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      const lbl = hero ? `👑 ${TD_HEROES[hero.kind].name} Lv.${hero.level}` : `👑 ${ped.name}`;
      ctx.strokeText(lbl, sp.x, sp.y + 21 * s);
      ctx.fillStyle = hero ? '#86efac' : '#fde047';
      ctx.fillText(lbl, sp.x, sp.y + 21 * s);

      if (!hero) {
        ctx.font = `900 ${Math.max(11, Math.round(13 * s))}px system-ui, sans-serif`;
        ctx.fillStyle = '#fef08a';
        ctx.fillText('⚔', sp.x, sp.y);
      }
      ctx.restore();
    }
  }

  private drawGates(engine: TdEngine, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    // Enemy Entrance Gate (Top-Left)
    const ep = this.worldToScreen(ENEMY_SPAWN_POS);
    const eImg = this.atlas.get('enemy_camp');
    ctx.save();
    if (eImg) {
      const dh = 92 * s;
      const dw = dh * (eImg.naturalWidth / eImg.naturalHeight);
      ctx.drawImage(eImg, ep.x - dw * 0.48, ep.y - dh * 0.72, dw, dh);
    }
    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeText('👹 黃巾出兵口', ep.x + 8 * s, ep.y + 24 * s);
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('👹 黃巾出兵口', ep.x + 8 * s, ep.y + 24 * s);

    // Pulsing early-call wave indicator badge at enemy gate
    if (
      engine.status !== 'victory' &&
      engine.status !== 'defeat' &&
      engine.waveIndex < 7 &&
      (!engine.waveInProgress || engine.nextWaveCountdown > 0)
    ) {
      const pulse = 1 + Math.sin(nowSec * 6) * 0.08;
      ctx.save();
      ctx.translate(ep.x + 28 * s, ep.y - 44 * s);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#b91c1c';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.roundRect(-42 * s, -12 * s, 84 * s, 24 * s, 12 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = `900 ${Math.max(9, Math.round(10 * s))}px system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚔ 第 ${engine.waveIndex + 2} 波`, 0, 1);
      ctx.restore();
    }
    ctx.restore();

    // Shu Defended Fortress Gate (Bottom-Right — 10 Lives!)
    const gp = this.worldToScreen(SHU_GATE_POS);
    const sImg = this.atlas.get('shu_camp');
    ctx.save();
    if (engine.gateFlashTimer > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${engine.gateFlashTimer * 0.55})`;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 68 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    if (sImg) {
      const dh = 108 * s;
      const dw = dh * (sImg.naturalWidth / sImg.naturalHeight);
      ctx.drawImage(sImg, gp.x - dw * 0.55, gp.y - dh * 0.72, dw, dh);
    }

    // Clear Defense Line Life Counter Badge right over our Shu Fortress!
    const low = engine.lives <= 3;
    const badgeW = 98 * s;
    const badgeH = 22 * s;
    const bx = gp.x - 10 * s;
    const by = gp.y + 26 * s;
    ctx.fillStyle = low ? 'rgba(153, 27, 27, 0.94)' : 'rgba(20, 83, 45, 0.92)';
    ctx.strokeStyle = low ? '#fca5a5' : '#4ade80';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.roundRect(bx - badgeW * 0.5, by - badgeH * 0.5, badgeW, badgeH, 11 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.max(9.5, Math.round(10.5 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🏯 防線 ${engine.lives}/${TD_MAX_LIVES}`, bx, by + 0.5);
    ctx.restore();
  }

  private drawTower(t: TowerInstance, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const sp = this.worldToScreen(t.pos);
    const def = TD_TOWERS[t.kind];
    const img = this.atlas.get(def.spriteKey);

    ctx.save();
    // Contact shadow
    ctx.fillStyle = 'rgba(14, 10, 6, 0.42)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 8 * s, 28 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const recoil = t.fireAnim > 0 ? Math.sin(t.fireAnim * Math.PI) * 3.5 * s : 0;
    const lvScale = 1 + (t.level - 1) * 0.08;

    if (img) {
      const dh = (t.kind === 'catapult' ? 62 : 76) * lvScale * s;
      const dw = dh * (img.naturalWidth / img.naturalHeight);
      ctx.drawImage(img, sp.x - dw * 0.5, sp.y + 10 * s - dh * 0.82 - recoil, dw, dh);
    }

    // Animated blazing brazier flame on top of Fire Mage tower!
    if (t.kind === 'mage') {
      const flick = Math.sin(nowSec * 14 + t.pos.x) * 2.5 * s;
      const fy = sp.y - 36 * lvScale * s;
      const grad = ctx.createRadialGradient(sp.x, fy, 2 * s, sp.x, fy, 18 * s);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
      grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.72)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sp.x, fy + flick * 0.4, 18 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Level Stars & Tower Type Tag
    const stars = '★'.repeat(t.level);
    ctx.font = `900 ${Math.max(9, Math.round(10 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeText(`${def.icon}${stars}`, sp.x, sp.y + 19 * s);
    ctx.fillStyle = '#fde047';
    ctx.fillText(`${def.icon}${stars}`, sp.x, sp.y + 19 * s);

    ctx.restore();
  }

  private drawHero(h: HeroInstance, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const sp = this.worldToScreen(h.pos);
    const def = TD_HEROES[h.kind];

    ctx.save();
    if (!h.alive) {
      // Respawn countdown ghost ring at guard anchor
      const ap = this.worldToScreen(h.anchorPos);
      ctx.fillStyle = 'rgba(15, 12, 8, 0.75)';
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(ap.x, ap.y, 18 * s, 0, Math.PI * 2);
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

    // Golden Hero Aura Ring
    const pulse = 0.65 + Math.sin(nowSec * 5) * 0.2;
    ctx.strokeStyle = h.invulnTimer > 0 ? '#7dd3fc' : `rgba(250, 204, 21, ${pulse})`;
    ctx.lineWidth = Math.max(2, 2.6 * s);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 21 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Contact shadow
    ctx.fillStyle = 'rgba(12, 9, 5, 0.45)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 5 * s, 17 * s, 7.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sprite
    const img = this.atlas.get(def.spriteKey);
    const bob = Math.sin(nowSec * 7) * 1.6 * s;
    const lunge = h.attackAnim > 0 ? Math.sin(h.attackAnim * Math.PI) * 7 * s * (h.facingLeft ? -1 : 1) : 0;

    if (img) {
      const dh = 64 * s;
      const dw = dh * (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.translate(sp.x + lunge, sp.y + 5 * s + bob);
      if (h.facingLeft) ctx.scale(-1, 1);
      ctx.drawImage(img, -dw * 0.5, -dh * 0.88, dw, dh);
      ctx.restore();
    }

    // HP Bar + Hero Nameplate
    const bw = 42 * s;
    const bh = 5 * s;
    const by = sp.y - 48 * s;
    ctx.fillStyle = 'rgba(15, 10, 6, 0.88)';
    ctx.fillRect(sp.x - bw * 0.5 - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = h.invulnTimer > 0 ? '#38bdf8' : '#22c55e';
    ctx.fillRect(sp.x - bw * 0.5, by, bw * Math.max(0, h.hp / h.maxHp), bh);

    ctx.font = `900 ${Math.max(10, Math.round(11 * s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeText(`👑 ${def.name}`, sp.x, by - 8 * s);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(`👑 ${def.name}`, sp.x, by - 8 * s);
    ctx.restore();
  }

  private drawSoldier(sol: FriendlySoldier, nowSec: number): void {
    const ctx = this.ctx;
    const s = this.transform.scale;
    const sp = this.worldToScreen(sol.pos);
    const img = this.atlas.get(sol.kind as SpriteKey);

    ctx.save();
    ctx.fillStyle = 'rgba(12, 9, 5, 0.36)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 12 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle green friendly ring
    ctx.strokeStyle = sol.source === 'garrison' ? 'rgba(134, 239, 172, 0.7)' : 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 13 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    const lunge = sol.attackAnim > 0 ? Math.sin(sol.attackAnim * Math.PI) * 5 * s * (sol.facingLeft ? -1 : 1) : 0;
    const bob = Math.abs(Math.sin(nowSec * 9 + sol.id)) * 2 * s;
    if (img) {
      const dh = (sol.kind === 'cavalry' ? 46 : 40) * s;
      const dw = dh * (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.translate(sp.x + lunge, sp.y + 4 * s - bob);
      if (sol.facingLeft) ctx.scale(-1, 1);
      ctx.drawImage(img, -dw * 0.5, -dh * 0.88, dw, dh);
      ctx.restore();
    }

    if (sol.hp < sol.maxHp) {
      const bw = 26 * s;
      const bh = 3.6 * s;
      const by = sp.y - 34 * s;
      ctx.fillStyle = 'rgba(15, 10, 6, 0.82)';
      ctx.fillRect(sp.x - bw * 0.5, by, bw, bh);
      ctx.fillStyle = '#4ade80';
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
    // Boss crimson-gold ground ring
    if (def.isBoss) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 5 * s, 26 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(12, 9, 5, 0.4)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 4 * s, 14 * sc * s, 6.5 * sc * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const bob = e.stunTimer > 0 ? 0 : Math.abs(Math.sin(nowSec * 9 + e.id)) * 2.2 * s;
    const dh = (def.isBoss ? 58 : 42) * sc * s;
    if (img) {
      const dw = dh * (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.translate(sp.x, sp.y + 5 * s - bob);
      // Yellow turban sprites naturally face left; flip when marching right!
      if (!e.facingLeft) ctx.scale(-1, 1);
      ctx.drawImage(img, -dw * 0.5, -dh * 0.88, dw, dh);
      if (e.hitFlash > 0.3) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, -dh * 0.45, 13 * sc * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Status indicators (Burn / Stun / Slow)
    const headY = sp.y - dh * 0.88 - 4 * s;
    if (e.burnTimer > 0) {
      ctx.fillStyle = '#fb923c';
      ctx.font = `900 ${Math.max(10, Math.round(11 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('🔥', sp.x + 12 * s, headY);
    }
    if (e.stunTimer > 0) {
      ctx.fillStyle = '#fde047';
      ctx.font = `900 ${Math.max(10, Math.round(11 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('💫暈', sp.x, headY - 12 * s);
    }

    // Enemy Type Tag Badge (甲/疾/射/精/將/帥)
    if (def.tag) {
      const bx = sp.x + 11 * sc * s;
      const by = headY + 8 * s;
      ctx.fillStyle = def.isBoss ? '#991b1b' : e.armor >= 0.4 ? '#78350f' : '#3f2e1e';
      ctx.strokeStyle = def.isBoss ? '#fde047' : '#fbbf24';
      ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.arc(bx, by, 7.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.font = `900 ${Math.max(8, Math.round(9 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.tag, bx, by + 0.5);
    }

    // HP Bar
    const bw = (def.isBoss ? 54 : 28) * s;
    const bh = (def.isBoss ? 6 : 4) * s;
    ctx.fillStyle = 'rgba(15, 10, 6, 0.88)';
    ctx.fillRect(sp.x - bw * 0.5 - 1, headY - 1, bw + 2, bh + 2);
    ctx.fillStyle = def.isBoss ? '#f59e0b' : '#ef4444';
    ctx.fillRect(sp.x - bw * 0.5, headY, bw * Math.max(0, e.hp / e.maxHp), bh);

    if (def.isBoss) {
      ctx.font = `900 ${Math.max(10.5, Math.round(11.5 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.strokeText(`👹 ${def.name}`, sp.x, headY - 9 * s);
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(`👹 ${def.name}`, sp.x, headY - 9 * s);
    }
    ctx.restore();
  }

  private drawProjectiles(engine: TdEngine): void {
    const ctx = this.ctx;
    const s = this.transform.scale;

    for (const p of engine.projectiles) {
      const t = Math.min(1, p.progress);
      const lift = Math.sin(t * Math.PI) * p.arcHeight;
      const sp = this.worldToScreen({ x: p.pos.x, y: p.pos.y - lift });
      const ang = Math.atan2(p.targetPos.y - p.from.y, p.targetPos.x - p.from.x);

      ctx.save();
      if (p.kind === 'arrow' || p.kind === 'enemy_arrow') {
        ctx.translate(sp.x, sp.y);
        ctx.rotate(ang);
        ctx.strokeStyle = p.kind === 'enemy_arrow' ? '#fca5a5' : '#fef08a';
        ctx.lineWidth = Math.max(1.8, 2.4 * s);
        ctx.beginPath();
        ctx.moveTo(-8 * s, 0);
        ctx.lineTo(8 * s, 0);
        ctx.stroke();
      } else if (p.kind === 'fireball') {
        const grad = ctx.createRadialGradient(sp.x, sp.y, 1, sp.x, sp.y, 11 * s);
        grad.addColorStop(0, '#fef9c3');
        grad.addColorStop(0.45, '#f97316');
        grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 11 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'boulder') {
        ctx.fillStyle = '#78716c';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8 * s;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 7.5 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (p.burnDps > 0) {
          ctx.fillStyle = 'rgba(249, 115, 22, 0.7)';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 10 * s, 0, Math.PI * 2);
          ctx.fill();
        }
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
      const r = fx.radius * (0.35 + t * 0.72) * s;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (fx.kind === 'dragon_slash') {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = Math.max(3, 9 * (1 - t) * s);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, -Math.PI * 0.8, Math.PI * 0.45);
        ctx.stroke();
        ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r * 0.88, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'roar' || fx.kind === 'leak') {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = Math.max(2.5, 5 * (1 - t) * s);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'explosion' || fx.kind === 'fire_burst') {
        const g = ctx.createRadialGradient(sp.x, sp.y, 2, sp.x, sp.y, r);
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.55, fx.color);
        g.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'lightning') {
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = Math.max(2, 4 * s);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + t * 3;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x + Math.cos(a) * r, sp.y + Math.sin(a) * r);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = Math.max(2, 3.5 * s);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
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
      ctx.lineWidth = 3.2;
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
    const pulse = 0.7 + Math.sin(nowSec * 9) * 0.22;

    ctx.save();
    ctx.strokeStyle = engine.armedMode === 'reinforce' ? `rgba(74, 222, 128, ${pulse})` : `rgba(56, 189, 248, ${pulse})`;
    ctx.fillStyle = engine.armedMode === 'reinforce' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(14, 165, 233, 0.2)';
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 28 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
