export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function csv(name: string, rows: (string | number)[][]) {
  const lines = rows.map(row => row.map(value => {
    const cell = String(value);
    return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
  }).join(','));
  download(new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
}

export async function exportChart(svg: SVGSVGElement, title: string, name: string, format: 'svg' | 'png', legend: { color: string; label: string }[]) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
  const ns = 'http://www.w3.org/2000/svg';
  const addText = (label: string, x: number, y: number, color: string, size: number) => {
    const el = document.createElementNS(ns, 'text');
    el.setAttribute('x', String(x)); el.setAttribute('y', String(y));
    el.setAttribute('fill', color); el.setAttribute('font-size', String(size));
    el.textContent = label;
    clone.append(el);
  };
  const contentGroup = document.createElementNS(ns, 'g');
  const header = 36 + 18 * legend.length;
  const backdrop = document.createElementNS(ns, 'rect');
  backdrop.setAttribute('width', String(width)); backdrop.setAttribute('height', String(header + height));
  backdrop.setAttribute('fill', 'var(--chart-bg)');
  contentGroup.setAttribute('transform', `translate(0 ${header})`);
  contentGroup.append(...Array.from(clone.childNodes));
  clone.append(backdrop, contentGroup);
  addText(title, 16, 25, 'var(--text)', 15);
  legend.forEach(({ label, color }, i) => addText(`● ${label}`, 16, 44 + i * 18, color, 11));
  clone.setAttribute('viewBox', `0 0 ${width} ${height + header}`);
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height + header));
  clone.querySelectorAll('[data-interaction]').forEach(node => node.remove());
  const computed = getComputedStyle(svg);
  const content = new XMLSerializer().serializeToString(clone).replace(/var\((--[\w-]+)\)/g, (_, key) => computed.getPropertyValue(key).trim());
  const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
  if (format === 'svg') return download(blob, `${name}.svg`);
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = (height + header) * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器未提供画布。');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('PNG 生成失败。');
    download(png, `${name}.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
