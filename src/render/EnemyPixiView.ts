import { ColorMatrixFilter, Container, Graphics, Sprite } from 'pixi.js';
import type { LoadedCutoutAtlas } from '../core/ResourceManager';
import type { EnemyEntity } from '../simulation/types';

/**
 * Commercial Hand-Painted PixiJS Enemy Renderer (anchored strictly at foot (0, 0)):
 * - Renders 2x Retina cel-painted enemy sprites from `yellow_turban_enemies.json` atlas
 * - Drives lively 60 FPS stride hop, elastic squash-and-stretch, rhythmic marching sway,
 *   cavalry gallop rock, kicking cobblestone dust puffs, grounded AO shadow, hit-flash white,
 *   chill tint, recoil knockback, and dramatic toppling death collapse!
 */
export class EnemyPixiView {
  public readonly view = new Container();
  private readonly shadowGfx = new Graphics();
  private readonly spriteWrap = new Container();
  private readonly sprite = new Sprite();
  private readonly hpGfx = new Graphics();
  private readonly hitFilter = new ColorMatrixFilter();

  private boundArchetypeId = '';

  constructor(private readonly atlas: LoadedCutoutAtlas | null) {
    this.hitFilter.brightness(2.8, false);
    this.spriteWrap.addChild(this.sprite);
    this.view.addChild(this.shadowGfx, this.spriteWrap, this.hpGfx);
  }

  public sync(e: EnemyEntity): void {
    this.view.position.set(e.pos.x, e.pos.y);
    this.view.zIndex = Math.round(e.pos.y);

    // Bind sprite texture from atlas once per enemy
    if (this.boundArchetypeId !== e.archetypeId && this.atlas) {
      this.boundArchetypeId = e.archetypeId;
      const tex = this.atlas.frames.get(e.archetypeId);
      const piv = this.atlas.pivots.get(e.archetypeId) ?? { x: 0.5, y: 0.94 };
      if (tex) {
        this.sprite.texture = tex;
        this.sprite.anchor.set(piv.x, piv.y);
      }
    }

    const isCav = e.def.weapon === 'cavalry';
    const isBoss = e.def.isBoss;
    const baseScale = (isBoss ? 0.5 : isCav ? 0.46 : 0.44) * e.def.scale;
    const phase = e.walkPhase;
    const deathProgress = e.alive ? 0 : Math.min(1, 1 - e.deathTimer / 0.55);
    const alpha = e.alive ? 1 : Math.max(0, 1 - deathProgress * 1.15);

    // Energetic 60 FPS stride bounce, squash & stretch, and forward run lean
    const sinP = e.alive ? Math.sin(phase) : 0;
    const absSin = Math.abs(sinP);
    const hopY = e.alive ? absSin * (isCav ? 5.2 : 3.4) : 0;
    const squashX = e.alive ? 1 + (0.5 - absSin) * 0.065 : 1 + deathProgress * 0.1;
    const squashY = e.alive ? 1 + (absSin - 0.5) * 0.075 : 1 - deathProgress * 0.12;
    const runTilt = e.alive
      ? (isCav ? Math.sin(phase * 1.15) * 0.11 : sinP * 0.065) + (e.hitFlash > 0.01 ? -0.18 : 0.03)
      : deathProgress * 1.48;

    this.spriteWrap.alpha = alpha;
    this.spriteWrap.position.set(e.hitFlash > 0.01 ? -e.facing * 2.5 : 0, -hopY);
    this.spriteWrap.scale.set(e.facing * baseScale * squashX, baseScale * squashY);
    this.spriteWrap.rotation = runTilt * e.facing;

    // Hit flash white / chill tint / warm firelit canyon color harmony
    if (e.hitFlash > 0.01) {
      if (!this.sprite.filters || this.sprite.filters.length === 0) {
        this.sprite.filters = [this.hitFilter];
      }
      this.sprite.tint = 0xffffff;
    } else {
      if (this.sprite.filters && this.sprite.filters.length > 0) {
        this.sprite.filters = [];
      }
      if (e.slowTimer > 0.05) {
        this.sprite.tint = 0x93c5fd;
      } else {
        // Warm dusk torchlight color grading to unify enemies seamlessly with the canyon road
        this.sprite.tint = 0xfef4e4;
      }
    }

    // Grounded double-layer AO shadow + kicking road dust puffs
    const sg = this.shadowGfx;
    sg.clear();
    const shScale = 1 - hopY * 0.025;
    const shRx = (isCav ? 24 : isBoss ? 22 : 16) * e.def.scale * shScale;
    sg.ellipse(0, 2, shRx * 1.18, shRx * 0.42).fill({ color: 0x050308, alpha: 0.28 * alpha });
    sg.ellipse(0, 1.5, shRx * 0.85, shRx * 0.3).fill({ color: 0x040206, alpha: 0.54 * alpha });

    // Boss menacing ground aura ring
    if (isBoss && e.alive) {
      sg.ellipse(0, 1.5, shRx * 1.25, shRx * 0.46).stroke({
        width: 1.8,
        color: e.archetypeId === 'boss_zhangjiao' ? 0xfacc15 : 0xa855f7,
        alpha: 0.55 + 0.25 * Math.sin(phase * 1.4),
      });
    }

    // Kicking road dust puffs on footstrike
    if (e.alive && absSin > 0.72) {
      const dx = -e.facing * (9 + absSin * 5);
      sg.circle(dx, -1.5, isCav ? 3.8 : 2.5).fill({ color: 0xd6c7a9, alpha: 0.34 });
      sg.circle(dx - e.facing * 5, -3.5, isCav ? 2.6 : 1.7).fill({ color: 0xd6c7a9, alpha: 0.2 });
    }

    // Crisp HP bar floating cleanly above head
    const hpG = this.hpGfx;
    hpG.clear();
    if (e.alive && (e.hp < e.maxHp || isBoss)) {
      const barW = (isBoss ? 48 : 30) * e.def.scale;
      const barH = isBoss ? 5.5 : 4.2;
      const barY = -(isBoss ? 78 : isCav ? 68 : 58) * e.def.scale - hopY;
      const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
      hpG.roundRect(-barW / 2 - 1, barY - 1, barW + 2, barH + 2, 2.2).fill({ color: 0x09070d, alpha: 0.92 });
      hpG
        .roundRect(-barW / 2, barY, barW * ratio, barH, 1.5)
        .fill({ color: isBoss ? 0xf97316 : e.slowTimer > 0.05 ? 0x38bdf8 : 0xef4444 });
    }
  }

  public dispose(): void {
    this.view.destroy({ children: true });
  }
}
