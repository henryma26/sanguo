import { Container, Graphics } from 'pixi.js';
import type { EnemyEntity } from '../simulation/types';

function hexNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

const INK = 0x0c0910;

/**
 * Bold-ink 3-head Kingdom-Rush-style articulated PixiJS Enemy view anchored at foot (0, 0).
 * Supports smooth walk cycle, weapon silhouette, hit-flash white, slow tint, death fall, and crisp HP bar.
 */
export class EnemyPixiView {
  public readonly view = new Container();
  private readonly bodyGfx = new Graphics();
  private readonly hpGfx = new Graphics();

  constructor() {
    this.view.addChild(this.bodyGfx, this.hpGfx);
  }

  public sync(e: EnemyEntity): void {
    this.view.position.set(e.pos.x, e.pos.y);
    this.view.zIndex = Math.round(e.pos.y);

    const g = this.bodyGfx;
    g.clear();

    const s = e.def.scale;
    const facing = e.facing;
    const deathProgress = e.alive ? 0 : Math.min(1, 1 - e.deathTimer / 0.55);
    const alpha = e.alive ? 1 : Math.max(0, 1 - deathProgress * 1.15);

    this.bodyGfx.alpha = alpha;
    this.bodyGfx.scale.set(facing, 1);
    this.bodyGfx.rotation = e.alive ? 0 : deathProgress * 1.45;

    const stride = e.alive ? Math.sin(e.walkPhase) : 0;
    const bob = e.alive ? Math.abs(Math.cos(e.walkPhase)) * 2.8 * s : 0;

    const flash = e.hitFlash > 0.01;
    const chilled = e.slowTimer > 0.05;
    const primary = flash ? 0xffffff : chilled ? 0x67e8f9 : hexNum(e.def.primaryColor);
    const secondary = flash ? 0xffffff : hexNum(e.def.secondaryColor);
    const accent = flash ? 0xffffff : hexNum(e.def.accentColor);
    const skin = flash ? 0xffffff : 0xf1c29b;

    // Ground shadow
    g.ellipse(0, 2, 16 * s, 6 * s).fill({ color: 0x050308, alpha: 0.48 * alpha });

    // Mount for cavalry
    if (e.def.weapon === 'cavalry') {
      const gallop = Math.sin(e.walkPhase * 1.2) * 4 * s;
      // Back legs
      g.moveTo(-10 * s, -12 * s)
        .lineTo(-14 * s + gallop, 0)
        .stroke({ width: 4 * s, color: 0x3b2316 });
      g.moveTo(8 * s, -12 * s)
        .lineTo(12 * s - gallop, 0)
        .stroke({ width: 4 * s, color: 0x3b2316 });
      // Horse torso
      g.ellipse(0, -16 * s - bob, 19 * s, 10 * s)
        .fill({ color: flash ? 0xffffff : 0x6b3e26 })
        .stroke({ width: 2.4 * s, color: INK });
      // Horse head
      g.ellipse(17 * s, -24 * s - bob, 7.5 * s, 5.5 * s)
        .fill({ color: flash ? 0xffffff : 0x7c4a2e })
        .stroke({ width: 2.2 * s, color: INK });
    }

    const yOff = e.def.weapon === 'cavalry' ? -15 * s : 0;

    // Legs (planted/striding)
    if (e.def.weapon !== 'cavalry') {
      g.moveTo(-5 * s, -12 * s)
        .lineTo(-6 * s - stride * 6 * s, 0)
        .stroke({ width: 4.5 * s, color: INK });
      g.moveTo(5 * s, -12 * s)
        .lineTo(6 * s + stride * 6 * s, 0)
        .stroke({ width: 4.5 * s, color: INK });
    }

    // Torso / armor
    g.roundRect(-11 * s, -30 * s - bob + yOff, 22 * s, 20 * s, 6 * s)
      .fill({ color: primary })
      .stroke({ width: 2.6 * s, color: INK });
    // Sash / breastplate
    g.roundRect(-9 * s, -22 * s - bob + yOff, 18 * s, 5 * s, 2 * s).fill({ color: accent });

    // Head (3-head compact TD ratio)
    g.circle(0, -39 * s - bob + yOff, 10.5 * s)
      .fill({ color: skin })
      .stroke({ width: 2.6 * s, color: INK });

    // Yellow Turban wrap or Boss crown
    g.roundRect(-11.5 * s, -50 * s - bob + yOff, 23 * s, 9 * s, 4 * s)
      .fill({ color: secondary })
      .stroke({ width: 2.4 * s, color: INK });

    // Fierce eyes
    g.circle(3 * s, -39 * s - bob + yOff, 1.8 * s).fill({ color: INK });
    g.circle(-3 * s, -39 * s - bob + yOff, 1.5 * s).fill({ color: INK });

    // Weapon silhouette
    const armSwing = stride * 4 * s;
    if (e.def.weapon === 'shield') {
      g.roundRect(6 * s, -29 * s - bob + yOff, 11 * s, 18 * s, 3 * s)
        .fill({ color: accent })
        .stroke({ width: 2.5 * s, color: INK });
    } else if (e.def.weapon === 'greataxe') {
      g.moveTo(6 * s, -16 * s - bob + yOff)
        .lineTo(18 * s + armSwing, -44 * s - bob + yOff)
        .stroke({ width: 3.4 * s, color: 0x451a03 });
      g.circle(19 * s + armSwing, -43 * s - bob + yOff, 7.5 * s)
        .fill({ color: 0xd1d5db })
        .stroke({ width: 2.4 * s, color: INK });
    } else if (e.def.weapon === 'staff') {
      g.moveTo(10 * s, -6 * s - bob + yOff)
        .lineTo(14 * s, -50 * s - bob + yOff)
        .stroke({ width: 3 * s, color: 0x713f12 });
      g.circle(14 * s, -52 * s - bob + yOff, 5.5 * s)
        .fill({ color: 0xfacc15 })
        .stroke({ width: 2 * s, color: INK });
    } else {
      // Spear / blade
      g.moveTo(4 * s, -20 * s - bob + yOff)
        .lineTo(24 * s + armSwing, -34 * s - bob + yOff)
        .stroke({ width: 2.8 * s, color: 0x57534e });
      g.circle(25 * s + armSwing, -35 * s - bob + yOff, 3 * s).fill({ color: 0xe5e7eb });
    }

    // HP Bar
    const hpG = this.hpGfx;
    hpG.clear();
    if (e.alive && (e.hp < e.maxHp || e.def.isBoss)) {
      const barW = (e.def.isBoss ? 46 : 30) * s;
      const barH = e.def.isBoss ? 6 : 4.5;
      const barY = (-58 * s) + yOff;
      const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
      hpG.roundRect(-barW / 2 - 1, barY - 1, barW + 2, barH + 2, 2).fill({ color: 0x09070d, alpha: 0.9 });
      hpG
        .roundRect(-barW / 2, barY, barW * ratio, barH, 1.5)
        .fill({ color: e.def.isBoss ? 0xf97316 : 0xef4444 });
    }
  }

  public dispose(): void {
    this.view.destroy({ children: true });
  }
}
