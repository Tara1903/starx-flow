/**
 * StarX Flow — Pointer Physics Engine
 * Demand-driven pointer coordination and magnetic pull that sleeps with zero RAF when idle,
 * on coarse/touch viewports, or when `prefers-reduced-motion: reduce` is active.
 */

import { POINTER_CONFIG } from "./MotionConfig";

export interface PointerState {
  rawX: number;
  rawY: number;
  dampedX: number;
  dampedY: number;
  isActive: boolean;
}

export interface MagneticTarget {
  element: HTMLElement;
  strength?: number;
  maxDistance?: number;
}

const SETTLE_THRESHOLD_PX = 0.25;

class PointerPhysicsEngine {
  private state: PointerState = {
    rawX: -200,
    rawY: -200,
    dampedX: -200,
    dampedY: -200,
    isActive: false,
  };

  private magneticTargets = new Set<MagneticTarget>();
  private rafId: number | null = null;
  private isListening = false;
  private isReducedMotion = false;
  private isFinePointer = true;
  private motionMq: MediaQueryList | null = null;
  private fineMq: MediaQueryList | null = null;

  public init(): () => void {
    if (typeof window === "undefined" || this.isListening) {
      return () => {};
    }

    this.motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.fineMq = window.matchMedia("(hover: hover) and (pointer: fine)");
    this.isReducedMotion = this.motionMq.matches;
    this.isFinePointer = this.fineMq.matches;

    this.isListening = true;
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    window.addEventListener("pointerleave", this.handlePointerLeave);
    window.addEventListener("blur", this.handlePointerLeave);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
    this.motionMq.addEventListener("change", this.handleEnvChange);
    this.fineMq.addEventListener("change", this.handleEnvChange);

    return () => this.teardown();
  }

  private handleEnvChange = () => {
    this.isReducedMotion = Boolean(this.motionMq?.matches);
    this.isFinePointer = Boolean(this.fineMq?.matches);
    if (this.isReducedMotion || !this.isFinePointer) {
      this.handlePointerLeave();
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || this.isReducedMotion || !this.isFinePointer) {
      return;
    }
    this.state.rawX = e.clientX;
    this.state.rawY = e.clientY;
    if (!this.state.isActive) {
      this.state.dampedX = e.clientX;
      this.state.dampedY = e.clientY;
    }
    this.state.isActive = true;
    this.ensureLoop();
  };

  private handlePointerLeave = () => {
    this.state.isActive = false;
    this.stopLoop();
    this.resetCSSVariables();
    this.clearMagneticTransforms();
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.handlePointerLeave();
    }
  };

  private stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private ensureLoop() {
    if (this.rafId !== null || this.isReducedMotion || !this.isFinePointer || !this.state.isActive) {
      return;
    }

    const loop = () => {
      this.rafId = null;
      if (!this.state.isActive || this.isReducedMotion || !this.isFinePointer) {
        return;
      }

      const damp = POINTER_CONFIG.dampFactor;
      this.state.dampedX += (this.state.rawX - this.state.dampedX) * damp;
      this.state.dampedY += (this.state.rawY - this.state.dampedY) * damp;

      const residual = Math.hypot(
        this.state.rawX - this.state.dampedX,
        this.state.rawY - this.state.dampedY
      );
      const settled = residual < SETTLE_THRESHOLD_PX;
      if (settled) {
        this.state.dampedX = this.state.rawX;
        this.state.dampedY = this.state.rawY;
      }

      const docStyle = document.documentElement.style;
      docStyle.setProperty("--sx-spot-x", `${Math.round(this.state.dampedX)}px`);
      docStyle.setProperty("--sx-spot-y", `${Math.round(this.state.dampedY)}px`);
      docStyle.setProperty("--sx-spot-opacity", `${POINTER_CONFIG.spotlightOpacity}`);

      if (this.magneticTargets.size > 0) {
        this.updateMagneticTargets();
      }

      if (!settled) {
        this.rafId = requestAnimationFrame(loop);
      }
    };

    this.rafId = requestAnimationFrame(loop);
  }

  private clearMagneticTransforms() {
    this.magneticTargets.forEach(({ element }) => {
      if (element.isConnected && element.style.transform) {
        element.style.transform = "";
      }
    });
  }

  private updateMagneticTargets() {
    this.magneticTargets.forEach((target) => {
      const { element, strength = 1, maxDistance = POINTER_CONFIG.magneticThreshold } = target;
      if (!element || !element.isConnected) {
        this.magneticTargets.delete(target);
        return;
      }

      const rect = element.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const distX = this.state.rawX - centerX;
      const distY = this.state.rawY - centerY;
      const distance = Math.hypot(distX, distY);

      if (distance < maxDistance && distance > 0.01 && this.state.isActive) {
        const pull = (1 - distance / maxDistance) * POINTER_CONFIG.maxMagneticOffset * strength;
        const moveX = (distX / distance) * pull;
        const moveY = (distY / distance) * pull;
        element.style.transform = `translate3d(${moveX.toFixed(2)}px, ${moveY.toFixed(2)}px, 0)`;
      } else if (element.style.transform) {
        element.style.transform = "";
      }
    });
  }

  public registerMagnetic(
    element: HTMLElement,
    strength: number = 1,
    maxDistance: number = POINTER_CONFIG.magneticThreshold
  ): () => void {
    const target: MagneticTarget = { element, strength, maxDistance };
    this.magneticTargets.add(target);

    return () => {
      this.magneticTargets.delete(target);
      if (element.isConnected) {
        element.style.transform = "";
      }
    };
  }

  public calculateCardTilt(
    rect: DOMRect,
    clientX: number,
    clientY: number
  ): { rotateX: number; rotateY: number } {
    if (this.isReducedMotion || !this.isFinePointer) return { rotateX: 0, rotateY: 0 };

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const normalizedX = (clientX - centerX) / (rect.width / 2);
    const normalizedY = (clientY - centerY) / (rect.height / 2);

    const clampedX = Math.max(-1, Math.min(1, normalizedX));
    const clampedY = Math.max(-1, Math.min(1, normalizedY));

    const rotateY = clampedX * POINTER_CONFIG.maxTiltAngle;
    const rotateX = -clampedY * POINTER_CONFIG.maxTiltAngle;

    return { rotateX, rotateY };
  }

  private resetCSSVariables() {
    if (typeof document === "undefined") return;
    document.documentElement.style.setProperty("--sx-spot-opacity", "0");
  }

  public teardown() {
    this.stopLoop();
    if (typeof window !== "undefined") {
      window.removeEventListener("pointermove", this.handlePointerMove);
      window.removeEventListener("pointerleave", this.handlePointerLeave);
      window.removeEventListener("blur", this.handlePointerLeave);
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
      this.motionMq?.removeEventListener("change", this.handleEnvChange);
      this.fineMq?.removeEventListener("change", this.handleEnvChange);
    }
    this.motionMq = null;
    this.fineMq = null;
    this.resetCSSVariables();
    this.clearMagneticTransforms();
    this.magneticTargets.clear();
    this.isListening = false;
  }
}

export const pointerPhysics = new PointerPhysicsEngine();
