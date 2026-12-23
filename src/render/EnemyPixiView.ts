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
  private readonly hpGfx = new Graphics();
  private readonly hitFilter = new ColorMatrixFilter();

  private boundArchetypeId = '';
  private boundFrameKey = '';
  private burnClock = Math.random() * 10;

  constructor(private readonly atlas: LoadedCutoutAtlas | null) {
    this.hitFilter.resolution = 'inherit';
    this.hitFilter.brightness(2.8, false);
    this.spriteWrap.addChild(this.sprite);
    this.view.addChild(this.shadowGfx, this.spriteWrap, this.burnGfx, this.hpGfx);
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

    const deathProgress = e.alive ? 0 : Math.min(1, 1 - e.deathTimer / DEATH_DURATION);

    // Death staging: topple with accelerating fall -> landing squash -> settle -> only then fade
    const fallT = Math.min(1, deathProgress / 0.34);
    const landT = Math.min(1, Math.max(0, (deathProgress - 0.34) / 0.14));
    const fadeT = Math.min(1, Math.max(0, (deathProgress - 0.58) / 0.42));
    const alpha = e.alive ? 1 : 1 - fadeT;
    const landBounce = Math.sin(landT * Math.PI);

    const isStunned = e.alive && e.stunTimer > 0.05;
    // Subtle grounded weight transfer complementing the true 4-frame leg stride (frozen when stunned)
    const sinP = e.alive && !isStunned ? Math.sin(stridePhase) : 0;
    const absSin = Math.abs(sinP);
    const hopY = e.alive && !isStunned ? absSin * (isCav ? 2.8 : 1.4) : 0;
    const squashX = e.alive ? 1 + (0.5 - absSin) * 0.028 : 1 + landBounce * 0.16;
    const squashY = e.alive ? 1 + (absSin - 0.5) * 0.032 : 1 - landBounce * 0.2;
    const runTilt = e.alive
      ? isStunned
        ? Math.sin(e.stunTimer * 14) * 0.05
        : (isCav ? sinP * 0.045 : sinP * 0.024) + (e.hitFlash > 0.01 ? -0.18 : 0.02)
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

    // Real flickering flames & rising smoke curls when enemy is on fire!
    const bg = this.burnGfx;
    bg.clear();
    const isBurning = e.alive && (e.burnTimer ?? 0) > 0.05;
    if (isBurning) {
      this.burnClock += 1 / 60;
      const bt = this.burnClock;
      const sc = e.def.scale * (isBoss ? 1.25 : 1);
      // Warm ground glow under burning feet
      bg.ellipse(0, -14 * sc, 16 * sc, 20 * sc).fill({ color: 0xf97316, alpha: 0.16 + 0.08 * Math.sin(bt * 18) });
      // Rising dark smoke puffs
      for (let s = 0; s < 2; s++) {
        const sp = ((bt * 1.4 + s * 0.5) % 1);
        const sx = Math.sin(bt * 4 + s * 2.1) * 6 * sc;
        const sy = (-28 - sp * 32) * sc;
        bg.circle(sx, sy, (4.5 + sp * 4.5) * sc).fill({ color: 0x1c1917, alpha: (1 - sp) * 0.42 });
      }
      // 3 layered flickering flame tongues (crimson -> orange -> bright yellow)
      const tongues = [-8, 0, 8];
      for (let k = 0; k < tongues.length; k++) {
        const fx = tongues[k] * sc + Math.sin(bt * 14 + k * 2.2) * 2.2 * sc;
        const fy = (-8 - (k === 1 ? 6 : 2)) * sc - hopY * 0.6;
        const h = (k === 1 ? 26 : 18) * sc + Math.sin(bt * 20 + k * 1.7) * 5 * sc;
        const w = (k === 1 ? 8 : 6) * sc;
        // Outer deep red-orange flame
        bg.moveTo(fx - w, fy)
          .quadraticCurveTo(fx - w * 0.6, fy - h * 0.65, fx + Math.sin(bt * 16 + k) * 3.5, fy - h)
          .quadraticCurveTo(fx + w * 0.6, fy - h * 0.65, fx + w, fy)
          .closePath()
          .fill({ color: 0xef4444, alpha: 0.85 });
        // Middle bright orange flame
        bg.moveTo(fx - w * 0.68, fy)
          .quadraticCurveTo(fx - w * 0.35, fy - h * 0.5, fx + Math.sin(bt * 19 + k) * 2.2, fy - h * 0.72)
          .quadraticCurveTo(fx + w * 0.35, fy - h * 0.5, fx + w * 0.68, fy)
          .closePath()
          .fill({ color: 0xf97316, alpha: 0.9 });
        // Inner golden-yellow hot core
        bg.moveTo(fx - w * 0.35, fy)
          .quadraticCurveTo(fx, fy - h * 0.32, fx, fy - h * 0.44)
          .quadraticCurveTo(fx, fy - h * 0.32, fx + w * 0.35, fy)
          .closePath()
          .fill({ color: 0xfef08a, alpha: 0.92 });
      }
      // Rising glowing ember sparks
      for (let m = 0; m < 2; m++) {
        const mp = ((bt * 2.2 + m * 0.47) % 1);
        const ex = Math.sin(bt * 9 + m * 4) * 11 * sc;
        const ey = (-18 - mp * 34) * sc;
        bg.circle(ex, ey, 1.5 * sc).fill({ color: 0xfde047, alpha: (1 - mp) * 0.95 });
      }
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
