import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { getState } from '../app';
import { getScene, SCENE_H, type SceneId } from './scenes';

/** Metres scrolled so far. Kept here so changing tabs does not jump the scenery. */
const trip = { px: 0, crank: 0.9 };

/**
 * The landscape behind a ride. While `moving`, it scrolls at the rider's speed and the legs
 * turn at the real cadence; otherwise nothing runs.
 */
export function SceneView({
  id,
  moving = false,
  rider = true,
  children,
}: {
  id: SceneId;
  moving?: boolean;
  rider?: boolean;
  children?: ReactNode;
}) {
  const scene = getScene(id);
  const box = useRef<HTMLDivElement>(null);
  const target = useRef(moving);
  target.current = moving;

  useEffect(() => {
    const el = box.current!;
    const layers = [...el.querySelectorAll<HTMLElement>('[data-pace]')];
    let height = el.clientHeight;
    let width = el.clientWidth;
    const place = () => {
      for (const l of layers) {
        const tile = l.dataset.width ? (height * Number(l.dataset.width)) / SCENE_H : 48;
        const moved = trip.px * Number(l.dataset.pace);
        let x = -(moved % tile);
        if (l.dataset.single) {
          // One landmark: starts right of the rider, leaves on the left, comes back from the right.
          const loop = width + tile;
          x = ((((width * 0.68 + tile / 2 - moved) % loop) + loop) % loop) - tile;
        }
        l.style.transform = `translate3d(${x}px,0,0)`;
      }
      const svg = el.querySelector<SVGSVGElement>('.cyclist');
      if (svg) pose(svg, trip.crank, trip.px);
    };
    const resize = new ResizeObserver(() => {
      height = el.clientHeight;
      width = el.clientWidth;
      place();
    });
    resize.observe(el);
    place();

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let last = 0;
    let kmh = 0;
    let rpm = 0;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const live = target.current ? getState().live : null;
      const ease = Math.min(1, dt * 3);
      kmh += ((live?.kmh ?? 0) - kmh) * ease;
      rpm += ((live?.rpm ?? 0) - rpm) * ease;
      trip.px += kmh * 8 * dt;
      trip.crank += (rpm / 60) * Math.PI * 2 * dt;
      place();
      frame = target.current || kmh > 0.3 ? requestAnimationFrame(step) : 0;
    };
    if (moving && !still) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [id, moving]);

  const { orb } = scene;
  return (
    <div ref={box} className="scene" style={{ background: scene.sky, '--ground': scene.ground } as CSSProperties}>
      <div aria-hidden="true">
        {scene.stars && <div className="scene-stars" />}
        {orb && (
          <div
            className={`scene-orb${orb.kind ? ` scene-${orb.kind}` : ''}`}
            style={{ left: `${orb.x}%`, top: `${orb.y}%`, width: `${orb.r * 2}cqh`, background: orb.color, '--orb': orb.color } as CSSProperties}
          />
        )}
        {scene.layers.map((l, i) => (
          <div
            key={i}
            className="scene-layer"
            data-pace={l.pace}
            data-width={l.width}
            data-single={l.single}
            style={{ backgroundImage: l.image, width: `calc(${l.single ? 0 : 100}% + ${(l.width / SCENE_H) * 100}cqh)` }}
          />
        ))}
        <div className="scene-road">
          <div data-pace={1} />
        </div>
        {rider && <Cyclist />}
      </div>
      {children}
    </div>
  );
}

const HIP = [45, 33] as const;
const CRANK = [54, 67] as const;
const THIGH = 22;
const SHIN = 23;

/** Knee position for a foot at the end of a crank arm, bending forwards. */
function leg(angle: number): string {
  const fx = CRANK[0] + Math.cos(angle) * 9;
  const fy = CRANK[1] + Math.sin(angle) * 9;
  const dx = fx - HIP[0];
  const dy = fy - HIP[1];
  const d = Math.min(Math.hypot(dx, dy), THIGH + SHIN - 0.01);
  const a = (THIGH ** 2 - SHIN ** 2 + d ** 2) / (2 * d);
  const h = Math.sqrt(Math.max(0, THIGH ** 2 - a ** 2));
  const kx = HIP[0] + (a * dx + h * dy) / d;
  const ky = HIP[1] + (a * dy - h * dx) / d;
  const f = (n: number) => n.toFixed(1);
  return `M${HIP[0]} ${HIP[1]}L${f(kx)} ${f(ky)}L${f(fx)} ${f(fy - 2)}l6 1`;
}

function pose(svg: SVGSVGElement, angle: number, px: number): void {
  const [far, near] = svg.querySelectorAll('.leg');
  near?.setAttribute('d', leg(angle));
  far?.setAttribute('d', leg(angle + Math.PI));
  svg.querySelector('.crank')?.setAttribute('transform', `rotate(${(angle * 180) / Math.PI} ${CRANK[0]} ${CRANK[1]})`);
  for (const [i, w] of svg.querySelectorAll('.wheel').entries()) {
    w.setAttribute('transform', `rotate(${(px / 0.3) % 360} ${i ? 91 : 23} 69)`);
  }
}

const wheel = (x: number) => (
  <g className="wheel">
    <circle cx={x} cy="69" r="18" />
    <path d={`M${x - 18} 69h36M${x} 51v36M${x - 12.7} 56.3l25.4 25.4M${x + 12.7} 56.3l-25.4 25.4`} />
  </g>
);

/** Rides towards the right, in the rider's colour. */
function Cyclist() {
  return (
    <svg className="cyclist" viewBox="0 0 114 90">
      <path className="leg leg-far" d={leg(0.9 + Math.PI)} />
      {wheel(23)}
      {wheel(91)}
      <path className="frame" d="M23 69L45 45 54 67ZM45 45H80L54 67M80 45L91 69M43 38L45 45M80 45L78 35 88 34" />
      <g className="crank">
        <path className="frame" d="M45 67H63" />
      </g>
      <path className="leg" d={leg(0.9)} />
      <path className="torso" d="M46 31Q50 17 67 17" />
      <path className="arm" d="M67 18L74 31 87 33" />
      <circle className="head" cx="76" cy="9" r="6" />
      <path className="helmet" d="M67 8Q69-1 78 0 85 2 85 8Z" />
    </svg>
  );
}
