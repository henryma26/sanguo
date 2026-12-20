import type { AnimationState, ArchetypeDef } from '../schemas';
import type { CharacterFsmState } from './types';

export interface FsmStepResult {
  hitFrameReached: boolean;
  clipCompleted: boolean;
  skillId: string | null;
  targetId: number | null;
}

/**
 * Pure headless Character Finite State Machine:
 * Tracks idle / attack / ultimate / hit / death clips driven by ArchetypeDef,
 * firing a single deterministic hit-frame trigger for combat damage / projectile release.
 */
export class CharacterFsm {
  public static createInitial(archetype: ArchetypeDef): CharacterFsmState {
    const idleClip = archetype.clips.idle;
    return {
      state: 'idle',
      elapsed: 0,
      duration: idleClip.duration,
      normalizedTime: 0,
      loop: idleClip.loop,
      hitFrame: idleClip.hitFrame ?? null,
      hitFired: false,
      pendingSkillId: null,
      pendingTargetId: null,
    };
  }

  public static transition(
    fsm: CharacterFsmState,
    archetype: ArchetypeDef,
    nextState: AnimationState,
    opts?: {
      durationOverride?: number;
      skillId?: string | null;
      targetId?: number | null;
    }
  ): void {
    const clip = archetype.clips[nextState];
    fsm.state = nextState;
    fsm.elapsed = 0;
    fsm.duration = Math.max(0.08, opts?.durationOverride ?? clip.duration);
    fsm.normalizedTime = 0;
    fsm.loop = clip.loop;
    fsm.hitFrame = clip.hitFrame ?? null;
    fsm.hitFired = false;
    fsm.pendingSkillId = opts?.skillId ?? null;
    fsm.pendingTargetId = opts?.targetId ?? null;
  }

  public static step(fsm: CharacterFsmState, archetype: ArchetypeDef, dt: number): FsmStepResult {
    fsm.elapsed += dt;
    const rawNorm = fsm.duration > 0 ? fsm.elapsed / fsm.duration : 1;

    let hitFrameReached = false;
    let skillId: string | null = null;
    let targetId: number | null = null;

    if (!fsm.hitFired && fsm.hitFrame !== null && rawNorm >= fsm.hitFrame) {
      fsm.hitFired = true;
      hitFrameReached = true;
      skillId = fsm.pendingSkillId;
      targetId = fsm.pendingTargetId;
    }

    let clipCompleted = false;
    if (fsm.loop) {
      fsm.elapsed = fsm.elapsed % fsm.duration;
      fsm.normalizedTime = fsm.elapsed / fsm.duration;
    } else if (rawNorm >= 1) {
      clipCompleted = true;
      fsm.normalizedTime = 1;
      if (fsm.state !== 'death') {
        this.transition(fsm, archetype, 'idle');
      }
    } else {
      fsm.normalizedTime = Math.max(0, Math.min(1, rawNorm));
    }

    return { hitFrameReached, clipCompleted, skillId, targetId };
  }
}
