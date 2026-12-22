import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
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

interface FlyingCoin {
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  elapsed: number;
  duration: number;
}

interface EffectInstance {
  type: SkillDef['vfx']['type'];
  from: Vec2;
  to: Vec2;
  chainPoints?: Vec2[];
  facing: 1 | -1;
  empowered: boolean;
  primaryColor: number;
  secondaryColor: number;
  size: number;
  elapsed: number;
  duration: number;
  sprite?: Sprite;
}

interface FloatingTextItem {
  text: Text;
  x: number;
  y: number;
  vy: number;
  isCrit: boolean;
  life: number;
  maxLife: number;
}

/**
 * Commercial Pooled PixiJS VFX System:
 * - Multi-layered glowing slash smears & 3rd-hit whirlwind shockwaves
 * - Sky-to-ground empowered lightning pillars & jagged chains
 * - Blazing phoenix arrow bursts & 18-arrow golden rain
 * - Elastic bouncy crit numbers & flying gold coins arcing into HUD gold counter
 */
export class VfxSystem {
  public readonly view = new Container();
  private readonly fxGfx = new Graphics();
  private readonly spriteLayer = new Container();
  private readonly textLayer = new Container();
  private dragonTexture: Texture | null = null;
  private arrowTexture: Texture | null = null;
  private spearTexture: Texture | null = null;
  private dragonSpearTexture: Texture | null = null;
  private roarTexture: Texture | null = null;
  private swordsTexture: Texture | null = null;

  private readonly effects: EffectInstance[] = [];
  private readonly particles: Particle[] = [];
  private readonly coins: FlyingCoin[] = [];
  private readonly activeTexts: FloatingTextItem[] = [];

  private readonly particlePool: ObjectPool<Particle>;
  private readonly textPool: ObjectPool<FloatingTextItem>;

  constructor() {
    this.view.addChild(this.fxGfx, this.spriteLayer, this.textLayer);

    this.particlePool = new ObjectPool<Particle>(
      () => ({ x: 0, y: 0, vx: 0, vy: 0, gravity: 0, size: 3, color: 0xffffff, life: 0, maxLife: 0.4 }),
      (p) => {
        p.life = 0;
      },
      96,
      500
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
        return { text, x: 0, y: 0, vy: -48, isCrit: false, life: 0, maxLife: 0.65 };
      },
      (item) => {
        item.text.visible = false;
        item.life = 0;
      },
      20,
      110
    );
  }

  public setDragonTexture(tex: Texture): void {
    this.dragonTexture = tex;
  }

  public setArrowTexture(tex: Texture): void {
    this.arrowTexture = tex;
  }

  public setUltimateTextures(spear: Texture, roar: Texture, swords: Texture, dragonSpear?: Texture): void {
    this.spearTexture = spear;
    this.roarTexture = roar;
    this.swordsTexture = swords;
    if (dragonSpear) this.dragonSpearTexture = dragonSpear;
  }

  public spawnSkillVfx(
    skill: SkillDef,
    from: Vec2,
    to: Vec2,
    facing: 1 | -1,
    chainPoints?: Vec2[],
    empowered = false
  ): void {
    const primary = hexToNum(skill.vfx.primaryColor);
    const secondary = hexToNum(skill.vfx.secondaryColor);

    let sprite: Sprite | undefined;
    if (skill.vfx.type === 'dragon_wave' && this.dragonTexture) {
      sprite = new Sprite(this.dragonTexture);
      sprite.anchor.set(0.52, 0.56);
      sprite.blendMode = 'add';
      sprite.position.set(from.x, from.y - 18);
      sprite.scale.set(facing * 0.25, 0.25);
      this.spriteLayer.addChild(sprite);
    } else if (skill.vfx.type === 'giant_arrow' && this.arrowTexture) {
      sprite = new Sprite(this.arrowTexture);
      sprite.anchor.set(0.86, 0.5);
      sprite.blendMode = 'add';
      sprite.position.set(from.x, from.y - 16);
      sprite.rotation = Math.atan2(to.y - from.y, to.x - from.x);
      sprite.scale.set(0.24, 0.2);
      this.spriteLayer.addChild(sprite);
    } else if (skill.vfx.type === 'storm_spear' && this.spearTexture) {
      sprite = new Sprite(this.spearTexture);
      sprite.anchor.set(0.5, 0.5);
      sprite.blendMode = 'add';
      sprite.position.set(from.x, from.y - 18);
      sprite.rotation = Math.atan2(to.y - from.y, to.x - from.x);
      sprite.scale.set(0.28, 0.28);
      this.spriteLayer.addChild(sprite);
    } else if (skill.vfx.type === 'dragon_spear' && this.dragonSpearTexture) {
      sprite = new Sprite(this.dragonSpearTexture);
      sprite.anchor.set(0.62, 0.5);
      sprite.blendMode = 'add';
      sprite.position.set(from.x, from.y - 18);
      sprite.rotation = Math.atan2(to.y - from.y, to.x - from.x);
      sprite.scale.set(0.32, 0.32);
      this.spriteLayer.addChild(sprite);
    } else if (skill.vfx.type === 'roar_wave' && this.roarTexture) {
      sprite = new Sprite(this.roarTexture);
      sprite.anchor.set(0.5, 0.5);
      sprite.blendMode = 'add';
      sprite.position.set(to.x, to.y - 18);
      sprite.scale.set(0.2, 0.2);
      this.spriteLayer.addChild(sprite);
    } else if (skill.vfx.type === 'imperial_swords' && this.swordsTexture) {
      sprite = new Sprite(this.swordsTexture);
      sprite.anchor.set(0.5, 0.86);
      sprite.blendMode = 'add';
      sprite.position.set(to.x, to.y + 8);
      sprite.scale.set(0.32, 0.32);
      this.spriteLayer.addChild(sprite);
    }

    this.effects.push({
      type: skill.vfx.type,
      from: { ...from },
      to: { ...to },
      chainPoints: chainPoints ? chainPoints.map((p) => ({ ...p })) : undefined,
      facing,
      empowered,
      primaryColor: primary,
      secondaryColor: secondary,
      size: skill.vfx.size * (empowered ? 1.42 : 1.0),
      elapsed: 0,
      duration: skill.vfx.duration * (empowered ? 1.25 : 1.0),
      sprite,
    });

    const count = Math.round(skill.vfx.particleCount * (empowered ? 1.8 : 1.0));
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = (55 + Math.random() * 155) * (empowered ? 1.25 : 1);
      p.x = to.x + (Math.random() - 0.5) * 18;
      p.y = to.y + (Math.random() - 0.5) * 18;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 42;
      p.gravity = 230;
      p.size = (2.4 + Math.random() * 3.6) * skill.vfx.size;
      p.color = i % 3 === 0 ? 0xffffff : i % 2 === 0 ? primary : secondary;
      p.maxLife = 0.28 + Math.random() * 0.34;
      p.life = p.maxLife;
      this.particles.push(p);
    }
  }

  public spawnBurst(pos: Vec2, colorHex: string, count = 12): void {
    const color = hexToNum(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 120;
      p.x = pos.x;
      p.y = pos.y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 45;
      p.gravity = 260;
      p.size = 2.4 + Math.random() * 3.2;
      p.color = i % 3 === 0 ? 0xfef08a : color;
      p.maxLife = 0.32 + Math.random() * 0.25;
      p.life = p.maxLife;
      this.particles.push(p);
    }
  }

  public spawnFlyingCoins(from: Vec2, to: Vec2, count = 3): void {
    for (let i = 0; i < count; i++) {
      const midX = (from.x + to.x) * 0.5 + (Math.random() - 0.5) * 120;
      const midY = Math.min(from.y, to.y) - 60 - Math.random() * 55;
      this.coins.push({
        sx: from.x + (Math.random() - 0.5) * 16,
        sy: from.y + (Math.random() - 0.5) * 12,
        cx: midX,
        cy: midY,
        tx: to.x,
        ty: to.y,
        elapsed: -i * 0.055,
        duration: 0.58 + Math.random() * 0.14,
      });
    }
  }

  public spawnDamageNumber(pos: Vec2, amount: number, isCrit: boolean, colorHex: string): void {
    const item = this.textPool.acquire();
    item.text.text = isCrit ? `💥${amount}` : `${amount}`;
    item.text.style.fontSize = isCrit ? 22 : 14.5;
    item.text.style.fill = isCrit ? 0xfef08a : hexToNum(colorHex);
    item.text.style.stroke = { color: isCrit ? 0x7f1d1d : 0x0c0910, width: isCrit ? 5 : 3.8 };
    item.x = pos.x + (Math.random() - 0.5) * 20;
    item.y = pos.y;
    item.vy = isCrit ? -78 : -50;
    item.isCrit = isCrit;
    item.maxLife = isCrit ? 0.85 : 0.6;
    item.life = item.maxLife;
    item.text.position.set(item.x, item.y);
    item.text.alpha = 1;
    item.text.scale.set(isCrit ? 1.55 : 1.0);
    item.text.visible = true;
    this.activeTexts.push(item);
  }

  public update(dt: number): void {
    this.fxGfx.clear();

    // 1. Active skill VFX
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.elapsed += dt;
      if (fx.elapsed >= fx.duration) {
        if (fx.sprite) {
          this.spriteLayer.removeChild(fx.sprite);
          fx.sprite.destroy();
        }
        this.effects.splice(i, 1);
        continue;
      }
      const t = fx.elapsed / fx.duration;
      const alpha = 1 - t;
      this.drawEffect(fx, t, alpha);
    }

    // 2. Pooled particles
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
      this.fxGfx.circle(p.x, p.y, p.size * a).fill({ color: p.color, alpha: a * 0.92 });
    }

    // 3. Flying kill gold coins arcing to HUD gold counter
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.elapsed += dt;
      if (c.elapsed < 0) continue;
      if (c.elapsed >= c.duration) {
        this.coins.splice(i, 1);
        continue;
      }
      const u = c.elapsed / c.duration;
      const ease = u * u * (3 - 2 * u);
      const inv = 1 - ease;
      const x = inv * inv * c.sx + 2 * inv * ease * c.cx + ease * ease * c.tx;
      const y = inv * inv * c.sy + 2 * inv * ease * c.cy + ease * ease * c.ty;
      const spinW = 2.2 + 3.2 * Math.abs(Math.cos(c.elapsed * 22));
      this.fxGfx.ellipse(x, y, spinW, 5.2).fill({ color: 0xfacc15, alpha: 0.95 }).stroke({ width: 1.3, color: 0x78350f });
      this.fxGfx.circle(x - 0.8, y - 1.2, 1.4).fill({ color: 0xfef9c3 });
    }

    // 4. Elastic floating damage text
    for (let i = this.activeTexts.length - 1; i >= 0; i--) {
      const item = this.activeTexts[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.activeTexts.splice(i, 1);
        this.textPool.release(item);
        continue;
      }
      item.y += item.vy * dt;
      item.vy *= 0.92;
      const age = 1 - item.life / item.maxLife;
      const sc = item.isCrit ? 1.05 + Math.max(0, 0.55 * (1 - age * 3.5)) : 1.0;
      item.text.position.set(item.x, item.y);
      item.text.scale.set(sc);
      item.text.alpha = Math.min(1, (item.life / item.maxLife) * 1.7);
    }
  }

  private drawEffect(fx: EffectInstance, t: number, alpha: number): void {
    const g = this.fxGfx;
    switch (fx.type) {
      case 'slash_arc': {
        const radius = (44 + t * 28) * fx.size;
        const sweep = fx.empowered ? 2.15 : 1.15;
        const startAng = fx.facing > 0 ? -sweep : Math.PI - sweep;
        const endAng = fx.facing > 0 ? sweep * 0.92 : Math.PI + sweep * 0.92;
        // Wide luminous blade smear
        g.arc(fx.from.x, fx.from.y, radius, startAng, endAng)
          .stroke({ width: (fx.empowered ? 20 : 14) * (1 - t * 0.55), color: fx.primaryColor, alpha: alpha * 0.72 });
        g.arc(fx.from.x, fx.from.y, radius * 0.92, startAng + 0.12, endAng - 0.08)
          .stroke({ width: (fx.empowered ? 10 : 6.5) * (1 - t * 0.45), color: fx.secondaryColor, alpha: alpha * 0.95 });
        g.arc(fx.from.x, fx.from.y, radius * 0.86, startAng + 0.2, endAng - 0.14)
          .stroke({ width: 3.2, color: 0xffffff, alpha });
        if (fx.empowered) {
          // 3rd-hit Green Dragon shockwave ring!
          const sr = (26 + t * 76) * fx.size;
          g.ellipse(fx.to.x, fx.to.y + 12, sr, sr * 0.44).stroke({ width: 5 * alpha, color: fx.primaryColor, alpha: alpha * 0.9 });
          g.ellipse(fx.to.x, fx.to.y + 12, sr * 0.72, sr * 0.32).fill({ color: fx.secondaryColor, alpha: alpha * 0.22 });
        }
        break;
      }
      case 'dragon_wave': {
        // Fast punchy surge out of Guan Yu with smooth ease-out settle on the enemy crowd
        const rush = 1 - Math.pow(1 - Math.min(1, t * 1.45), 3);
        const curX = fx.from.x + (fx.to.x - fx.from.x) * rush;
        const curY = fx.from.y + (fx.to.y - fx.from.y) * rush;
        const dx = fx.to.x - fx.from.x;
        const dy = fx.to.y - fx.from.y;
        const travelAng = Math.atan2(dy, dx);
        const faceSign = dx >= 0 ? 1 : -1;

        // 1. Expanding elliptical ground shockwave + golden dragon rune ring
        const groundR = (38 + rush * 118) * (fx.size * 0.72);
        const ringAlpha = Math.max(0, 1 - Math.max(0, t - 0.1) / 0.9);
        g.ellipse(fx.to.x, fx.to.y + 10, groundR, groundR * 0.44)
          .fill({ color: fx.primaryColor, alpha: ringAlpha * 0.22 })
          .stroke({ width: 10 * ringAlpha, color: fx.primaryColor, alpha: ringAlpha * 0.88 });
        g.ellipse(fx.to.x, fx.to.y + 10, groundR * 0.8, groundR * 0.35).stroke({
          width: 4.5 * ringAlpha,
          color: 0xfef08a,
          alpha: ringAlpha * 0.92,
        });
        g.ellipse(fx.to.x, fx.to.y + 10, groundR * 0.56, groundR * 0.24).stroke({
          width: 2.5 * ringAlpha,
          color: 0xffffff,
          alpha: ringAlpha * 0.85,
        });

        // 2. Radial dragon-crack / qi burst lines exploding outward on impact
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2 + 0.22;
          const inner = (16 + t * 52) * (fx.size * 0.7);
          const outer = (48 + t * 110) * (fx.size * 0.78);
          g.moveTo(fx.to.x + Math.cos(ang) * inner, fx.to.y + 8 + Math.sin(ang) * inner * 0.44)
            .lineTo(fx.to.x + Math.cos(ang) * outer, fx.to.y + 8 + Math.sin(ang) * outer * 0.44)
            .stroke({
              width: (k % 2 === 0 ? 4.5 : 2.8) * ringAlpha,
              color: k % 2 === 0 ? 0xfef08a : fx.secondaryColor,
              alpha: ringAlpha * 0.9,
            });
        }

        // 3. Blazing white-gold detonation flash core (first 26% of animation)
        if (t < 0.26) {
          const ft = 1 - t / 0.26;
          g.circle(curX, curY - 12, 82 * ft * (fx.size * 0.65)).fill({ color: 0xfef08a, alpha: ft * 0.55 });
          g.circle(curX, curY - 12, 46 * ft * (fx.size * 0.65)).fill({ color: 0xffffff, alpha: ft * 0.92 });
        }

        // 4. Sweeping triple crescent qi blade waves slicing through the crowd
        const arcR = (48 + rush * 86) * (fx.size * 0.7);
        const sweepStart = travelAng - 1.35;
        const sweepEnd = travelAng + 1.35;
        g.arc(curX, curY - 12, arcR * 1.12, sweepStart, sweepEnd).stroke({
          width: 20 * alpha,
          color: fx.primaryColor,
          alpha: alpha * 0.72,
        });
        g.arc(curX, curY - 12, arcR * 0.96, sweepStart + 0.14, sweepEnd - 0.14).stroke({
          width: 10 * alpha,
          color: 0xfef08a,
          alpha: alpha * 0.94,
        });
        g.arc(curX, curY - 12, arcR * 0.86, sweepStart + 0.28, sweepEnd - 0.28).stroke({
          width: 4.2 * alpha,
          color: 0xffffff,
          alpha,
        });

        // 5. Roaring Hand-Painted Azure Dragon Spirit Sprite (additive glow, zero black edge)
        if (fx.sprite) {
          const popScale = t < 0.18 ? 0.2 + (t / 0.18) * 0.34 : 0.54 + (t - 0.18) * 0.22;
          const sc = popScale * (fx.size * 0.72);
          const fadeOut = t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) / 0.38);
          fx.sprite.position.set(curX, curY - 26 - Math.sin(Math.min(1, t * 1.2) * Math.PI) * 18);
          fx.sprite.scale.set(faceSign * sc, sc);
          fx.sprite.rotation = Math.max(-0.35, Math.min(0.35, Math.sin(travelAng) * 0.25)) * faceSign;
          fx.sprite.alpha = Math.min(1, t * 8) * fadeOut;
        }
        break;
      }
      case 'lightning_bolt': {
        const pts = fx.chainPoints && fx.chainPoints.length >= 2 ? fx.chainPoints : [fx.from, fx.to];
        // Empowered 3rd-hit / Ultimate vertical Sky-to-Ground Thunder Pillar!
        if (fx.empowered) {
          const tx = fx.to.x;
          const ty = fx.to.y;
          const colW = (28 * (1 - t * 0.65)) * fx.size;
          g.rect(tx - colW * 0.5, ty - 280, colW, 290).fill({ color: fx.primaryColor, alpha: alpha * 0.45 });
          g.rect(tx - colW * 0.2, ty - 280, colW * 0.4, 290).fill({ color: 0xffffff, alpha: alpha * 0.9 });
          g.ellipse(tx, ty + 14, (36 + t * 60) * fx.size, (16 + t * 26) * fx.size).stroke({
            width: 5 * alpha,
            color: fx.secondaryColor,
            alpha,
          });
        }
        for (let s = 0; s < pts.length - 1; s++) {
          const a = pts[s];
          const b = pts[s + 1];
          const midX = (a.x + b.x) * 0.5 + (Math.random() - 0.5) * 28;
          const midY = (a.y + b.y) * 0.5 + (Math.random() - 0.5) * 28;
          g.moveTo(a.x, a.y)
            .lineTo(midX, midY)
            .lineTo(b.x, b.y)
            .stroke({ width: 8.5 * fx.size * alpha, color: fx.primaryColor, alpha: alpha * 0.78 });
          g.moveTo(a.x, a.y)
            .lineTo(midX, midY)
            .lineTo(b.x, b.y)
            .stroke({ width: 3.2 * fx.size, color: 0xffffff, alpha });
          g.circle(b.x, b.y, 14 * fx.size * alpha).fill({ color: fx.secondaryColor, alpha: alpha * 0.6 });
        }
        break;
      }
      case 'arrow_rain': {
        const rad = 82 * fx.size;
        g.ellipse(fx.to.x, fx.to.y, rad, rad * 0.46)
          .fill({ color: fx.primaryColor, alpha: alpha * 0.16 })
          .stroke({ width: 3.5 * alpha, color: fx.secondaryColor, alpha: alpha * 0.85 });
        for (let k = 0; k < 18; k++) {
          const ox = Math.sin(k * 2.35) * rad * 0.82;
          const oy = Math.cos(k * 1.9) * rad * 0.36;
          const drop = (1 - t) * 175 + (k % 4) * 22;
          const ax = fx.to.x + ox;
          const ay = fx.to.y + oy - drop;
          g.moveTo(ax - 12, ay - 30)
            .lineTo(ax, ay)
            .stroke({ width: 3.2, color: k % 2 === 0 ? fx.secondaryColor : fx.primaryColor, alpha: alpha * 0.96 });
          if (t > 0.35) {
            g.circle(fx.to.x + ox, fx.to.y + oy, 6 * alpha).fill({ color: 0xfef08a, alpha: alpha * 0.65 });
          }
        }
        break;
      }
      case 'giant_arrow': {
        const dx = fx.to.x - fx.from.x;
        const dy = fx.to.y - fx.from.y;
        const travelAng = Math.atan2(dy, dx);
        const flyT = Math.min(1, t / 0.3);
        const easeFly = 1 - Math.pow(1 - flyT, 2.2);
        const tipX = fx.from.x + dx * easeFly;
        const tipY = fx.from.y + dy * easeFly;

        // 1. Sleek blazing golden lance beam stretching from bow straight through target
        const beamFade = t < 0.28 ? 1 : Math.max(0, 1 - (t - 0.28) / 0.72);
        g.moveTo(fx.from.x, fx.from.y)
          .lineTo(tipX, tipY)
          .stroke({ width: 11 * beamFade, color: fx.primaryColor, alpha: beamFade * 0.42 });
        g.moveTo(fx.from.x, fx.from.y)
          .lineTo(tipX, tipY)
          .stroke({ width: 5 * beamFade, color: fx.secondaryColor, alpha: beamFade * 0.85 });
        g.moveTo(fx.from.x, fx.from.y)
          .lineTo(tipX, tipY)
          .stroke({ width: 2.2 * beamFade, color: 0xffffff, alpha: beamFade });

        // 2. Crisp solar impact burst (t >= 0.22)
        if (t >= 0.22) {
          const impT = Math.min(1, (t - 0.22) / 0.78);
          const impA = 1 - impT;
          const r = (16 + impT * 58) * fx.size;
          g.circle(fx.to.x, fx.to.y, r).fill({ color: fx.primaryColor, alpha: impA * 0.24 });
          g.circle(fx.to.x, fx.to.y, r * 0.9).stroke({ width: 4.5 * impA, color: fx.secondaryColor, alpha: impA * 0.9 });
          g.circle(fx.to.x, fx.to.y, r * 0.65).stroke({ width: 2.5 * impA, color: 0xffffff, alpha: impA });
          if (impT < 0.35) {
            const ft = 1 - impT / 0.35;
            g.circle(fx.to.x, fx.to.y, 44 * ft).fill({ color: 0xfef08a, alpha: ft * 0.65 });
            g.circle(fx.to.x, fx.to.y, 22 * ft).fill({ color: 0xffffff, alpha: ft * 0.95 });
          }
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2 + travelAng;
            const len = (18 + impT * 54) * (k % 2 === 0 ? 1.15 : 0.7);
            g.moveTo(fx.to.x, fx.to.y)
              .lineTo(fx.to.x + Math.cos(ang) * len, fx.to.y + Math.sin(ang) * len)
              .stroke({ width: (k % 2 === 0 ? 3 : 1.8) * impA, color: k % 2 === 0 ? 0xffffff : 0xfef08a, alpha: impA });
          }
        }

        // 3. Sleek hand-painted additive golden light arrow sprite
        if (fx.sprite) {
          const dist = Math.hypot(dx, dy);
          const scX = Math.max(0.18, Math.min(0.32, dist / 900)) * fx.size;
          const scY = 0.2 * fx.size;
          fx.sprite.position.set(tipX, tipY);
          fx.sprite.rotation = travelAng;
          fx.sprite.scale.set(scX, scY * (1 - Math.max(0, t - 0.35) * 0.5));
          fx.sprite.alpha = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
        }
        break;
      }
      case 'storm_spear': {
        const rush = 1 - Math.pow(1 - Math.min(1, t * 1.45), 2.6);
        const cx = fx.from.x + (fx.to.x - fx.from.x) * rush;
        const cy = fx.from.y + (fx.to.y - fx.from.y) * rush;
        const ang = Math.atan2(fx.to.y - fx.from.y, fx.to.x - fx.from.x);
        const r = (36 + rush * 86) * (fx.size * 0.68);
        g.ellipse(fx.to.x, fx.to.y + 8, r, r * 0.44).stroke({ width: 7 * alpha, color: fx.primaryColor, alpha: alpha * 0.86 });
        g.ellipse(fx.to.x, fx.to.y + 8, r * 0.72, r * 0.32).stroke({ width: 3 * alpha, color: 0xffffff, alpha });
        if (fx.sprite) {
          const sc = (0.28 + rush * 0.22) * (fx.size * 0.72);
          fx.sprite.position.set(cx, cy - 16);
          fx.sprite.rotation = ang;
          fx.sprite.scale.set(sc, sc);
          fx.sprite.alpha = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
        }
        break;
      }
      case 'dragon_spear': {
        const rush = 1 - Math.pow(1 - Math.min(1, t * 1.6), 2.8);
        const cx = fx.from.x + (fx.to.x - fx.from.x) * rush;
        const cy = fx.from.y + (fx.to.y - fx.from.y) * rush;
        const ang = Math.atan2(fx.to.y - fx.from.y, fx.to.x - fx.from.x);
        const r = (42 + rush * 96) * (fx.size * 0.7);
        g.ellipse(fx.to.x, fx.to.y + 8, r, r * 0.42).stroke({ width: 7.5 * alpha, color: fx.secondaryColor, alpha: alpha * 0.85 });
        g.ellipse(fx.to.x, fx.to.y + 8, r * 0.68, r * 0.28).stroke({ width: 3.5 * alpha, color: 0xffffff, alpha });
        if (fx.sprite) {
          const sc = (0.3 + rush * 0.26) * (fx.size * 0.74);
          fx.sprite.position.set(cx, cy - 18);
          fx.sprite.rotation = ang;
          fx.sprite.scale.set(sc, sc);
          fx.sprite.alpha = t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) / 0.38);
        }
        break;
      }
      case 'roar_wave': {
        const ringR = (28 + t * 135) * (fx.size * 0.72);
        g.ellipse(fx.to.x, fx.to.y + 10, ringR, ringR * 0.46)
          .fill({ color: fx.primaryColor, alpha: alpha * 0.2 })
          .stroke({ width: 10 * alpha, color: fx.primaryColor, alpha: alpha * 0.92 });
        g.ellipse(fx.to.x, fx.to.y + 10, ringR * 0.74, ringR * 0.34).stroke({
          width: 4.5 * alpha,
          color: fx.secondaryColor,
          alpha,
        });
        if (fx.sprite) {
          const sc = (0.18 + Math.min(1, t * 2.2) * 0.24) * (fx.size * 0.72);
          fx.sprite.position.set(fx.to.x, fx.to.y - 22 - t * 14);
          fx.sprite.scale.set(sc, sc);
          fx.sprite.alpha = Math.min(1, t * 6) * (t < 0.58 ? 1 : Math.max(0, 1 - (t - 0.58) / 0.42));
        }
        break;
      }
      case 'imperial_swords': {
        const rad = (48 + t * 110) * (fx.size * 0.68);
        g.ellipse(fx.to.x, fx.to.y + 10, rad, rad * 0.42)
          .fill({ color: fx.primaryColor, alpha: alpha * 0.16 })
          .stroke({ width: 6 * alpha, color: fx.primaryColor, alpha: alpha * 0.88 });
        g.ellipse(fx.to.x, fx.to.y + 10, rad * 0.68, rad * 0.28).stroke({
          width: 3 * alpha,
          color: fx.secondaryColor,
          alpha: alpha * 0.92,
        });
        if (fx.sprite) {
          const drop = Math.max(0, 1 - t * 3.0) * 65;
          const sc = 0.34 * (fx.size * 0.72);
          fx.sprite.position.set(fx.to.x, fx.to.y + 10 - drop);
          fx.sprite.scale.set(sc, sc);
          fx.sprite.alpha = Math.min(1, t * 6) * (t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35));
        }
        break;
      }
      case 'meteor_burst':
      case 'shockwave': {
        const r = (24 + t * 92) * fx.size;
        g.ellipse(fx.to.x, fx.to.y, r, r * 0.5).fill({ color: fx.primaryColor, alpha: alpha * 0.26 });
        g.ellipse(fx.to.x, fx.to.y, r, r * 0.5).stroke({ width: 6.5 * alpha, color: fx.secondaryColor, alpha: alpha * 0.92 });
        break;
      }
      case 'arrow_trail':
      default: {
        g.moveTo(fx.from.x, fx.from.y)
          .lineTo(fx.to.x, fx.to.y)
          .stroke({ width: (fx.empowered ? 5.5 : 3) * fx.size, color: fx.primaryColor, alpha });
        g.circle(fx.to.x, fx.to.y, (fx.empowered ? 18 : 8) * fx.size * alpha).fill({
          color: fx.secondaryColor,
          alpha: alpha * 0.85,
        });
        if (fx.empowered) {
          const br = (16 + t * 44) * fx.size;
          g.circle(fx.to.x, fx.to.y, br).stroke({ width: 4.5 * alpha, color: 0xf97316, alpha });
        }
        break;
      }
    }
  }

  public dispose(): void {
    this.effects.length = 0;
    this.particles.length = 0;
    this.coins.length = 0;
    this.activeTexts.length = 0;
    this.particlePool.clear();
    this.textPool.clear();
    this.view.destroy({ children: true });
  }
}
