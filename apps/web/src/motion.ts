/** §3 motion tokens as JS constants (CSS vars for CSS, this for JS/React). */
export const motion = {
  fast: 0.12,
  base: 0.2,
  scene: 0.36,
  moment: 0.6,
  easeOut: [0.16, 1, 0.3, 1] as const,
  easeInOut: [0.65, 0, 0.35, 1] as const,
  spring: { type: "spring", stiffness: 340, damping: 26 },
  float: { type: "spring", stiffness: 180, damping: 24 }
} as const;