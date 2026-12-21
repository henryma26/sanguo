import { Container, Graphics } from 'pixi.js';
import type { EnemyEntity } from '../simulation/types';

function hexNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

const INK = 0x0c0910;

/**
 * Rich 2.5D Bold-Ink Articulated PixiJS Enemy Renderer anchored strictly at foot (0, 0).
 * Features knee-bent running stride, fluttering yellow-turban headbands, layered pauldrons,
 * 4-legged galloping cavalry mounts, angled weapons, dust puffs, hit-flash white, and toppling death.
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
    this.bodyGfx.rotation = e.alive ? 0 : deathProgress * 1.48;

    const phase = e.walkPhase;
    const stride = e.alive ? Math.sin(phase) : 0;
    const liftA = e.alive ? Math.max(0, Math.cos(phase)) * 3.8 * s : 0;
    const liftB = e.alive ? Math.max(0, -Math.cos(phase)) * 3.8 * s : 0;
    const bob = e.alive ? Math.abs(Math.sin(phase)) * 2.4 * s : 0;
    const lean = e.alive ? 0.08 * Math.cos(phase) : 0;

    const flash = e.hitFlash > 0.01;
    const chilled = e.slowTimer > 0.05;
    const primary = flash ? 0xffffff : chilled ? 0x67e8f9 : hexNum(e.def.primaryColor);
    const secondary = flash ? 0xffffff : hexNum(e.def.secondaryColor);
    const accent = flash ? 0xffffff : hexNum(e.def.accentColor);
    const skin = flash ? 0xffffff : 0xf1c29b;
    const steel = flash ? 0xffffff : 0xdbeafe;

    // Ground contact shadow + running dust puffs
    const shRx = (e.def.weapon === 'cavalry' ? 20 : 12.5) * s;
    g.ellipse(0, 1.5, shRx, shRx * 0.34).fill({ color: 0x050308, alpha: 0.52 * alpha });
    if (e.alive && Math.abs(stride) > 0.72) {
      g.circle(-8 * s - Math.abs(stride) * 4 * s, -1.5 * s, 2.6 * s).fill({ color: 0xd6c7a9, alpha: 0.35 });
      g.circle(-13 * s, -3.5 * s, 1.8 * s).fill({ color: 0xd6c7a9, alpha: 0.22 });
    }

    const isCav = e.def.weapon === 'cavalry';
    const yOff = isCav ? -13 * s : 0;

    // 4-legged galloping warhorse for cavalry
    if (isCav) {
      const g1 = Math.sin(phase * 1.25) * 6.5 * s;
      const g2 = Math.cos(phase * 1.25) * 6.5 * s;
      const horseCoat = flash ? 0xffffff : 0x6b3e26;
      const horseDark = flash ? 0xffffff : 0x3b2113;

      // Flowing tail
      g.moveTo(-16 * s, -15 * s - bob)
        .lineTo(-24 * s, -10 * s - bob + Math.sin(phase * 2) * 2.5 * s)
        .stroke({ width: 3.2 * s, color: 0x1c1410 });

      // Far legs
      g.moveTo(-10 * s, -10 * s - bob).lineTo(-13 * s - g1, 0).stroke({ width: 3.4 * s, color: horseDark });
      g.moveTo(9 * s, -10 * s - bob).lineTo(12 * s + g2, 0).stroke({ width: 3.4 * s, color: horseDark });

      // Horse barrel & saddlecloth
      g.ellipse(0, -14 * s - bob, 16.5 * s, 8.2 * s)
        .fill({ color: horseCoat })
        .stroke({ width: 2.2 * s, color: INK });
      g.roundRect(-8 * s, -21 * s - bob, 14 * s, 9 * s, 3 * s)
        .fill({ color: secondary })
        .stroke({ width: 1.6 * s, color: INK });

      // Horse neck & head
      g.poly([10 * s, -15 * s - bob, 16 * s, -25 * s - bob, 23 * s, -22 * s - bob, 16 * s, -11 * s - bob])
        .fill({ color: horseCoat })
        .stroke({ width: 2.1 * s, color: INK });
      g.circle(18.5 * s, -22 * s - bob, 1.3 * s).fill({ color: INK });

      // Near legs
      g.moveTo(-8 * s, -10 * s - bob).lineTo(-6 * s + g2, 0.5).stroke({ width: 3.8 * s, color: horseCoat });
      g.moveTo(10 * s, -10 * s - bob).lineTo(14 * s - g1, 0.5).stroke({ width: 3.8 * s, color: horseCoat });
    } else {
      // Articulated knee-bent stride legs (far leg then near leg)
      const backHipX = -3.5 * s;
      const backFootX = -4.5 * s - stride * 7 * s;
      const backKneeX = (backHipX + backFootX) * 0.5 + 2.2 * s;
      const backKneeY = -5.5 * s - liftB * 0.5;
      g.moveTo(backHipX, -11 * s)
        .lineTo(backKneeX, backKneeY)
        .lineTo(backFootX, -liftB)
        .stroke({ width: 4.2 * s, color: 0x1c1917 });
      g.ellipse(backFootX + 1.5 * s, -liftB, 3.6 * s, 2.0 * s).fill({ color: INK });

      const frontHipX = 3.5 * s;
      const frontFootX = 4.5 * s + stride * 7 * s;
      const frontKneeX = (frontHipX + frontFootX) * 0.5 + 2.4 * s;
      const frontKneeY = -5.5 * s - liftA * 0.5;
      g.moveTo(frontHipX, -11 * s)
        .lineTo(frontKneeX, frontKneeY)
        .lineTo(frontFootX, -liftA)
        .stroke({ width: 4.4 * s, color: 0x292524 });
      g.ellipse(frontFootX + 1.6 * s, -liftA, 3.8 * s, 2.1 * s).fill({ color: INK });
    }

    // Boss trailing cape
    if (e.def.isBoss) {
      const flutter = Math.sin(phase * 1.6) * 3.5 * s;
      g.poly([
        -4 * s, -28 * s - bob + yOff,
        -18 * s - flutter, -5 * s - bob + yOff,
        -8 * s - flutter * 0.6, -3 * s - bob + yOff,
        4 * s, -22 * s - bob + yOff,
      ])
        .fill({ color: accent })
        .stroke({ width: 2 * s, color: INK });
    }

    // Layered armor torso + waist sash + pauldrons
    const tx = lean * 12 * s;
    g.poly([
      -9 * s + tx, -27 * s - bob + yOff,
      9 * s + tx, -27 * s - bob + yOff,
      10.5 * s + tx, -10 * s - bob + yOff,
      -10.5 * s + tx, -10 * s - bob + yOff,
    ])
      .fill({ color: primary })
      .stroke({ width: 2.3 * s, color: INK });
    // Chest armor highlight + belt sash
    g.roundRect(-7 * s + tx, -25 * s - bob + yOff, 14 * s, 8 * s, 3 * s).fill({ color: accent, alpha: 0.75 });
    g.roundRect(-10 * s + tx, -16 * s - bob + yOff, 20 * s, 4.2 * s, 1.5 * s)
      .fill({ color: secondary })
      .stroke({ width: 1.5 * s, color: INK });
    // Shoulder pauldrons
    g.ellipse(-9 * s + tx, -25 * s - bob + yOff, 4.5 * s, 3.8 * s)
      .fill({ color: accent })
      .stroke({ width: 1.8 * s, color: INK });
    g.ellipse(8.5 * s + tx, -25 * s - bob + yOff, 4.5 * s, 3.8 * s)
      .fill({ color: accent })
      .stroke({ width: 1.8 * s, color: INK });

    // Fluttering Yellow Turban headband ribbons behind head
    const ribWave = Math.sin(phase * 2.1) * 3.2 * s;
    g.poly([
      -8 * s + tx, -37 * s - bob + yOff,
      -19 * s + tx, -35 * s - bob + yOff + ribWave,
      -17 * s + tx, -31 * s - bob + yOff + ribWave,
      -7 * s + tx, -34 * s - bob + yOff,
    ])
      .fill({ color: secondary })
      .stroke({ width: 1.6 * s, color: INK });

    // Sculpted 3-head ratio face
    g.circle(tx, -34.5 * s - bob + yOff, 8.8 * s)
      .fill({ color: skin })
      .stroke({ width: 2.3 * s, color: INK });

    // Yellow Turban wrap (or Boss Daoist golden crown)
    if (e.def.isBoss) {
      g.poly([
        -9.5 * s + tx, -38 * s - bob + yOff,
        -6 * s + tx, -48 * s - bob + yOff,
        0 + tx, -44 * s - bob + yOff,
        6 * s + tx, -48 * s - bob + yOff,
        9.5 * s + tx, -38 * s - bob + yOff,
      ])
        .fill({ color: secondary })
        .stroke({ width: 2 * s, color: INK });
    } else {
      g.roundRect(-9.5 * s + tx, -43.5 * s - bob + yOff, 19 * s, 7 * s, 3.5 * s)
        .fill({ color: secondary })
        .stroke({ width: 2.1 * s, color: INK });
      g.lineTo(-9 * s + tx, -40 * s - bob + yOff);
    }

    // Angry slanted brows & eyes
    g.moveTo(0.5 * s + tx, -36 * s - bob + yOff).lineTo(5.8 * s + tx, -34.8 * s - bob + yOff).stroke({ width: 1.7 * s, color: INK });
    g.circle(3.8 * s + tx, -33.2 * s - bob + yOff, 1.5 * s).fill({ color: INK });
    g.circle(-2.2 * s + tx, -33.2 * s - bob + yOff, 1.3 * s).fill({ color: INK });

    // Weapon & Front Arm
    const swing = stride * 4.5 * s;
    const handX = 7 * s + tx + swing * 0.4;
    const handY = -18 * s - bob + yOff;

    if (e.def.weapon === 'shield') {
      // Heavy iron-rimmed tower shield + short spear
      g.moveTo(handX, handY).lineTo(handX + 14 * s, handY - 12 * s).stroke({ width: 2.5 * s, color: 0x451a03 });
      g.poly([handX + 13 * s, handY - 15 * s, handX + 19 * s, handY - 16 * s, handX + 15 * s, handY - 10 * s])
        .fill({ color: steel })
        .stroke({ width: 1.4 * s, color: INK });
      g.roundRect(4 * s + tx, -27 * s - bob + yOff, 11.5 * s, 18 * s, 3.5 * s)
        .fill({ color: accent })
        .stroke({ width: 2.4 * s, color: INK });
      g.circle(9.8 * s + tx, -18 * s - bob + yOff, 2.6 * s)
        .fill({ color: secondary })
        .stroke({ width: 1.4 * s, color: INK });
    } else if (e.def.weapon === 'greataxe') {
      g.moveTo(handX - 5 * s, handY + 7 * s).lineTo(handX + 13 * s, handY - 22 * s).stroke({ width: 3.2 * s, color: 0x451a03 });
      g.poly([
        handX + 10 * s, handY - 22 * s,
        handX + 21 * s, handY - 26 * s,
        handX + 22 * s, handY - 12 * s,
        handX + 11 * s, handY - 14 * s,
      ])
        .fill({ color: steel })
        .stroke({ width: 2.2 * s, color: INK });
    } else if (e.def.weapon === 'staff') {
      g.moveTo(handX, handY + 12 * s).lineTo(handX + 5 * s, handY - 28 * s).stroke({ width: 3 * s, color: 0x713f12 });
      g.circle(handX + 5 * s, handY - 30 * s, 6.2 * s).fill({ color: 0xfacc15, alpha: 0.35 });
      g.circle(handX + 5 * s, handY - 30 * s, 4 * s)
        .fill({ color: 0xfef08a })
        .stroke({ width: 1.8 * s, color: INK });
    } else {
      // Forward angled Halberd / Spear (matches v3.13 silhouette!)
      g.moveTo(handX - 14 * s, handY + 5 * s).lineTo(handX + 19 * s, handY - 9 * s).stroke({ width: 2.6 * s, color: 0x57534e });
      g.poly([
        handX + 16 * s, handY - 11.5 * s,
        handX + 25 * s, handY - 11.5 * s,
        handX + 18 * s, handY - 6 * s,
      ])
        .fill({ color: steel })
        .stroke({ width: 1.6 * s, color: INK });
    }

    // Crisp HP bar & Armor-Break indicator
    const hpG = this.hpGfx;
    hpG.clear();
    if (e.alive && (e.hp < e.maxHp || e.def.isBoss)) {
      const barW = (e.def.isBoss ? 44 : 26) * s;
      const barH = e.def.isBoss ? 5.5 : 4;
      const barY = -50 * s + yOff;
      const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
      hpG.roundRect(-barW / 2 - 1, barY - 1, barW + 2, barH + 2, 2).fill({ color: 0x09070d, alpha: 0.92 });
      hpG
        .roundRect(-barW / 2, barY, barW * ratio, barH, 1.5)
        .fill({ color: e.def.isBoss ? 0xf97316 : 0xef4444 });
    }
  }

  public dispose(): void {
    this.view.destroy({ children: true });
  }
}
