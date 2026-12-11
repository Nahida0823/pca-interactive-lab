import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import katex from 'katex';
import { ChevronDown, Download, RotateCcw } from 'lucide-react';
import { digits } from './Chart';
import 'katex/dist/katex.min.css';

export function useSaved<T>(key: string, initial: T) {
  const id = `pca-lab:v1:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(id);
      return raw === null ? initial : JSON.parse(raw) as T;
    } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(id, JSON.stringify(value)); } catch { /* Browsing state remains usable. */ } }, [id, value]);
  return [value, setValue] as const;
}

export function Formula({ tex, inline = false }: { tex: string; inline?: boolean }) {
  const Tag = inline ? 'span' : 'div';
  return <Tag className={inline ? 'math-inline' : 'math'} dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, { displayMode: !inline, output: 'htmlAndMathml', throwOnError: false }) }}/>;
}

export function Slider({ label, value, min, max, step = 1, onChange, unit = '' }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void; unit?: string }) {
  return <label className="slider"><span>{label}<output>{digits(value, 3)}{unit}</output></span>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} style={{ backgroundImage: `linear-gradient(to right, var(--range) ${Math.max(0, Math.min(100, (value - min) / (max - min) * 100))}%, var(--track) 0)` }}/></label>;
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/><span>{label}</span></label>;
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <label className="select-field"><span>{label}</span><select aria-label={label} value={value} onChange={e => onChange(e.target.value as T)}>{options.map(([v, title]) => <option value={v} key={v}>{title}</option>)}</select></label>;
}

export function Card({ title, children, action, className = '' }: { title: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return <article className={`card panel ${className}`}><div className="card-head"><h3>{title}</h3>{action}</div>{children}</article>;
}

export function Reset({ action, text }: { action: () => void; text?: string }) {
  return <button className={text ? 'btn' : 'icon'} aria-label={text ?? '重置实验'} title={text ?? '重置实验'} onClick={action}><RotateCcw size={15}/>{text}</button>;
}

export function CSVButton({ action, text = '导出 CSV' }: { action: () => void; text?: string }) {
  return <button className="btn" onClick={action}><Download size={15}/>{text}</button>;
}

export function Metric({ label, value, color }: { label: string; value: ReactNode; color?: string }) {
  return <div className="metric"><div>{label}</div><strong style={{ color }}>{value}</strong></div>;
}
export const percent = (x: number) => `${(x * 100).toFixed(1)}%`;

export function Lesson({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return <details className="card lesson" open={open}><summary>{title}<ChevronDown size={17}/></summary><div>{children}</div></details>;
}

export function Table({ columns, rows, label }: { columns: string[]; rows: ReactNode[][]; label: string }) {
  return <div className="table-scroll"><table aria-label={label}><thead><tr>{columns.map(col => <th key={col}>{col}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>;
}
