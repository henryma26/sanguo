import type { AnimationClipDef, BoneTransformKey, EasingType } from '../../schemas';

export interface EvaluatedBonePose {
  x: number;
  y: number;
  rotation: number; // degrees
  scaleX: number;
  scaleY: number;
  alpha: number;
}

export function applyEasing(t: number, easing: EasingType): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'linear':
      return x;
    case 'easeIn':
      return x * x;
    case 'easeOut':
      return 1 - (1 - x) * (1 - x);
    case 'backOut': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    case 'easeInOut':
    default:
      return 0.5 - 0.5 * Math.cos(x * Math.PI);
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Evaluates a bone's animated transform offset at normalized time `u` [0..1]
 * using the clip's keyframe timeline and per-segment easing curve.
 */
export function evaluateBoneClip(clip: AnimationClipDef, boneId: string, u: number): EvaluatedBonePose {
  const keys = clip.keyframes;
  const clamped = Math.max(0, Math.min(1, u));

  // Find surrounding keyframes that affect this bone (or fall back to clip start/end)
  let k0Idx = 0;
  let k1Idx = keys.length - 1;
  for (let i = 0; i < keys.length - 1; i++) {
    if (clamped >= keys[i].time && clamped <= keys[i + 1].time) {
      k0Idx = i;
      k1Idx = i + 1;
      break;
    }
  }

  const k0 = keys[k0Idx];
  const k1 = keys[k1Idx];
  const span = Math.max(0.0001, k1.time - k0.time);
  const localT = applyEasing((clamped - k0.time) / span, k1.easing ?? 'easeInOut');

  const p0: BoneTransformKey = k0.bones[boneId] ?? {};
  const p1: BoneTransformKey = k1.bones[boneId] ?? {};

  return {
    x: lerp(p0.x ?? 0, p1.x ?? 0, localT),
    y: lerp(p0.y ?? 0, p1.y ?? 0, localT),
    rotation: lerp(p0.rotation ?? 0, p1.rotation ?? 0, localT),
    scaleX: lerp(p0.scaleX ?? 1, p1.scaleX ?? 1, localT),
    scaleY: lerp(p0.scaleY ?? 1, p1.scaleY ?? 1, localT),
    alpha: lerp(p0.alpha ?? 1, p1.alpha ?? 1, localT),
  };
}
