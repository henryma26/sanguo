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

    // Death staging: normal collapse OR detailed 3-phase powder-keg blast launch, bounce & smolder
    const isBlast = !e.alive && Boolean(e.blastLaunch);
    const blastPeak = e.blastPeak ?? 76;
    const blastSpin = e.blastSpin ?? 2.4;
    const airT = isBlast ? Math.min(1, deathProgress / 0.54) : 0;
    const bounceT = isBlast ? Math.min(1, Math.max(0, (deathProgress - 0.54) / 0.22)) : 0;
    const fallT = Math.min(1, deathProgress / 0.34);
    const landT = isBlast
      ? Math.min(1, Math.max(0, (deathProgress - 0.52) / 0.12))
      : Math.min(1, Math.max(0, (deathProgress - 0.34) / 0.14));
    const land2T = isBlast ? Math.min(1, Math.max(0, (deathProgress - 0.74) / 0.10)) : 0;
    const fadeT = isBlast
      ? Math.min(1, Math.max(0, (deathProgress - 0.78) / 0.22))
      : Math.min(1, Math.max(0, (deathProgress - 0.58) / 0.42));
    const alpha = e.alive ? 1 : 1 - fadeT;
    const landBounce = Math.sin(landT * Math.PI);
    const land2Bounce = Math.sin(land2T * Math.PI);

    const isStunned = e.alive && e.stunTimer > 0.05;
    // Subtle grounded weight transfer complementing the true 4-frame leg stride (frozen when stunned)
    const sinP = e.alive && !isStunned ? Math.sin(stridePhase) : 0;
    const absSin = Math.abs(sinP);
    let hopY = 0;
    if (e.alive && !isStunned) {
      hopY = absSin * (isCav ? 2.8 : 1.4);
    } else if (isBlast) {
      if (deathProgress < 0.54) {
        // True parabolic launch arc: 4 * t * (1 - t)
        hopY = 4 * airT * (1 - airT) * blastPeak;
      } else if (deathProgress < 0.76) {
        // Secondary ground bounce after heavy impact
        hopY = Math.sin(bounceT * Math.PI) * (blastPeak * 0.23);
      }
    }

    const launchStretch = isBlast && deathProgress < 0.16 ? Math.sin((deathProgress / 0.16) * Math.PI) * 0.22 : 0;
    const squashX = e.alive
      ? 1 + (0.5 - absSin) * 0.028
      : isBlast
        ? 1 - launchStretch * 0.65 + landBounce * 0.38 + land2Bounce * 0.16
        : 1 + landBounce * 0.16;
    const squashY = e.alive
      ? 1 + (absSin - 0.5) * 0.032
      : isBlast
        ? 1 + launchStretch - landBounce * 0.42 - land2Bounce * 0.18
        : 1 - landBounce * 0.2;

    let runTilt: number;
    if (e.alive) {
      runTilt = isStunned
        ? Math.sin(e.stunTimer * 14) * 0.05
        : (isCav ? sinP * 0.045 : sinP * 0.024) + (e.hitFlash > 0.01 ? -0.18 : 0.02);
    } else if (isBlast) {
      // Fast chaotic air tumble -> slowed bounce roll -> resting flat on ground
      const targetFlat = Math.sign(blastSpin || 1) * (Math.floor(Math.abs(blastSpin)) * Math.PI * 2 + Math.PI * 0.52);
      if (deathProgress < 0.54) {
        runTilt = airT * targetFlat * 0.86;
      } else if (deathProgress < 0.76) {
        runTilt = targetFlat * (0.86 + bounceT * 0.14);
      } else {
        runTilt = targetFlat;
      }
    } else {
      runTilt = fallT * fallT * 1.52;
    }

    this.spriteWrap.alpha = alpha;
    this.spriteWrap.position.set(e.hitFlash > 0.01 ? -e.facing * 2.5 : 0, -hopY + (e.alive ? 0 : fadeT * 4));
    this.spriteWrap.scale.set(e.facing * baseScale * squashX, baseScale * squashY);
    this.spriteWrap.rotation = isBlast ? runTilt : runTilt * e.facing;

    // Hit flash white / blast scorch char / chill tint / stun gold-tint / environmental tint
    if (e.hitFlash > 0.01 || (isBlast && deathProgress < 0.1)) {
      if (!this.sprite.filters || this.sprite.filters.length === 0) {
        this.sprite.filters = [this.hitFilter];
      }
      this.sprite.tint = isBlast ? 0xfff3b0 : 0xffffff;
    } else {
      if (this.sprite.filters && this.sprite.filters.length > 0) {
        this.sprite.filters = [];
      }
      if (isBlast) {
        // Fiery blast glow cooling into dark scorched soot as they land
        this.sprite.tint = deathProgress < 0.34 ? 0xfb923c : deathProgress < 0.62 ? 0x7c4a2d : 0x3b2a26;
      } else if (isStunned) {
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

    // Grounded double-layer twilight AO + tight Contact Shadow (properly shrinks & softens with altitude!)
    const sg = this.shadowGfx;
    sg.clear();
    const shScale = Math.max(0.28, 1 - hopY / 140);
    const shAlpha = alpha * Math.max(0.2, 1 - hopY / 118);
    const shRx = (isCav ? 25 : isBoss ? 23 : 17) * e.def.scale * shScale;
    sg.ellipse(0, 2.2, shRx * 1.24, shRx * 0.44).fill({ color: 0x050912, alpha: 0.34 * shAlpha });
    sg.ellipse(0, 1.5, shRx * 0.86, shRx * 0.3).fill({ color: 0x03050a, alpha: 0.68 * shAlpha });

    // Ground impact dust ring & flying dirt pebbles when blasted enemy slams into the earth!
    if (isBlast) {
      const kLen = Math.hypot(e.knockVx, e.knockVy) || 1;
      const dirX = e.knockVx / kLen;
      const dirY = e.knockVy / kLen;
      if (deathProgress >= 0.52 && deathProgress <= 0.78) {
        const ip = (deathProgress - 0.52) / 0.26;
        const ease = 1 - Math.pow(1 - ip, 2.2);
        const aDust = (1 - ip) * 0.75;
        // Expanding radial impact shock dust ring
        sg.ellipse(0, 2, 10 + ease * 24, 4.5 + ease * 10)
          .stroke({ width: 2.2 * (1 - ip) + 0.6, color: 0xd6c7a9, alpha: aDust * 0.85 });
        // Puffs of kicked-up earth & pebbles
        for (let d = 0; d < 6; d++) {
          const ang = (d / 6) * Math.PI * 2 + 0.4;
          const dist = 6 + ease * (18 + (d % 3) * 6);
          const px = Math.cos(ang) * dist;
          const py = Math.sin(ang) * dist * 0.48 - Math.sin(ip * Math.PI) * (7 + (d % 2) * 5);
          sg.circle(px, py, (3.6 - ip * 1.8) * e.def.scale).fill({ color: d % 2 === 0 ? 0xd6c7a9 : 0x8b7355, alpha: aDust });
        }
      }
      if (deathProgress >= 0.73 && deathProgress <= 0.94) {
        const ip2 = (deathProgress - 0.73) / 0.21;
        const aDust2 = (1 - ip2) * 0.48;
        sg.ellipse(-dirX * ip2 * 10, 2 - dirY * ip2 * 4, 8 + ip2 * 13, 3.5 + ip2 * 5.5).fill({
          color: 0xc2b293,
          alpha: aDust2 * 0.55,
        });
      }
    }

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

    // Partial hand-painted firelight flames & rising embers on ignited enemies + airborne blast smoke/ember trail!
    const bg = this.burnGfx;
    bg.clear();
    const isBurning = e.alive && (e.burnTimer ?? 0) > 0.05;
    if (isBlast) {
      this.burnClock += 1 / 60;
      const bt = this.burnClock;
      const sc = e.def.scale;
      const kLen = Math.hypot(e.knockVx, e.knockVy) || 1;
      const trailX = -e.knockVx / kLen;
      const trailY = -e.knockVy / kLen;

      if (deathProgress < 0.62) {
        // Fiery motion streak + trailing dark blast smoke & sparks curving behind the flying soldier!
        const streakAlpha = (1 - deathProgress / 0.62) * 0.85;
        for (let k = 1; k <= 5; k++) {
          const lag = k * 8.5;
          const sx = trailX * lag;
          const sy = -hopY - 14 * sc + trailY * lag * 0.5 + k * 2.4;
          const puffR = (5.5 + k * 1.3) * sc * (1 - deathProgress * 0.4);
          bg.circle(sx, sy, puffR).fill({ color: k <= 2 ? 0x44403c : 0x292524, alpha: streakAlpha * (0.48 - k * 0.07) });
          if (k <= 3) {
            bg.circle(sx + Math.sin(bt * 18 + k) * 3, sy - 2, (3.2 - k * 0.6) * sc).fill({
              color: k === 1 ? 0xfef08a : 0xf97316,
              alpha: streakAlpha * (0.9 - k * 0.2),
            });
          }
        }
        // Small licking flame patch clinging to flying charred armor
        if (this.flameFrames.length > 0 && deathProgress < 0.48) {
          const idxA = Math.floor(bt * 18) % this.flameFrames.length;
          this.burnFlameA.visible = true;
          this.burnFlameA.texture = this.flameFrames[idxA];
          this.burnFlameA.position.set(0, -hopY - 10 * sc);
          this.burnFlameA.scale.set(0.15 * sc, 0.16 * sc);
          this.burnFlameA.alpha = (1 - deathProgress / 0.48) * 0.85;
        } else {
          this.burnFlameA.visible = false;
        }
        this.burnFlameB.visible = false;
      } else {
        // Post-impact smoldering smoke wisps & dying orange embers rising from scorched ground body
        this.burnFlameA.visible = false;
        this.burnFlameB.visible = false;
        const smolderA = alpha * 0.52;
        for (let m = 0; m < 4; m++) {
          const mp = (bt * 1.4 + m * 0.25) % 1;
          const ex = Math.sin(bt * 5 + m * 2.1) * 7 * sc + (m - 1.5) * 4;
          const ey = -4 - mp * 26 * sc;
          bg.circle(ex, ey, (2.6 + mp * 3.8) * sc).fill({ color: 0x3f3f46, alpha: (1 - mp) * smolderA });
          if (m % 2 === 0) {
            bg.circle(ex + 2, ey - 2, (1.5 - mp * 0.7) * sc).fill({ color: 0xf97316, alpha: (1 - mp) * alpha * 0.85 });
          }
        }
      }
    } else if (isBurning) {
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
