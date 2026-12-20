import { Container, Graphics, Text } from 'pixi.js';
import { ObjectPool } from '../../core/ObjectPool';
import type { SkillDef, Vec2 } from '../../schemas';

function hexToNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
}

interface EffectInstance {
  type: SkillDef['vfx']['type'];
  from: Vec2;
  to: Vec2;
  chainPoints?: Vec2[];
  facing: 1 | -1;
  primaryColor: number;
  secondaryColor: number;
  size: number;
  elapsed: number;
  duration: number;
}

interface FloatingTextItem {
  text: Text;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
}

/**
 * Data-driven PixiJS VFX System using ObjectPools for particles & floating combat text.
 * Supports slash arcs, arrow trails, chain lightning, dragon waves, arrow rain, shockwaves, & meteors.
 */
export class VfxSystem {
  public readonly view = new Container();
  private readonly fxGfx = new Graphics();
  private readonly textLayer = new Container();

  private readonly effects: EffectInstance[] = [];
  private readonly particles: Particle[] = [];
  private readonly activeTexts: FloatingTextItem[] = [];

  private readonly particlePool: ObjectPool<Particle>;
  private readonly textPool: ObjectPool<FloatingTextItem>;

  constructor() {
    this.view.addChild(this.fxGfx, this.textLayer);

    this.particlePool = new ObjectPool<Particle>(
      () => ({ x: 0, y: 0, vx: 0, vy: 0, gravity: 0, size: 3, color: 0xffffff, life: 0, maxLife: 0.4 }),
      (p) => {
        p.life = 0;
      },
      64,
      400
    );

    this.textPool = new ObjectPool<FloatingTextItem>(
      () => {
        const text = new Text({
          text: '',
          style: {
            fontFamily: 'system-ui, -apple-system, "PingFang HK", sans-serif',
            fontSize: 16,
            fontWeight: '900',
            fill: 0xffffff,
            stroke: { color: 0x0c0910, width: 4 },
          },
        });
        text.anchor.set(0.5, 0.5);
        text.visible = false;
        this.textLayer.addChild(text);
        return { text, x: 0, y: 0, vy: -42, life: 0, maxLife: 0.65 };
      },
      (item) => {
        item.text.visible = false;
        item.life = 0;
      },
      16,
      96
    );
  }

  public spawnSkillVfx(
    skill: SkillDef,
    from: Vec2,
    to: Vec2,
    facing: 1 | -1,
    chainPoints?: Vec2[]
  ): void {
    const primary = hexToNum(skill.vfx.primaryColor);
    const secondary = hexToNum(skill.vfx.secondaryColor);

    this.effects.push({
      type: skill.vfx.type,
      from: { ...from },
      to: { ...to },
      chainPoints: chainPoints ? chainPoints.map((p) => ({ ...p })) : undefined,
      facing,
      primaryColor: primary,
      secondaryColor: secondary,
      size: skill.vfx.size,
      elapsed: 0,
      duration: skill.vfx.duration,
    });

    const count = skill.vfx.particleCount;
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      p.x = to.x + (Math.random() - 0.5) * 18;
      p.y = to.y + (Math.random() - 0.5) * 18;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 35;
      p.gravity = 220;
      p.size = (2.5 + Math.random() * 3.5) * skill.vfx.size;
      p.color = i % 2 === 0 ? primary : secondary;
      p.maxLife = 0.25 + Math.random() * 0.3;
      p.life = p.maxLife;
      this.particles.push(p);
    }
  }

  public spawnBurst(pos: Vec2, colorHex: string, count = 10): void {
    const color = hexToNum(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = 35 + Math.random() * 110;
      p.x = pos.x;
      p.y = pos.y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 40;
      p.gravity = 260;
      p.size = 2.5 + Math.random() * 3;
      p.color = color;
      p.maxLife = 0.3 + Math.random() * 0.25;
      p.life = p.maxLife;
      this.particles.push(p);
    }
  }

  public spawnDamageNumber(pos: Vec2, amount: number, isCrit: boolean, colorHex: string): void {
    const item = this.textPool.acquire();
    item.text.text = isCrit ? `${amount}!` : `${amount}`;
    item.text.style.fontSize = isCrit ? 21 : 15;
    item.text.style.fill = hexToNum(colorHex);
    item.x = pos.x + (Math.random() - 0.5) * 18;
    item.y = pos.y;
    item.vy = isCrit ? -68 : -48;
    item.maxLife = isCrit ? 0.78 : 0.6;
    item.life = item.maxLife;
    item.text.position.set(item.x, item.y);
    item.text.alpha = 1;
    item.text.scale.set(isCrit ? 1.2 : 1);
    item.text.visible = true;
    this.activeTexts.push(item);
  }

  public update(dt: number): void {
    this.fxGfx.clear();

    // Update & render active skill VFX
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.elapsed += dt;
      if (fx.elapsed >= fx.duration) {
        this.effects.splice(i, 1);
        continue;
      }
      const t = fx.elapsed / fx.duration;
      const alpha = 1 - t;
      this.drawEffect(fx, t, alpha);
    }

    // Update & render pooled particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        this.particlePool.release(p);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = Math.max(0, p.life / p.maxLife);
      this.fxGfx.circle(p.x, p.y, p.size * a).fill({ color: p.color, alpha: a * 0.9 });
    }

    // Update pooled floating text
    for (let i = this.activeTexts.length - 1; i >= 0; i--) {
      const item = this.activeTexts[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.activeTexts.splice(i, 1);
        this.textPool.release(item);
        continue;
      }
      item.y += item.vy * dt;
      item.vy *= 0.94;
      const ratio = item.life / item.maxLife;
      item.text.position.set(item.x, item.y);
      item.text.alpha = Math.min(1, ratio * 1.6);
    }
  }

  private drawEffect(fx: EffectInstance, t: number, alpha: number): void {
    const g = this.fxGfx;
    switch (fx.type) {
      case 'slash_arc': {
        const radius = (42 + t * 24) * fx.size;
        const startAng = fx.facing > 0 ? -1.15 : Math.PI - 1.15;
        const endAng = fx.facing > 0 ? 0.95 : Math.PI + 0.95;
        g.arc(fx.from.x, fx.from.y, radius, startAng, endAng)
          .stroke({ width: (12 * (1 - t * 0.6)) * fx.size, color: fx.primaryColor, alpha: alpha * 0.85 });
        g.arc(fx.from.x, fx.from.y, radius * 0.9, startAng + 0.15, endAng - 0.1)
          .stroke({ width: (5 * (1 - t * 0.5)) * fx.size, color: fx.secondaryColor, alpha });
        break;
      }
      case 'dragon_wave': {
        const curX = fx.from.x + (fx.to.x - fx.from.x) * Math.min(1, t * 1.4);
        const curY = fx.from.y + (fx.to.y - fx.from.y) * Math.min(1, t * 1.4);
        const r = (36 + t * 52) * fx.size;
        g.circle(curX, curY, r).stroke({ width: 8 * alpha, color: fx.primaryColor, alpha: alpha * 0.9 });
        g.circle(curX, curY, r * 0.72).fill({ color: fx.secondaryColor, alpha: alpha * 0.28 });
        break;
      }
      case 'lightning_bolt': {
        const pts = fx.chainPoints && fx.chainPoints.length >= 2 ? fx.chainPoints : [fx.from, fx.to];
        for (let s = 0; s < pts.length - 1; s++) {
          const a = pts[s];
          const b = pts[s + 1];
          const midX = (a.x + b.x) * 0.5 + (Math.random() - 0.5) * 26;
          const midY = (a.y + b.y) * 0.5 + (Math.random() - 0.5) * 26;
          g.moveTo(a.x, a.y)
            .lineTo(midX, midY)
            .lineTo(b.x, b.y)
            .stroke({ width: 7 * fx.size * alpha, color: fx.primaryColor, alpha: alpha * 0.75 });
          g.moveTo(a.x, a.y)
            .lineTo(midX, midY)
            .lineTo(b.x, b.y)
            .stroke({ width: 2.8 * fx.size, color: fx.secondaryColor, alpha });
          g.circle(b.x, b.y, 12 * fx.size * alpha).fill({ color: fx.secondaryColor, alpha: alpha * 0.55 });
        }
        break;
      }
      case 'arrow_rain': {
        const rad = 85 * fx.size;
        g.ellipse(fx.to.x, fx.to.y, rad, rad * 0.45).stroke({
          width: 3,
          color: fx.primaryColor,
          alpha: alpha * 0.75,
        });
        for (let k = 0; k < 10; k++) {
          const ox = Math.sin(k * 2.1) * rad * 0.78;
          const oy = Math.cos(k * 1.7) * rad * 0.34;
          const drop = (1 - t) * 140 + (k % 3) * 18;
          const ax = fx.to.x + ox;
          const ay = fx.to.y + oy - drop;
          g.moveTo(ax - 10, ay - 26)
            .lineTo(ax, ay)
            .stroke({ width: 2.8, color: fx.secondaryColor, alpha: alpha * 0.95 });
        }
        break;
      }
      case 'meteor_burst':
      case 'shockwave': {
        const r = (22 + t * 88) * fx.size;
        g.ellipse(fx.to.x, fx.to.y, r, r * 0.52).fill({ color: fx.primaryColor, alpha: alpha * 0.25 });
        g.ellipse(fx.to.x, fx.to.y, r, r * 0.52).stroke({
          width: 6 * alpha,
          color: fx.secondaryColor,
          alpha: alpha * 0.9,
        });
        break;
      }
      case 'arrow_trail':
      default: {
        g.moveTo(fx.from.x, fx.from.y)
          .lineTo(fx.to.x, fx.to.y)
          .stroke({ width: 3 * fx.size, color: fx.primaryColor, alpha });
        g.circle(fx.to.x, fx.to.y, 8 * fx.size * alpha).fill({ color: fx.secondaryColor, alpha });
        break;
      }
    }
  }

  public dispose(): void {
    this.effects.length = 0;
    this.particles.length = 0;
    this.activeTexts.length = 0;
    this.particlePool.clear();
    this.textPool.clear();
    this.view.destroy({ children: true });
  }
}
