import { MOTION_SPRINGS } from "./MotionConfig";

export type OpticalMotionKey = "curvature" | "thickness" | "refraction" | "density" | "roughness" | "reflection" | "transmission" | "elevation" | "morph" | "deformation";
export interface OpticalMotionValue {
  get(): number;
  on(event: "change", listener: (value: number) => void): () => void;
}
export type OpticalMotionChannels = Partial<Record<OpticalMotionKey, OpticalMotionValue>>;

export const opticalSpring = {
  stiffness: MOTION_SPRINGS.liquid.stiffness,
  damping: MOTION_SPRINGS.liquid.damping,
  mass: MOTION_SPRINGS.liquid.mass,
};

export function stepSpring(position: number, velocity: number, target: number, seconds: number, spring = opticalSpring) {
  // Two bounded substeps keep the spring stable at low frame rates.
  const dt = Math.min(seconds, 0.032) / 2;
  for (let i = 0; i < 2; i++) {
    velocity += ((target - position) * spring.stiffness - velocity * spring.damping) * dt / spring.mass;
    position += velocity * dt;
  }
  return { position, velocity };
}
