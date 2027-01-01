"use client";

/**
 * Barra de navegação Liquid Glass inspirada no Nimbus UI ("Waterline")
 * e adaptada à identidade visual, roteamento Next.js e acessibilidade do Minha Carteira.
 * Desenha a gota líquida interativa via shader WebGL leve (pausado quando fora da tela)
 * com fallback automático em CSS caso WebGL esteja indisponível.
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

export type NimbusFx =
  | "plane"
  | "drop"
  | "spin"
  | "glow"
  | "wave"
  | "pop"
  | "none";

export type LiquidNavItem = {
  label: string;
  href?: string;
  icon?: React.ReactNode;
  /** Micro-animação executada pelo ícone ao tocar no item */
  fx?: NimbusFx;
  /** Contador opcional exibido sobre o ícone (ex.: falhas em aberto) */
  badge?: number;
  /** Identificador opcional usado pelo tour guiado de onboarding para destacar o item no mobile */
  targetId?: string;
  /** Callback executado sempre ao clicar ou soltar após arrastar */
  onClick?: (event?: React.MouseEvent<HTMLElement>) => void;
  ariaExpanded?: boolean;
  ariaControls?: string;
  ariaHaspopup?: "menu" | "dialog" | "true";
};

export type LiquidNavbarProps = {
  items: LiquidNavItem[];
  defaultActive?: number;
  /** Índice ativo controlado (-1 oculta a gota ativa mantendo vidro e ondas) */
  active?: number;
  onChange?: (index: number, item: LiquidNavItem) => void;
  /** "light" para tema claro e "dark" para tema escuro */
  tone?: "light" | "dark";
  /** "horizontal" (ícone ao lado) ou "stacked" (ícone sobre rótulo no mobile) */
  layout?: "horizontal" | "stacked";
  /** Exibe apenas ícones (aplicável ao layout horizontal) */
  compact?: boolean;
  /** Faz a pílula ocupar 100% da largura disponível */
  fullWidth?: boolean;
  /** Som sintetizado suave ao tocar (sem arquivos de áudio externos) */
  sound?: boolean;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
};

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

const PAD = 14; // Margem extra do canvas para sombras e ondas ao redor da pílula

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

// Shader WebGL suave adaptado à paleta navy/teal/ciano (#012048, #015363, #00C7C4) do Minha Carteira
const FRAG = `precision highp float;
uniform vec2 uRes;uniform float uDpr;uniform float uTime;uniform vec4 uPill;
uniform vec4 uBlob[6];uniform float uSy[6];uniform vec4 uRip[6];uniform vec3 uMouse;uniform float uDark;uniform float uAmb;uniform float uDrag;
float sdRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sdCap(vec2 p,vec4 B,float sy){p-=B.xy;p.y/=sy;p.x=max(abs(p.x)-B.z,0.);return(length(p)-B.w)*min(1.,sy);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float dropD(vec2 p){float d=1e4;for(int i=0;i<6;i++){if(uBlob[i].w>.5){d=smin(d,sdCap(p,uBlob[i],uSy[i]),9.);}}return d;}
float pillD(vec2 p){vec2 h=uPill.zw*.5;return sdRB(p-uPill.xy-h,h,h.y);}
float lens(float d,float w){float t=clamp(-d/w,0.,1.);return sqrt(1.-(1.-t)*(1.-t));}
float waves(vec2 p){float w=0.;
 for(int i=0;i<6;i++){vec4 R=uRip[i];if(R.w>0.){float x=length(p-R.xy)-R.z*220.;w+=R.w*exp(-R.z*2.3)*sin(x*.28)*exp(-x*x/620.);}}
 vec2 m=p-uMouse.xy;w+=uMouse.z*2.0*exp(-dot(m,m)/1000.);
 w+=uAmb*(sin(p.x*.045+uTime*.75)*.20+sin(p.x*.11-uTime*.55+p.y*.2)*.10);return w;}
float H(vec2 p){float dp=pillD(p);return lens(dp,uPill.w*.36)*1.35+lens(dropD(p),11.+uDrag*3.)*(4.2+uDrag*1.4)+waves(p)*smoothstep(0.,7.,-dp);}
float caus(vec2 p,float t){vec2 q=p;float c=0.;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.1+t),cos(q.x*1.3-t*.7))*.5;c+=1./(1.+16.*abs(sin(q.x)*sin(q.y)));}return c/3.;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;
 float dp=pillD(p);float dd=dropD(p);
 float h0=H(p);vec3 n=normalize(vec3(h0-H(p+vec2(1.,0.)),h0-H(p+vec2(0.,1.)),1.));
 vec3 V=vec3(0.,0.,1.);
 float spec=pow(max(dot(reflect(-normalize(vec3(-.45,-.8,.85)),n),V),0.),75.);
 float spec2=pow(max(dot(reflect(-normalize(vec3(.6,.75,.7)),n),V),0.),24.)*.2;
 float fres=clamp((1.-n.z)*3.2,0.,1.);
 vec3 irid=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+fres*.6+p.x*.0022+uTime*.022));
 float pm=smoothstep(1.,-1.,dp);float dm=smoothstep(1.,-1.,dd)*mix(smoothstep(1.,-2.,dp),1.,uDrag);
 float sh=smoothstep(8.+uDrag*5.,-8.,dropD(p-vec2(0.,4.+uDrag*2.)))*(1.-dm)*mix(pm,1.,uDrag*.75)*(.08+.05*uDark+uDrag*.08);
 vec3 c=vec3(.004,.125,.282)*sh;float a=sh;
 float pa=clamp(pm*(fres*.26+spec*.5+spec2),0.,1.);
 c=mix(vec3(1.),irid,.22*fres)*pa+c*(1.-pa);a=pa+a*(1.-pa);
 float th=lens(dd,11.+uDrag*3.);
 float cs=caus((p+n.xy*th*9.)*.08,uTime*.65);
 vec3 tint=mix(vec3(.78,.96,.96),vec3(.16,.76,.78),uDark);
 float rim=dm*(1.-smoothstep(0.,7.+uDrag*2.,-dd));
 float cres=dm*smoothstep(.15,.6,dot(n.xy,normalize(vec2(.55,.85))))*smoothstep(0.,3.,-dd);
 float body=.5+.5*clamp(-n.y*2.4,-1.,1.);
 float da=dm*(.24+.12*body+uDrag*.06)*(1.-.18*uDark);vec3 dc=mix(tint,vec3(1.),body*.45+uDrag*.12);
 float la=rim*(.22+.08*uDark+uDrag*.2);vec3 lc=mix(vec3(.004,.44,.54),vec3(0.,.78,.77),uDark);dc=lc*la+dc*da*(1.-la);da=la+da*(1.-la);
 la=clamp(cres*(.38+uDrag*.14)+smoothstep(.65,1.,cs)*.13*th*dm,0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
 la=clamp(dm*(spec*(.65+uDrag*.25)+spec2*.3),0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
 la=dm*smoothstep(-2.-uDrag*1.2,0.,dd)*(.24+uDrag*.26);dc=mix(vec3(1.),irid,.16)*la+dc*(1.-la);da=la+da*(1.-la);
 c=dc+c*(1.-da);a=da+a*(1.-da);
 gl_FragColor=vec4(c,a);
}`;

const DRAG_THRESHOLD_PX = 6;

type DragGestureState = {
  pointerId: number;
  startX: number;
  startY: number;
  startIndex: number;
  isDragging: boolean;
  hoverIndex: number;
};

type Body = { x: number; v: number };
type Sat = { x: number; y: number; vx: number; vy: number; r: number; k: number };
type Rip = { x: number; y: number; age: number; amp: number };

type AudioContextWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

type GlContextBundle = {
  gl: WebGLRenderingContext;
  u: Record<string, WebGLUniformLocation | null>;
};

function makeState() {
  return {
    a: { x: 0, v: 0 } as Body,
    b: { x: 0, v: 0 } as Body,
    sy: { s: 1, v: 0 },
    lead: 0 as 0 | 1,
    lagFrom: 0,
    sats: [] as Sat[],
    rips: [] as Rip[],
    t: { x: 0, cy: 0, q: 0, r: 22 },
    q: 0,
    mouse: { x: 0, y: 0, s: 0, on: false },
    dragging: false,
    drag: 0,
    dragX: 0,
    moving: false,
    split: false,
    ready: false,
    hasActive: false,
    w: 0,
    h: 0,
    visible: true,
    reduce: false,
    raf: 0,
    last: 0,
    time: 0,
    dropTimer: null as number | null,
    glc: null as GlContextBundle | null,
  };
}

function initGL(canvas: HTMLCanvasElement): GlContextBundle | null {
  const gl = canvas.getContext("webgl", {
    premultipliedAlpha: true,
    alpha: true,
    antialias: false,
  });
  if (!gl) return null;

  const compileShader = (type: number, src: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const vs = compileShader(gl.VERTEX_SHADER, VERT);
  const fs = compileShader(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.useProgram(program);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const loc = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const u: Record<string, WebGLUniformLocation | null> = {};
  for (const name of [
    "uRes",
    "uDpr",
    "uTime",
    "uPill",
    "uBlob",
    "uSy",
    "uRip",
    "uMouse",
    "uDark",
    "uAmb",
    "uDrag",
  ]) {
    u[name] = gl.getUniformLocation(program, name);
  }
  return { gl, u };
}

function supportsRefraction(): boolean {
  if (typeof window === "undefined" || typeof CSS === "undefined") {
    return false;
  }
  const ua = navigator.userAgent;
  return (
    /Chrome\/|Chromium\/|Edg\//.test(ua) &&
    !/Firefox\//.test(ua) &&
    typeof CSS.supports === "function" &&
    CSS.supports("backdrop-filter", "url(#a)")
  );
}

export function LiquidNavbar({
  items,
  defaultActive = 0,
  active,
  onChange,
  tone = "light",
  layout = "horizontal",
  compact,
  fullWidth = false,
  sound = false,
  ariaLabel = "Navegação principal",
  className,
  style,
}: LiquidNavbarProps) {
  const router = useRouter();
  const rawId = React.useId();
  const filterId = `mc-liquid-refract-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const [inner, setInner] = React.useState(defaultActive);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const current = active ?? inner;
  const hasActive = current >= 0 && current < items.length;
  const visualActive = dragIndex !== null ? dragIndex : current;
  const isDraggingUi = dragIndex !== null;

  const navRef = React.useRef<HTMLElement>(null);
  const glassRef = React.useRef<HTMLSpanElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const dropRef = React.useRef<HTMLSpanElement>(null);
  const itemRefs = React.useRef<(HTMLElement | null)[]>([]);
  const iconRefs = React.useRef<(HTMLSpanElement | null)[]>([]);
  const audioRef = React.useRef<AudioContext | null>(null);
  const dragRef = React.useRef<DragGestureState | null>(null);
  const suppressClickRef = React.useRef(false);
  const st = React.useRef(makeState());

  const [fx, setFx] = React.useState({ i: -1, n: 0 });
  const dark = tone === "dark" ? 1 : 0;
  const darkRef = React.useRef(dark);

  const draw = React.useCallback(() => {
    const s = st.current;
    if (s.w <= 0 || s.h <= 0) return;

    const T = s.t;
    const sep = Math.abs(s.a.x - s.b.x);
    const thin = Math.min(sep / (2 * (s.q + T.r) || 1), 1);
    const r = T.r * (1 - 0.3 * thin);

    if (s.glc) {
      const { gl: g, u } = s.glc;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
      g.uniform2f(u.uRes, s.w + PAD * 2, s.h + PAD * 2);
      g.uniform1f(u.uDpr, dpr);
      g.uniform1f(u.uTime, s.time);
      g.uniform4f(u.uPill, PAD, PAD, s.w, s.h);

      const blobs = new Float32Array(24);
      const sy = new Float32Array(6).fill(1);
      if (s.hasActive || s.drag > 0.01) {
        const head = s.lead === 0 ? s.a : s.b;
        const tail = s.lead === 0 ? s.b : s.a;
        const dragBoost = 1 + s.drag * 0.08;
        blobs.set(
          [
            head.x,
            T.cy,
            s.q * (1 - 0.22 * thin) * dragBoost,
            T.r * (1 - 0.1 * thin) * dragBoost,
            tail.x,
            T.cy,
            s.q * (1 - 0.72 * thin) * dragBoost,
            T.r * (1 - 0.45 * thin) * dragBoost,
          ],
          0,
        );
        sy[0] = sy[1] = s.sy.s;
        s.sats.slice(0, 4).forEach((d, idx) => {
          blobs.set([d.x, d.y, 0, d.r], 8 + idx * 4);
        });
      }
      g.uniform4fv(u.uBlob, blobs);
      g.uniform1fv(u.uSy, sy);

      const rips = new Float32Array(24);
      s.rips.slice(-6).forEach((rip, idx) => {
        rips.set([rip.x, rip.y, rip.age, rip.amp], idx * 4);
      });
      g.uniform4fv(u.uRip, rips);
      g.uniform3f(u.uMouse, s.mouse.x, s.mouse.y, s.mouse.s);
      g.uniform1f(u.uDark, darkRef.current);
      g.uniform1f(u.uAmb, s.reduce ? 0 : 1);
      g.uniform1f(u.uDrag, s.drag);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      g.drawArrays(g.TRIANGLES, 0, 3);
    } else if (dropRef.current) {
      if (!s.hasActive && s.drag <= 0.01) {
        dropRef.current.style.opacity = "0";
      } else {
        const extraX = s.drag * 4;
        const left = Math.min(s.a.x, s.b.x) - s.q - r - PAD - extraX;
        const width = sep + 2 * (s.q + r) + extraX * 2;
        dropRef.current.style.opacity = "1";
        dropRef.current.style.width = `${width}px`;
        dropRef.current.style.transform = `translateX(${left}px) scaleY(${s.sy.s})`;
      }
    }
  }, []);

  const step = React.useCallback((dt: number, now: number) => {
    const s = st.current;
    const T = s.t;
    s.time += dt;

    const dragTarget = s.dragging ? 1 : 0;
    s.drag += (dragTarget - s.drag) * Math.min(1, dt * 15);
    if (Math.abs(dragTarget - s.drag) < 0.002) {
      s.drag = dragTarget;
    }

    if (s.hasActive || s.dragging) {
      s.q += (T.q - s.q) * Math.min(1, dt * 12);
      const bodies = [s.a, s.b];
      let still = !s.dragging && s.drag === 0;

      if (s.reduce) {
        const targetPos = s.dragging ? s.dragX : T.x;
        s.a.x = s.b.x = targetPos;
        s.a.v = s.b.v = 0;
        s.sy.s = s.dragging ? 1.12 : 1;
        s.sats = [];
      } else if (s.dragging) {
        // Acompanha o dedo com mola responsiva na frente e cauda líquida fluida atrás
        const targetX = s.dragX;
        const head = bodies[s.lead];
        const tail = bodies[1 - s.lead];
        head.v += (560 * (targetX - head.x) - 38 * head.v) * dt;
        head.x += head.v * dt;
        tail.v += (210 * (targetX - tail.x) - 24 * tail.v) * dt;
        tail.x += tail.v * dt;

        const lo = PAD + 4 + s.q + T.r - 6;
        const hi = PAD + s.w - 4 - s.q - T.r + 6;
        head.x = Math.max(lo, Math.min(hi, head.x));
        tail.x = Math.max(lo, Math.min(hi, tail.x));

        const speedFactor = Math.min(Math.abs(head.v) / 1400, 1);
        const syTarget = 1.22 - 0.05 * speedFactor;
        s.sy.v += (320 * (syTarget - s.sy.s) - 22 * s.sy.v) * dt;
        s.sy.s += s.sy.v * dt;
        s.sats = [];
      } else {
        bodies.forEach((body, idx) => {
          const lead = idx === s.lead;
          const k = lead ? 240 : 130;
          const c = lead ? 29 : 20;
          const factor = !lead && now < s.lagFrom ? 0.25 : 1;
          body.v += (k * (T.x - body.x) - c * body.v) * dt * factor;
          body.x += body.v * dt;

          const lo = PAD + 6 + s.q + T.r - 3;
          const hi = PAD + s.w - 6 - s.q - T.r + 3;
          if (body.x < lo || body.x > hi) {
            s.sy.v -= Math.min(Math.abs(body.v), 900) * 0.0008;
            body.x = Math.max(lo, Math.min(hi, body.x));
            body.v *= -0.15;
          }
          if (Math.abs(T.x - body.x) > 0.3 || Math.abs(body.v) > 3) {
            still = false;
          }
        });

        const leadBody = bodies[s.lead];
        const syTarget = 1 - 0.09 * Math.min(Math.abs(leadBody.v) / 1500, 1);
        s.sy.v += (260 * (syTarget - s.sy.s) - 14 * s.sy.v) * dt;
        s.sy.s += s.sy.v * dt;
        if (Math.abs(s.sy.s - 1) > 0.002 || Math.abs(s.sy.v) > 0.02) {
          still = false;
        }

        // Separa gotículas sutis apenas em saltos longos entre abas
        const sep = Math.abs(s.a.x - s.b.x);
        const r = T.r * (1 - 0.22 * Math.min(sep / (2 * (T.q + T.r) || 1), 1));
        if (!s.split && s.moving && sep - 2 * T.q - 2 * r > 12) {
          s.split = true;
          const lo = bodies[1 - s.lead];
          const hi = bodies[s.lead];
          [0.38, 0.64].forEach((ratio, idx) => {
            s.sats.push({
              x: lo.x + (hi.x - lo.x) * ratio + (Math.random() - 0.5) * 4,
              y: T.cy + (Math.random() - 0.5) * 6,
              vx: (lo.v + hi.v) * 0.45,
              vy: (Math.random() - 0.5) * 30,
              r: 3.4 + Math.random() * 1.6 - idx * 0.4,
              k: 95 + Math.random() * 75,
            });
          });
        }

        s.sats = s.sats.filter((droplet) => {
          droplet.vx += (droplet.k * (T.x - droplet.x) - 9 * droplet.vx) * dt;
          droplet.vy += (90 * (T.cy - droplet.y) - 7 * droplet.vy) * dt;
          droplet.x += droplet.vx * dt;
          droplet.y += droplet.vy * dt;
          droplet.x = Math.max(
            PAD + 8 + droplet.r,
            Math.min(PAD + s.w - 8 - droplet.r, droplet.x),
          );
          droplet.y = Math.max(
            T.cy - T.r + droplet.r,
            Math.min(T.cy + T.r - droplet.r, droplet.y),
          );
          if (Math.abs(T.x - droplet.x) < T.q + T.r * 0.5) {
            droplet.r -= dt * 26;
          }
          return droplet.r > 0.6;
        });
        if (s.sats.length > 0) still = false;
      }

      if (s.moving && still) {
        s.moving = false;
        if (s.split || !s.reduce) {
          s.rips.push({
            x: T.x,
            y: T.cy,
            age: 0,
            amp: s.split ? 0.6 : 0.35,
          });
        }
      }
    }

    s.rips.forEach((rip) => {
      rip.age += dt;
    });
    s.rips = s.rips.filter((rip) => rip.age < 2.4);

    const mouseTarget = s.mouse.on ? 1 : 0;
    s.mouse.s += (mouseTarget - s.mouse.s) * Math.min(1, dt * 7);
  }, []);

  const loop = React.useCallback(() => {
    const s = st.current;
    if (s.raf || s.w <= 0 || s.h <= 0) return;
    s.last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - s.last) / 1000, 1 / 30);
      s.last = now;
      step(dt, now);
      draw();

      const busy =
        s.dragging ||
        s.drag > 0.005 ||
        s.moving ||
        s.rips.length > 0 ||
        s.sats.length > 0 ||
        s.mouse.s > 0.01;
      if (s.visible && (!s.reduce || busy)) {
        s.raf = requestAnimationFrame(tick);
      } else {
        s.raf = 0;
      }
    };
    s.raf = requestAnimationFrame(tick);
  }, [draw, step]);

  const measure = React.useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;

    const s = st.current;
    s.w = nav.offsetWidth;
    s.h = nav.offsetHeight;
    if (s.w <= 0 || s.h <= 0) return;

    const cv = canvasRef.current;
    if (cv) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = s.w + PAD * 2;
      const height = s.h + PAD * 2;
      if (
        cv.width !== Math.round(width * dpr) ||
        cv.height !== Math.round(height * dpr)
      ) {
        cv.width = Math.round(width * dpr);
        cv.height = Math.round(height * dpr);
        cv.style.width = `${width}px`;
        cv.style.height = `${height}px`;
      }
    }

    const el = hasActive ? itemRefs.current[current] : null;
    if (!el) {
      s.hasActive = false;
      s.moving = false;
      s.sats = [];
      draw();
      loop();
      return;
    }

    const wasActive = s.hasActive;
    s.hasActive = true;

    const T = s.t;
    T.r = el.offsetHeight / 2;
    T.q = Math.max(0, el.offsetWidth / 2 - T.r);
    T.cy = PAD + el.offsetTop + el.offsetHeight / 2;
    const nx = PAD + el.offsetLeft + el.offsetWidth / 2;

    if (!s.ready || !wasActive) {
      s.a.x = s.b.x = nx;
      s.a.v = s.b.v = 0;
      s.q = T.q;
      s.ready = true;
      if (!wasActive && !s.reduce) {
        s.rips.push({ x: nx, y: T.cy, age: 0, amp: 0.35 });
      }
    } else if (Math.abs(nx - T.x) > 0.5) {
      s.lead = Math.abs(nx - s.a.x) <= Math.abs(nx - s.b.x) ? 0 : 1;
      s.lagFrom = performance.now() + 35;
      s.moving = true;
      s.split = false;
    }
    T.x = nx;
    draw();
    loop();
  }, [current, draw, hasActive, loop]);

  const measureRef = React.useRef(measure);

  useIsomorphicLayoutEffect(() => {
    measureRef.current = measure;
    measure();
  }, [measure, items.length, compact, layout, fullWidth]);

  React.useEffect(() => {
    darkRef.current = dark;
    draw();
    loop();
  }, [dark, draw, loop]);

  React.useEffect(() => {
    const nav = navRef.current;
    const glass = glassRef.current;
    const cv = canvasRef.current;
    const s = st.current;

    const canRefract = supportsRefraction();
    if (nav) {
      nav.dataset.refract = canRefract ? "on" : "off";
    }
    if (glass && canRefract) {
      glass.style.setProperty("--mc-ln-refract-filter", `url(#${filterId})`);
    }

    const reducedMotionQuery = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    );
    s.reduce = Boolean(reducedMotionQuery?.matches);
    const handleReducedMotionChange = (event: MediaQueryListEvent) => {
      s.reduce = event.matches;
      draw();
      loop();
    };
    reducedMotionQuery?.addEventListener("change", handleReducedMotionChange);

    s.glc = cv ? initGL(cv) : null;
    if (nav) {
      nav.dataset.gl = s.glc ? "on" : "off";
    }

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      s.glc = null;
      if (nav) {
        nav.dataset.gl = "off";
      }
      draw();
    };
    cv?.addEventListener("webglcontextlost", handleContextLost);

    const io = new IntersectionObserver(([entry]) => {
      s.visible = Boolean(entry?.isIntersecting);
      if (s.visible) {
        measureRef.current();
      }
    });
    if (nav) io.observe(nav);

    const handleVisibility = () => {
      s.visible = document.visibilityState === "visible";
      if (s.visible) loop();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    measureRef.current();

    return () => {
      reducedMotionQuery?.removeEventListener(
        "change",
        handleReducedMotionChange,
      );
      cv?.removeEventListener("webglcontextlost", handleContextLost);
      io.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      if (s.dropTimer !== null) {
        window.clearTimeout(s.dropTimer);
        s.dropTimer = null;
      }
    };
  }, [draw, filterId, loop]);

  React.useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const s = st.current;
    let lastW = -1;
    const ro = new ResizeObserver(() => {
      const width = nav.offsetWidth;
      if (width !== lastW) {
        lastW = width;
        s.ready = false;
        measureRef.current();
      }
    });
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);

  const toLocalCoords = (clientX: number, clientY: number) => {
    const nav = navRef.current;
    if (!nav) return { x: PAD, y: PAD };
    const rect = nav.getBoundingClientRect();
    return { x: clientX - rect.left + PAD, y: clientY - rect.top + PAD };
  };

  const ripple = (x: number, y: number, amp: number) => {
    const s = st.current;
    if (s.reduce) return;
    s.rips.push({ x, y, age: 0, amp });
    loop();
  };

  const iconCenter = (idx: number) => {
    const el = iconRefs.current[idx];
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return toLocalCoords(rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const playPlip = () => {
    if (!sound) return;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as AudioContextWindow).webkitAudioContext;
      if (!AudioCtor) return;
      const ctx = (audioRef.current ||= new AudioCtor());
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(420 + Math.random() * 80, now);
      osc.frequency.exponentialRampToValueAtTime(1500, now + 0.07);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Ignora bloqueios de áudio do navegador
    }
  };

  const select = (
    idx: number,
    event?: React.MouseEvent<HTMLElement>,
  ) => {
    const item = items[idx];
    if (!item) return;

    const kind = item.fx ?? (item.icon ? "pop" : "none");
    setFx((prev) => ({ i: idx, n: prev.n + 1 }));
    playPlip();

    const center = iconCenter(idx);
    if (center && kind === "drop") {
      if (st.current.dropTimer !== null) {
        window.clearTimeout(st.current.dropTimer);
      }
      st.current.dropTimer = window.setTimeout(() => {
        ripple(center.x, st.current.t.cy, 1.4);
      }, 430);
    }
    if (center && kind === "plane") {
      ripple(center.x, center.y, 0.6);
    }

    if (event) {
      item.onClick?.(event);
    }

    if (idx !== current) {
      if (active === undefined) {
        setInner(idx);
      }
      onChange?.(idx, item);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (items.length === 0) return;
    event.preventDefault();
    const base = hasActive ? current : event.key === "ArrowRight" ? -1 : 0;
    const next =
      (base + (event.key === "ArrowRight" ? 1 : -1) + items.length) %
      items.length;
    itemRefs.current[next]?.focus();
  };

  const hitTestItem = (clientX: number): number => {
    let bestIdx = 0;
    let bestDist = Infinity;

    for (let idx = 0; idx < items.length; idx += 1) {
      const el = itemRefs.current[idx];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) {
        return idx;
      }
      const center = rect.left + rect.width / 2;
      const dist = Math.abs(clientX - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    }

    return bestIdx;
  };

  const clampDragX = (rawLocalX: number): number => {
    const firstEl = itemRefs.current[0];
    const lastEl = itemRefs.current[items.length - 1];
    if (!firstEl || !lastEl) return rawLocalX;

    const minX = PAD + firstEl.offsetLeft + firstEl.offsetWidth / 2;
    const maxX = PAD + lastEl.offsetLeft + lastEl.offsetWidth / 2;

    if (rawLocalX < minX) {
      return minX - Math.min(8, (minX - rawLocalX) * 0.18);
    }
    if (rawLocalX > maxX) {
      return maxX + Math.min(8, (rawLocalX - maxX) * 0.18);
    }
    return rawLocalX;
  };

  const syncTargetMetricsForItem = (idx: number) => {
    const el = itemRefs.current[idx];
    if (!el) return;
    const s = st.current;
    s.t.r = el.offsetHeight / 2;
    s.t.q = Math.max(0, el.offsetWidth / 2 - s.t.r);
    s.t.cy = PAD + el.offsetTop + el.offsetHeight / 2;
    s.t.x = PAD + el.offsetLeft + el.offsetWidth / 2;
  };

  const commitDragSelection = (targetIdx: number) => {
    const item = items[targetIdx];
    if (!item) return;

    syncTargetMetricsForItem(targetIdx);
    const s = st.current;
    s.hasActive = true;
    s.moving = true;
    s.split = false;
    s.lead = Math.abs(s.t.x - s.a.x) <= Math.abs(s.t.x - s.b.x) ? 0 : 1;
    s.lagFrom = performance.now() + 20;

    if (targetIdx === current) {
      ripple(s.t.x, s.t.cy, 0.28);
      loop();
      return;
    }

    const kind = item.fx ?? (item.icon ? "pop" : "none");
    setFx((prev) => ({ i: targetIdx, n: prev.n + 1 }));
    playPlip();
    ripple(s.t.x, s.t.cy, 0.45);

    const center = iconCenter(targetIdx);
    if (center && kind === "drop") {
      if (st.current.dropTimer !== null) {
        window.clearTimeout(st.current.dropTimer);
      }
      st.current.dropTimer = window.setTimeout(() => {
        ripple(center.x, st.current.t.cy, 1.4);
      }, 430);
    }

    item.onClick?.();

    if (active === undefined) {
      setInner(targetIdx);
    }
    onChange?.(targetIdx, item);

    if (item.href) {
      router.push(item.href);
    }
    loop();
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (items.length === 0) return;

    const pos = toLocalCoords(event.clientX, event.clientY);
    ripple(pos.x, pos.y, 0.35);

    const startIndex = hitTestItem(event.clientX);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startIndex,
      isDragging: false,
      hoverIndex: startIndex,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const pos = toLocalCoords(event.clientX, event.clientY);
    const s = st.current;
    const drag = dragRef.current;

    if (drag && drag.pointerId === event.pointerId) {
      const dx = Math.abs(event.clientX - drag.startX);

      if (!drag.isDragging && dx >= DRAG_THRESHOLD_PX) {
        drag.isDragging = true;
        try {
          navRef.current?.setPointerCapture(event.pointerId);
        } catch {
          // Ignora se o navegador não suportar captura para este ponteiro
        }

        const clampedX = clampDragX(pos.x);
        const targetIdx = hitTestItem(event.clientX);
        drag.hoverIndex = targetIdx;
        syncTargetMetricsForItem(targetIdx);

        if (!s.hasActive || !s.ready) {
          s.a.x = s.b.x = clampedX;
          s.a.v = s.b.v = 0;
          s.q = s.t.q;
          s.ready = true;
        }
        s.hasActive = true;
        s.dragging = true;
        s.dragX = clampedX;
        s.moving = false;
        s.split = false;
        s.lead = Math.abs(clampedX - s.a.x) <= Math.abs(clampedX - s.b.x) ? 0 : 1;
        setDragIndex(targetIdx);
      }

      if (drag.isDragging) {
        const clampedX = clampDragX(pos.x);
        const prevDragX = s.dragX;
        s.dragX = clampedX;
        if (Math.abs(clampedX - prevDragX) > 0.5) {
          s.lead = clampedX >= prevDragX ? 0 : 1;
        }
        s.mouse.x = clampedX;
        s.mouse.y = s.t.cy;
        s.mouse.on = true;

        const nextHoverIndex = hitTestItem(event.clientX);
        if (nextHoverIndex !== drag.hoverIndex) {
          drag.hoverIndex = nextHoverIndex;
          syncTargetMetricsForItem(nextHoverIndex);
          setDragIndex(nextHoverIndex);
          ripple(clampedX, s.t.cy, 0.22);
          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            try {
              navigator.vibrate(6);
            } catch {
              // Ignora navegadores que bloqueiam vibração
            }
          }
        }
        loop();
        return;
      }
    }

    if (event.pointerType !== "mouse") return;
    s.mouse.x = pos.x;
    s.mouse.y = pos.y;
    s.mouse.on = true;
    loop();
  };

  const finishDrag = (
    event: React.PointerEvent<HTMLElement>,
    commit: boolean,
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (!drag.isDragging) return;

    try {
      if (navRef.current?.hasPointerCapture(event.pointerId)) {
        navRef.current.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignora erro ao liberar captura de ponteiro
    }

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    const s = st.current;
    s.dragging = false;
    s.mouse.on = false;
    setDragIndex(null);

    if (commit) {
      commitDragSelection(drag.hoverIndex);
    } else {
      if (hasActive) {
        syncTargetMetricsForItem(current);
        s.moving = true;
      } else {
        s.hasActive = false;
      }
      loop();
    }
  };

  return (
    <nav
      ref={navRef}
      className={cn("mc-liquid-nav", className)}
      data-tone={tone}
      data-layout={layout}
      data-full-width={fullWidth ? "true" : undefined}
      data-compact={compact === undefined ? undefined : String(compact)}
      data-dragging={isDraggingUi ? "true" : undefined}
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      onClickCapture={(event) => {
        if (suppressClickRef.current) {
          suppressClickRef.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => finishDrag(event, true)}
      onPointerCancel={(event) => finishDrag(event, false)}
      onPointerLeave={() => {
        if (!st.current.dragging) {
          st.current.mouse.on = false;
          loop();
        }
      }}
      style={style}
    >
      <svg
        width="0"
        height="0"
        className="pointer-events-none absolute"
        aria-hidden="true"
      >
        <filter
          id={filterId}
          x="0"
          y="0"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.006 0.02"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="soft"
            scale="8"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>

      <span ref={glassRef} className="mc-liquid-glass" aria-hidden="true" />
      <canvas ref={canvasRef} className="mc-liquid-water" aria-hidden="true" />
      <span ref={dropRef} className="mc-liquid-drop" aria-hidden="true" />

      {items.map((item, idx) => {
        const kind = item.fx ?? "pop";
        const playing = fx.i === idx && kind !== "none";
        const isCurrent = idx === current;
        const isVisualActive = idx === visualActive;
        const badgeCount =
          typeof item.badge === "number" && item.badge > 0 ? item.badge : 0;

        const content = (
          <>
            {item.icon ? (
              <span
                className="mc-liquid-ico"
                key={playing ? fx.n : 0}
                data-fx={playing ? kind : undefined}
                ref={(el) => {
                  iconRefs.current[idx] = el;
                }}
              >
                {item.icon}
                {badgeCount > 0 ? (
                  <span
                    aria-label={`${badgeCount} pendências`}
                    className="absolute -top-1.5 -right-2.5 inline-flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold leading-4 text-white shadow-xs"
                  >
                    {badgeCount > 99 ? "99+" : badgeCount}
                  </span>
                ) : null}
              </span>
            ) : null}
            <span className="mc-liquid-label">{item.label}</span>
          </>
        );

        if (item.href) {
          return (
            <Link
              key={`${item.label}-${idx}`}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              href={item.href}
              draggable={false}
              data-onboarding-target={item.targetId}
              className="mc-liquid-item"
              data-active={isVisualActive ? "true" : undefined}
              aria-current={isCurrent ? "page" : undefined}
              aria-label={item.label}
              onClick={(event) => select(idx, event)}
            >
              {content}
            </Link>
          );
        }

        return (
          <button
            key={`${item.label}-${idx}`}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            type="button"
            data-onboarding-target={item.targetId}
            className="mc-liquid-item"
            data-active={isVisualActive ? "true" : undefined}
            aria-label={item.label}
            aria-expanded={item.ariaExpanded}
            aria-controls={item.ariaControls}
            aria-haspopup={item.ariaHaspopup}
            onClick={(event) => select(idx, event)}
          >
            {content}
          </button>
        );
      })}
    </nav>
  );
}

/** Alias de compatibilidade com registros que importam `{ Component }` */
export { LiquidNavbar as Component };

export default LiquidNavbar;
