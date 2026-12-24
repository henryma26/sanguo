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
const DEATH_DURATION = 0.95;

export class EnemyPixiView {
  public readonly view = new Container();
  private readonly shadowGfx = new Graphics();
  private readonly spriteWrap = new Container();
  private readonly sprite = new Sprite();
  private readonly burnGfx = new Graphics();
  private readonly burnFlameA = new Sprite();
  private readonly burnFlameB = new Sprite();
  private readonly flameFrames: import('pixi.js').Texture[] = [];
  private readonly hpGfx = new Graphics();
  private readonly hitFilter = new ColorMatrixFilter();

  private boundArchetypeId = '';
  private boundFrameKey = '';
  private burnClock = Math.random() * 10;

  constructor(private readonly atlas: LoadedCutoutAtlas | null, flameFrames: import('pixi.js').Texture[] = []) {
    this.hitFilter.resolution = 'inherit';
    this.hitFilter.brightness(2.8, false);
    this.flameFrames = flameFrames;
    this.spriteWrap.addChild(this.sprite);
    for (const fl of [this.burnFlameA, this.burnFlameB]) {
      fl.anchor.set(0.5, 0.88);
      fl.blendMode = 'add';
      fl.visible = false;
      if (flameFrames.length > 0) fl.texture = flameFrames[0];
    }
    this.view.addChild(this.shadowGfx, this.spriteWrap, this.burnGfx, this.burnFlameA, this.burnFlameB, this.hpGfx);
  }

  public sync(e: EnemyEntity, envTint = 0xe8e4dc): void {
    this.view.position.set(e.pos.x, e.pos.y);
    this.view.zIndex = Math.round(e.pos.y);

    const isCav = e.def.weapon === 'cavalry';
    const isBoss = e.def.isBoss;
    const baseScale = (isBoss ? 0.52 : isCav ? 0.48 : 0.46) * e.def.scale;
    const phase = e.walkPhase;
    // Sync 4-frame cycle speed cleanly to world movement speed (no gliding, no manic flicker)
    const stridePhase = phase * (isCav ? 2.6 : 2.3);
    const normCycle = (((stridePhase / (Math.PI * 2)) % 1) + 1) % 1;
    const frameIdx = Math.floor(normCycle * 4);

    // Bind sprite texture from multi-frame atlas (falls back to single-frame key cleanly)
    if (this.atlas && (e.alive || this.boundArchetypeId !== e.archetypeId)) {
      const candidateKey = `${e.archetypeId}_${frameIdx}`;
      const frameKey = this.atlas.frames.has(candidateKey) ? candidateKey : e.archetypeId;
      if (this.boundFrameKey !== frameKey) {
        this.boundArchetypeId = e.archetypeId;
        this.boundFrameKey = frameKey;
        const tex = this.atlas.frames.get(frameKey);
        const piv = this.atlas.pivots.get(frameKey) ?? { x: 0.5, y: 0.94 };
        if (tex) {
          this.sprite.texture = tex;
          this.sprite.anchor.set(piv.x, piv.y);
        }
      }
    }

    const deathDur = e.blastDuration ?? DEATH_DURATION;
    const deathProgress = e.alive ? 0 : Math.min(1, 1 - e.deathTimer / deathDur);

    // Death staging: normal collapse OR dramatic powder-keg parabolic launch & tumble
    const isBlast = !e.alive && Boolean(e.blastLaunch);
    const airT = isBlast ? Math.min(1, deathProgress / 0.58) : 0;
    const fallT = Math.min(1, deathProgress / 0.34);
    const landT = isBlast
      ? Math.min(1, Math.max(0, (deathProgress - 0.58) / 0.14))
      : Math.min(1, Math.max(0, (deathProgress - 0.34) / 0.14));
    const fadeT = isBlast
      ? Math.min(1, Math.max(0, (deathProgress - 0.72) / 0.28))
      : Math.min(1, Math.max(0, (deathProgress - 0.58) / 0.42));
    const alpha = e.alive ? 1 : 1 - fadeT;
    const landBounce = Math.sin(landT * Math.PI);

    const isStunned = e.alive && e.stunTimer > 0.05;
    // Subtle grounded weight transfer complementing the true 4-frame leg stride (frozen when stunned)
    const sinP = e.alive && !isStunned ? Math.sin(stridePhase) : 0;
    const absSin = Math.abs(sinP);
    const hopY = e.alive && !isStunned
      ? absSin * (isCav ? 2.8 : 1.4)
      : isBlast
        ? Math.sin(airT * Math.PI) * 62
        : 0;
    const squashX = e.alive ? 1 + (0.5 - absSin) * 0.028 : 1 + landBounce * (isBlast ? 0.28 : 0.16);
    const squashY = e.alive ? 1 + (absSin - 0.5) * 0.032 : 1 - landBounce * (isBlast ? 0.32 : 0.2);
    const runTilt = e.alive
      ? isStunned
        ? Math.sin(e.stunTimer * 14) * 0.05
        : (isCav ? sinP * 0.045 : sinP * 0.024) + (e.hitFlash > 0.01 ? -0.18 : 0.02)
      : isBlast
        ? airT * Math.PI * 1.95
        : fallT * fallT * 1.52;

    this.spriteWrap.alpha = alpha;
    this.spriteWrap.position.set(e.hitFlash > 0.01 ? -e.facing * 2.5 : 0, -hopY + (e.alive ? 0 : fadeT * 4));
    this.spriteWrap.scale.set(e.facing * baseScale * squashX, baseScale * squashY);
    this.spriteWrap.rotation = runTilt * e.facing;

    // Hit flash white / chill tint / stun gold-tint / dynamic canyon & brazier environmental tint
    if (e.hitFlash > 0.01) {
      if (!this.sprite.filters || this.sprite.filters.length === 0) {
        this.sprite.filters = [this.hitFilter];
      }
      this.sprite.tint = 0xffffff;
    } else {
      if (this.sprite.filters && this.sprite.filters.length > 0) {
        this.sprite.filters = [];
      }
      if (isStunned) {
        this.sprite.tint = 0xfef3c7;
      } else if (e.burnTimer && e.burnTimer > 0.05) {
        const flicker = Math.sin(this.burnClock * 24) > 0;
        this.sprite.tint = flicker ? 0xff7b39 : 0xffb347;
      } else if (e.slowTimer > 0.05) {
        this.sprite.tint = 0x8cc0f4;
      } else {
        this.sprite.tint = envTint;
      }
    }

    // Grounded double-layer twilight AO + tight Contact Shadow
    const sg = this.shadowGfx;
    sg.clear();
    const shScale = 1 - hopY * 0.025;
    const shRx = (isCav ? 25 : isBoss ? 23 : 17) * e.def.scale * shScale;
    sg.ellipse(0, 2.2, shRx * 1.24, shRx * 0.44).fill({ color: 0x050912, alpha: 0.34 * alpha });
    sg.ellipse(0, 1.5, shRx * 0.86, shRx * 0.3).fill({ color: 0x03050a, alpha: 0.68 * alpha });

    // Boss menacing ground aura ring
    if (isBoss && e.alive) {
      sg.ellipse(0, 1.5, shRx * 1.25, shRx * 0.46).stroke({
        width: 1.8,
        color: e.archetypeId === 'boss_zhangjiao' ? 0xfacc15 : 0xa855f7,
        alpha: 0.55 + 0.25 * Math.sin(phase * 1.4),
      });
    }

    // Kicking road dust puffs on footstrike
    if (e.alive && !isStunned && absSin > 0.72) {
      const dx = -e.facing * (9 + absSin * 5);
      sg.circle(dx, -1.5, isCav ? 3.8 : 2.5).fill({ color: 0xd6c7a9, alpha: 0.34 });
      sg.circle(dx - e.facing * 5, -3.5, isCav ? 2.6 : 1.7).fill({ color: 0xd6c7a9, alpha: 0.2 });
    }

    // Partial hand-painted firelight flames & rising embers on ignited enemies
    const bg = this.burnGfx;
    bg.clear();
    const isBurning = e.alive && (e.burnTimer ?? 0) > 0.05;
    if (isBurning) {
      this.burnClock += 1 / 60;
      const bt = this.burnClock;
      const sc = e.def.scale * (isBoss ? 1.25 : 1);
      // Warm soft firelight aura around burning body
      bg.ellipse(0, -18 * sc, 15 * sc, 21 * sc).fill({ color: 0xf97316, alpha: 0.14 + 0.06 * Math.sin(bt * 16) });
      // Two partial frame-by-frame animated flame patches on shoulder & lower armor
      if (this.flameFrames.length > 0) {
        const idxA = Math.floor(bt * 15) % this.flameFrames.length;
        const idxB = (Math.floor(bt * 14) + 4) % this.flameFrames.length;
        this.burnFlameA.visible = true;
        this.burnFlameA.texture = this.flameFrames[idxA];
        this.burnFlameA.position.set(-e.facing * 6 * sc, -22 * sc - hopY * 0.6);
        this.burnFlameA.scale.set(0.145 * sc, 0.165 * sc);
        this.burnFlameA.alpha = 0.92;

        this.burnFlameB.visible = true;
        this.burnFlameB.texture = this.flameFrames[idxB];
        this.burnFlameB.position.set(e.facing * 5 * sc, -7 * sc - hopY * 0.4);
        this.burnFlameB.scale.set(0.125 * sc, 0.145 * sc);
        this.burnFlameB.alpha = 0.85;
      }
      // Rising glowing ember sparks
      for (let m = 0; m < 4; m++) {
        const mp = ((bt * 1.9 + m * 0.25) % 1);
        const ex = Math.sin(bt * 8 + m * 2.1) * 10 * sc;
        const ey = (-12 - mp * 38) * sc;
        bg.circle(ex, ey, (1.8 - mp * 0.6) * sc).fill({ color: m % 2 === 0 ? 0xfde047 : 0xf97316, alpha: (1 - mp) * 0.92 });
      }
    } else {
      this.burnFlameA.visible = false;
      this.burnFlameB.visible = false;
    }

    // Crisp HP bar & spinning stun halo floating cleanly above head
    const hpG = this.hpGfx;
    hpG.clear();
    if (isStunned) {
      const sy = -(isBoss ? 88 : isCav ? 78 : 67) * e.def.scale;
      const spin = e.stunTimer * 6.5;
      hpG.ellipse(0, sy, 13, 5.2).stroke({ width: 1.6, color: 0xfef08a, alpha: 0.88 });
      for (let k = 0; k < 3; k++) {
        const a = spin + (k * Math.PI * 2) / 3;
        hpG.circle(Math.cos(a) * 13, sy + Math.sin(a) * 5.2, 2.4).fill({ color: 0xfde047, alpha: 0.98 });
      }
    }
    if (e.alive && (e.hp < e.maxHp || isBoss)) {
      const barW = (isBoss ? 48 : 30) * e.def.scale;
      const barH = isBoss ? 5.5 : 4.2;
      const barY = -(isBoss ? 78 : isCav ? 68 : 58) * e.def.scale - hopY;
      const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
      hpG.roundRect(-barW / 2 - 1, barY - 1, barW + 2, barH + 2, 2.2).fill({ color: 0x09070d, alpha: 0.92 });
      hpG
        .roundRect(-barW / 2, barY, barW * ratio, barH, 1.5)
        .fill({ color: isBoss ? 0xf97316 : isBurning ? 0xf59e0b : e.slowTimer > 0.05 ? 0x38bdf8 : 0xef4444 });
    }
  }

  public dispose(): void {
    this.view.destroy({ children: true });
  }
}
