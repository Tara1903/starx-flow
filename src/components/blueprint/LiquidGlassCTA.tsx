"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const RIBBON_VERT = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const RIBBON_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uPointer;
out vec4 outColor;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

float sdGlassRibbon(vec3 p) {
  vec3 q = p;
  float twistA = q.x * 0.78 + uTime * 0.24;
  q.yz = rot2(twistA) * q.yz;
  float arcY = sin(q.x * 0.68 - uTime * 0.16) * 0.30;
  float ribbonA = length(vec2(abs(q.z) - 0.12, max(abs(q.y - arcY) - 0.56, 0.0))) - 0.085;

  vec3 r = p;
  float twistB = -r.x * 0.62 - uTime * 0.19 + 1.05;
  r.yz = rot2(twistB) * r.yz;
  float arcY2 = cos(r.x * 0.54 + uTime * 0.14) * 0.32;
  float ribbonB = length(vec2(abs(r.z) - 0.14, max(abs(r.y - arcY2) - 0.44, 0.0))) - 0.078;

  float h = clamp(0.5 + 0.5 * (ribbonB - ribbonA) / 0.22, 0.0, 1.0);
  return mix(ribbonB, ribbonA, h) - 0.22 * h * (1.0 - h);
}

vec3 calcNormal(vec3 p) {
  const float e = 0.008;
  vec2 k = vec2(1.0, -1.0);
  return normalize(
    k.xyy * sdGlassRibbon(p + k.xyy * e) +
    k.yyx * sdGlassRibbon(p + k.yyx * e) +
    k.yxy * sdGlassRibbon(p + k.yxy * e) +
    k.xxx * sdGlassRibbon(p + k.xxx * e)
  );
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0);
  vec2 ptr = (uPointer - 0.5) * 0.48;

  // Fast bounding skip over pure-black top/bottom margins (eliminates ~45% pixel ALU)
  if (abs(vUv.y - 0.5) > 0.38) {
    outColor = vec4(0.0);
    return;
  }

  vec3 ro = vec3(ptr.x * 0.7, ptr.y * 0.45, 3.05);
  vec3 rd = normalize(vec3(uv * 1.15 - ptr * 0.18, -1.6));

  float t = 1.65;
  float minD = 99.0;
  bool hit = false;
  for (int i = 0; i < 13; i++) {
    vec3 p = ro + rd * t;
    float d = sdGlassRibbon(p);
    minD = min(minD, d);
    if (d < 0.009) {
      hit = true;
      break;
    }
    if (t > 4.8) break;
    t += d * 1.18;
  }

  vec3 col = vec3(0.0);
  vec3 lA = normalize(vec3(0.75 + ptr.x, 0.92 + ptr.y, 0.65));
  vec3 lB = normalize(vec3(-0.85, -0.52, 0.70));

  if (hit) {
    vec3 p = ro + rd * t;
    vec3 N = calcNormal(p);
    vec3 V = -rd;
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.1);

    // Channeled refractive thickness modulation & dual chromatic dispersion highlights
    float specA = pow(max(dot(reflect(-lA, N), V), 0.0), 34.0);
    float specB = pow(max(dot(reflect(-lB, N), N), 0.0), 18.0);
    float caustic = pow(clamp(0.5 + 0.5 * sin(N.x * 7.0 + N.y * 5.0 + uTime * 0.35), 0.0, 1.0), 3.0);

    vec3 glassBody =
      vec3(0.012, 0.020, 0.036) +
      mix(vec3(0.00, 0.24, 0.16), vec3(0.16, 0.14, 0.34), clamp(0.5 + 0.5 * sin(N.x * 2.4 + uTime * 0.2), 0.0, 1.0)) *
        caustic;
    vec3 rimEmerald  = vec3(0.00, 0.96, 0.63);
    vec3 dispCyan    = vec3(0.40, 0.91, 0.98);
    vec3 reflViolet  = vec3(0.75, 0.52, 0.99);
    vec3 edgeMagenta = vec3(0.91, 0.47, 0.98);
    vec3 rimPearl    = vec3(0.97, 0.98, 0.99);
    vec3 champWarm   = vec3(0.95, 0.84, 0.63);

    col = glassBody;
    col += rimEmerald * (fresnel * 0.72 + specB * 0.28);
    col += dispCyan * clamp(fresnel * (0.48 + 0.5 * N.x), 0.0, 0.68) * 0.54;
    col += reflViolet * clamp(fresnel * (0.50 - 0.5 * N.x), 0.0, 0.68) * 0.50;
    col += edgeMagenta * pow(fresnel, 3.6) * clamp(0.5 - 0.5 * N.y, 0.0, 1.0) * 0.46;
    col += mix(rimPearl, champWarm, clamp(N.y * 0.5 + 0.5, 0.0, 1.0) * 0.38) * (specA * 0.92 + pow(fresnel, 4.5) * 0.44);
  } else {
    // Crisp iridescent contour edge over deep spatial void #06070B
    float edgeGlow = exp(-max(minD, 0.0) * 16.0);
    vec3 haloCol = mix(vec3(0.00, 0.52, 0.36), vec3(0.46, 0.28, 0.76), clamp(0.5 + 0.5 * sin(uv.x * 2.1 + uTime * 0.2), 0.0, 1.0));
    col += haloCol * edgeGlow * 0.34;
  }

  float vigX = smoothstep(1.65, 0.35, abs(uv.x));
  float vigY = smoothstep(0.58, 0.16, abs(uv.y));
  col *= vigX * vigY;
  outColor = vec4(col, 1.0);
}
`;

export function LiquidGlassCTA() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      setFallback(true);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let teardownGl: (() => void) | null = null;

    const initGl = () => {
      if (teardownGl || disposed) return;
      const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
      if (!gl) {
        setFallback(true);
        return;
      }

      const compile = (type: number, src: string) => {
        const sh = gl.createShader(type);
        if (!sh) return null;
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          gl.deleteShader(sh);
          return null;
        }
        return sh;
      };

      const vs = compile(gl.VERTEX_SHADER, RIBBON_VERT);
      const fs = compile(gl.FRAGMENT_SHADER, RIBBON_FRAG);
      if (!vs || !fs) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        setFallback(true);
        return;
      }

      const prog = gl.createProgram();
      if (!prog) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        setFallback(true);
        return;
      }
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        setFallback(true);
        return;
      }

      const vao = gl.createVertexArray();
      const uTimeLoc = gl.getUniformLocation(prog, "uTime");
      const uResLoc = gl.getUniformLocation(prog, "uRes");
      const uPtrLoc = gl.getUniformLocation(prog, "uPointer");

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 0.75 : 0.9);
        canvas.width = Math.max(16, Math.floor(rect.width * dpr));
        canvas.height = Math.max(16, Math.floor(rect.height * dpr));
      };
      resize();
      window.addEventListener("resize", resize);

      let px = 0.5;
      let py = 0.5;
      let cpx = 0.5;
      let cpy = 0.5;
      const onMove = (e: PointerEvent) => {
        px = e.clientX / Math.max(1, window.innerWidth);
        py = e.clientY / Math.max(1, window.innerHeight);
      };
      window.addEventListener("pointermove", onMove, { passive: true });

      let raf = 0;
      const initRect = canvas.getBoundingClientRect();
      let visible = initRect.top < window.innerHeight && initRect.bottom > 0;
      const t0 = performance.now();
      const draw = (now: number) => {
        raf = 0;
        if (!visible || document.hidden || mq.matches) return;
        cpx += (px - cpx) * 0.06;
        cpy += (py - cpy) * 0.06;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(prog);
        gl.bindVertexArray(vao);
        gl.uniform1f(uTimeLoc, (now - t0) * 0.001);
        gl.uniform2f(uResLoc, canvas.width, canvas.height);
        gl.uniform2f(uPtrLoc, cpx, cpy);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        raf = window.requestAnimationFrame(draw);
      };
      const updateFrames = () => {
        if (raf) window.cancelAnimationFrame(raf);
        raf = visible && !document.hidden && !mq.matches ? requestAnimationFrame(draw) : 0;
        setFallback(mq.matches);
      };
      const visIo = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        updateFrames();
      }, { threshold: 0.01 });
      visIo.observe(canvas);
      document.addEventListener("visibilitychange", updateFrames);
      mq.addEventListener("change", updateFrames);
      updateFrames();

      teardownGl = () => {
        visIo.disconnect();
        document.removeEventListener("visibilitychange", updateFrames);
        mq.removeEventListener("change", updateFrames);
        window.removeEventListener("resize", resize);
        window.removeEventListener("pointermove", onMove);
        window.cancelAnimationFrame(raf);
        gl.deleteVertexArray(vao);
        gl.deleteProgram(prog);
      };
    };

    const nearObserver = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      nearObserver.disconnect();
      initGl();
    }, { rootMargin: "900px 0px" });
    nearObserver.observe(canvas);

    return () => {
      disposed = true;
      nearObserver.disconnect();
      teardownGl?.();
    };
  }, []);

  return (
    <section className="bp-lgc-section" aria-label="Call to action">
      <canvas ref={canvasRef} className="bp-lgc-canvas" aria-hidden="true" style={{ visibility: fallback ? "hidden" : "visible" }} />
      {fallback && (
        <div
          className="bp-lgc-canvas"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(ellipse at 38% 50%, rgba(0, 245, 160, 0.34), transparent 54%), radial-gradient(ellipse at 64% 48%, rgba(192, 132, 252, 0.34), rgba(103, 232, 249, 0.18) 46%, #06070B 78%)",
          }}
        />
      )}
      <div className="bp-lgc-fade-top" aria-hidden="true" />
      <div className="bp-lgc-fade-bottom" aria-hidden="true" />

      <div className="bp-lgc-content">
        <h2 className="bp-lgc-h2">Let your business flow.</h2>
        <p className="bp-lgc-p">
          Flat USD plans from $19–$99/mo with 0% booking commission and a 7-day free trial (100 AI credits, no card required) across Web, Windows, Android, Android TV, and Wear OS.
        </p>

        <div className="bp-lgc-actions">
          <Link
            prefetch={false}
            href="/signup"
            className="bp-lgc-glass-strong"
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = (((e.clientX - rect.left) / Math.max(1, rect.width)) * 100).toFixed(1);
              const y = (((e.clientY - rect.top) / Math.max(1, rect.height)) * 100).toFixed(1);
              e.currentTarget.style.setProperty("--lgc-mx", `${x}%`);
              e.currentTarget.style.setProperty("--lgc-my", `${y}%`);
            }}
          >
            <span>Start your 7-day trial</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
          <Link prefetch={false} href="/demo" className="bp-lgc-white-btn">
            <span>Book a demo</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
