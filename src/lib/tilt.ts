export interface TiltValues {
  rotateX: number;
  rotateY: number;
}

const clamp = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, min), max);
};

/**
 * Maps a pointer position (as -1…1 on each axis, relative to the card centre)
 * to a capped 3D rotation. Moving right tilts around Y, moving down tilts
 * around X in the natural direction.
 */
export function normaliseTilt(
  relativeX: number,
  relativeY: number,
  maxDeg = 5
): TiltValues {
  const x = clamp(relativeX, -1, 1);
  const y = clamp(relativeY, -1, 1);
  return {
    rotateX: -y * maxDeg,
    rotateY: x * maxDeg,
  };
}
