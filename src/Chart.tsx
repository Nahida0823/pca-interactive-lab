import { useEffect, useId, useRef, useState } from 'react';
import type { PointerEvent as ReactEvent, ReactNode } from 'react';
import { Download, Maximize, Minus, Plus } from 'lucide-react';
import { exportChart } from './io';

export type Point = { x: number; y: number; label?: string; id?: number; color?: string; radius?: number };
export type Series = { color: string; label?: string; points: Point[]; kind?: 'dots' | 'line' | 'bars'; dash?: string; opacity?: number; width?: number; interactive?: boolean };
export type Bounds = [number, number, number, number];
export type Drag = { type: 'point'; index: number } | { type: 'angle' };
type Props = {
  title: string; series: Series[]; xLabel: string; yLabel: string; bounds?: Bounds; equal?: boolean;
  height?: number; onSelect?: (i: number) => void; onBackground?: (x: number, y: number) => void;
  startDrag?: (target: string | null, index: number | undefined, x: number, y: number) => Drag | undefined;
  onDrag?: (mode: Drag, x: number, y: number) => void; onDrop?: () => void;
  note?: ReactNode; suffix?: string; children?: ReactNode; legend?: Series[]; filename?: string;
};

export const colors = { data: 'var(--plot-data)', pc1: 'var(--plot-pc1)', pc2: 'var(--plot-pc2)', pc3: 'var(--plot-pc3)', muted: 'var(--plot-muted)', original: 'var(--plot-data)', recon: 'var(--plot-pc2)', loss: 'var(--plot-loss)' };
export const xy = (rows: number[][]) => rows.map(([x, y], id) => ({ x, y, id }));
export const path = (x: number[], y: number[]) => x.map((v, i) => ({ x: v, y: y[i] }));
export const line = (a: number[], b: number[], color: string, dash?: string, width?: number): Series => ({ kind: 'line', points: xy([a, b]), color, dash, width, interactive: false });
export const digits = (n: number, max = 3) => {
  if (!Number.isFinite(n)) return '—';
  if (n !== 0 && (Math.abs(n) >= 1e6 || Math.abs(n) < 10 ** -(max + 1))) return n.toExponential(2);
  const rounded = Number(n.toFixed(max));
  return String(rounded === 0 ? 0 : rounded);
};
export function boundsOf(points: Point[], padding = .12): Bounds {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const limits = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (!limits.every(Number.isFinite)) return [-1, 1, -1, 1];
  const xPad = (limits[1] - limits[0] || Math.max(1, Math.abs(limits[0]))) * padding;
  const yPad = (limits[3] - limits[2] || Math.max(1, Math.abs(limits[2]))) * padding;
  return [limits[0] - xPad, limits[1] + xPad, limits[2] - yPad, limits[3] + yPad];
}

function ticks(lo: number, hi: number, desired: number) {
  const rough = (hi - lo) / desired;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find(m => m * unit >= rough) ?? 10) * unit;
  const start = Math.ceil(lo / step - 1e-8), end = Math.floor(hi / step + 1e-8);
  return Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => (start + i) * step);
}

export function Chart({ title, series, xLabel, yLabel, bounds, equal, height = 345, onSelect, onBackground, startDrag, onDrag, onDrop, note, children, legend, filename, suffix }: Props) {
  const svg = useRef<SVGSVGElement>(null), frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(700);
  const [view, setView] = useState<Bounds>();
  const [hover, setHover] = useState<{ x: number; y: number; point: Point; name?: string }>();
  const [error, setError] = useState('');
  const drag = useRef<{ x: number; y: number; mode?: Drag; idx?: number; span: Bounds; moved: boolean } | null>(null);
  const id = useId();
  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(220, Math.round(entry.contentRect.width))));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const h = width < 450 ? Math.min(height, 290) : height;
  const left = 58, right = width - 18, top = 14, bottom = h - 46;
  const w = right - left, hh = bottom - top;
  let [a, b, c, d] = view ?? bounds ?? boundsOf(series.flatMap(s => s.points));
  if (equal) {
    const scale = Math.max((b - a) / w, (d - c) / hh);
    const midX = (a + b) / 2, midY = (c + d) / 2;
    [a, b, c, d] = [midX - scale * w / 2, midX + scale * w / 2, midY - scale * hh / 2, midY + scale * hh / 2];
  }
  const sx = (x: number) => left + (x - a) * w / (b - a);
  const sy = (y: number) => bottom - (y - c) * hh / (d - c);
  const wx = (px: number) => a + (px - left) * (b - a) / w;
  const wy = (py: number) => c + (bottom - py) * (d - c) / hh;
  const zoom = (z: number, x = (a + b) / 2, y = (c + d) / 2) => {
    const limits: Bounds = [x + (a - x) * z, x + (b - x) * z, y + (c - y) * z, y + (d - y) * z];
    if (limits[1] - limits[0] > 1e-10 && limits[1] - limits[0] < 1e12 && limits[3] > limits[2]) setView(limits);
    setHover(undefined);
  };
  useEffect(() => {
    const node = svg.current;
    if (!node) return;
    const wheel = (event: WheelEvent) => {
      if (!event.shiftKey) return;
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      zoom(event.deltaY > 0 ? 1.17 : .85, wx(event.clientX - rect.left), wy(event.clientY - rect.top));
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  });
  const local = (e: ReactEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const pointerDown = (e: ReactEvent<SVGSVGElement>) => {
    const [x, y] = local(e);
    if (x < left || x > right || y < top || y > bottom || e.button !== 0) return;
    const el = (e.target as Element).closest('rect[data-id]');
    let idx = el ? Number(el.getAttribute('data-id')) : undefined;
    let label = el?.getAttribute('data-point') ?? null;
    let distance = e.pointerType === 'touch' ? 12 : 7;
    for (const s of series) {
      if (s.interactive === false || s.kind === 'bars' || s.kind === 'line') continue;
      for (const point of s.points) {
        if (point.id === undefined) continue;
        const px = sx(point.x), py = sy(point.y);
        if (px < left || px > right || py < top || py > bottom) continue;
        const nearest = Math.hypot(px - x, py - y);
        if (nearest < distance) { idx = point.id; label = s.label ?? null; distance = nearest; }
      }
    }
    const mode = startDrag?.(label, idx, wx(x), wy(y));
    drag.current = { x, y, mode, idx, span: [a, b, c, d], moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const pointerMove = (e: ReactEvent<SVGSVGElement>) => {
    const [x, y] = local(e), op = drag.current;
    if (op) {
      if (Math.hypot(x - op.x, y - op.y) > 3) op.moved = true;
      if (!op.moved) return;
      setHover(undefined);
      if (op.mode) onDrag?.(op.mode, wx(x), wy(y));
      else {
        const [aa, bb, cc, dd] = op.span;
        const dx = (x - op.x) * (bb - aa) / w, dy = (y - op.y) * (dd - cc) / hh;
        setView([aa - dx, bb - dx, cc + dy, dd + dy]);
      }
      return;
    }
    if (x < left || x > right || y < top || y > bottom) return setHover(undefined);
    let best: typeof hover, limit = 15;
    for (const s of series) {
      if (s.interactive === false) continue;
      for (const point of s.points) {
        const px = sx(point.x), py = sy(point.y);
        const distance = s.kind === 'bars' && y >= py ? Math.abs(px - x) : Math.hypot(px - x, py - y);
        if (distance < limit && px >= left && px <= right && py >= top && py <= bottom) {
          best = { x: px, y: py, point, name: s.label };
          limit = distance;
        }
      }
    }
    setHover(best);
  };
  const finish = (e: ReactEvent<SVGSVGElement>, cancelled = false) => {
    const op = drag.current;
    drag.current = null;
    if (!op) return;
    onDrop?.();
    if (op.moved || cancelled) return;
    const [x, y] = local(e);
    if (op.idx !== undefined) onSelect?.(op.idx);
    else onBackground?.(wx(x), wy(y));
  };
  const save = (format: 'svg' | 'png') => {
    if (svg.current) void exportChart(svg.current, title, filename ?? title, format, legendSeries.flatMap(s => s.label ? [{ label: s.label, color: s.color }] : [])).then(() => setError('')).catch(() => setError('无法导出此图表，请重试。'));
  };
  const key = (label: string, icon: ReactNode, action: () => void) => <button className="icon" title={label} aria-label={label} onClick={action}>{icon}</button>;
  const legendSeries = legend ?? series.filter(s => s.label);
  return <article className="card chart-card">
    <div className="card-head"><h3>{title}</h3><div className="plot-tools">
      {key('放大', <Plus size={15}/>, () => zoom(.79))}{key('缩小', <Minus size={15}/>, () => zoom(1.27))}
      {key('重置视图', <Maximize size={14}/>, () => { setView(undefined); setHover(undefined); })}
      <details className="export-menu"><summary title="导出图表" aria-label="导出图表"><Download size={15}/></summary><div><button onClick={() => save('svg')}>SVG 矢量图</button><button onClick={() => save('png')}>PNG 图片</button></div></details>
    </div></div>
    {legendSeries.length > 0 && <div className="legend">{legendSeries.map((s, i) => <span key={i}><i className={s.kind === 'line' ? 'dash' : ''} style={{ background: s.color }}/>{s.label}</span>)}</div>}
    <div className="chart-frame" ref={frame}>
      <svg ref={svg} viewBox={`0 0 ${width} ${h}`} width="100%" height={h} aria-label={title} role="group" fontFamily="system-ui, sans-serif" fontSize="11" style={{ touchAction: startDrag ? 'none' : 'pan-y' }}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={finishPointer => finish(finishPointer)} onPointerCancel={e => finish(e, true)} onPointerLeave={() => setHover(undefined)}>
        <defs><clipPath id={id}><rect x={left} y={top} width={w} height={hh}/></clipPath></defs>
        <rect width={width} height={h} fill="var(--chart-bg)" rx="8"/>
        <rect x={left} y={top} width={w} height={hh} fill="none" stroke="var(--grid)"/>
        {ticks(a, b, width < 440 ? 4 : 8).map(t => <g key={t}><line x1={sx(t)} x2={sx(t)} y1={top} y2={bottom} stroke={t === 0 ? 'var(--axis)' : 'var(--grid)'}/><text x={sx(t)} y={bottom + 17} textAnchor="middle" fill="var(--muted)">{digits(t, 5)}</text></g>)}
        {ticks(c, d, 6).map(t => <g key={t}><line x1={left} x2={right} y1={sy(t)} y2={sy(t)} stroke={t === 0 ? 'var(--axis)' : 'var(--grid)'}/><text x={left - 9} y={sy(t) + 4} textAnchor="end" fill="var(--muted)">{digits(t, 4)}{suffix}</text></g>)}
        <text x={(left + right) / 2} y={h - 7} textAnchor="middle" fill="var(--muted)">{xLabel}</text>
        <text transform={`translate(13 ${(top + bottom) / 2}) rotate(-90)`} textAnchor="middle" fill="var(--muted)">{yLabel}</text>
        <g clipPath={`url(#${id})`}>
          {series.map((s, i) => <g key={i} opacity={s.opacity ?? 1}>
            {s.kind === 'line' ? <polyline points={s.points.map(p => `${sx(p.x)},${sy(p.y)}`).join(' ')} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash} strokeLinejoin="round" pointerEvents="none"/> :
              s.kind === 'bars' ? s.points.map((p, pi) => { const bw = Math.min(66, w / (b - a) * .55); return <rect key={pi} x={sx(p.x) - bw / 2} y={sy(p.y)} width={bw} height={Math.max(0, sy(0) - sy(p.y))} rx={4} fill={p.color ?? s.color} {...(p.id === undefined ? {} : { 'data-point': s.label ?? '', 'data-id': p.id, tabIndex: 0, role: 'button', 'aria-label': p.label })} onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && p.id !== undefined) { e.preventDefault(); onSelect?.(p.id); } }}/>; }) :
              s.points.map((p, pi) => <circle key={pi} cx={sx(p.x)} cy={sy(p.y)} r={p.radius ?? 4.4} fill={p.color ?? s.color} stroke={p.radius && p.radius > 6 ? 'var(--text)' : 'var(--chart-bg)'} strokeWidth={1.15}
                data-point={s.label ?? ''} data-id={s.interactive === false ? undefined : p.id} pointerEvents={s.interactive === false ? 'none' : undefined}
                tabIndex={onSelect && s.interactive !== false && p.id !== undefined ? 0 : undefined} role={onSelect && s.interactive !== false && p.id !== undefined ? 'button' : undefined}
                aria-label={p.label ?? (p.id === undefined ? undefined : `样本 ${p.id + 1}`)} onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && p.id !== undefined) { e.preventDefault(); onSelect?.(p.id); } }}/>)}</g>)}
        </g>
      </svg>
      {hover && <div className="plot-tooltip" style={{ left: Math.min(width - 118, hover.x + 9), top: Math.max(0, hover.y - 45) }}><b>{hover.point.label ?? hover.name}</b><span>{digits(hover.point.x)}, {digits(hover.point.y)}{suffix}</span></div>}
    </div>
    {(note || error || children) && <div className="chart-foot">{note}{children}{error && <div role="alert">{error}</div>}</div>}
  </article>;
}
