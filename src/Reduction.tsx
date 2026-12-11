import { useMemo } from 'react';
import { Chart, boundsOf, colors, digits, line, xy } from './Chart';
import type { Point, Series } from './Chart';
import { fit, mean, reconstruct, residual, sum } from './pca';
import type { PCA } from './pca';
import { direction, generate3D } from './simulate';
import { Card, CSVButton, Formula, Lesson, Metric, Reset, Select, Slider, Table, percent, useSaved } from './ui';
import { csv } from './io';

export function projectPoint([x, y = 0, z = 0]: number[], yaw: number, pitch: number) {
  const [a, b] = direction(yaw), [c, d] = direction(pitch);
  return [a * x + b * z, c * y - d * (-b * x + a * z)];
}

export function cameraPoints(rows: number[][], yaw: number, pitch: number, labels = ['X₁', 'X₂', 'X₃']): Point[] {
  return rows.map((row, id) => {
    const [x, y] = projectPoint(row, yaw, pitch);
    return { x, y, id, label: `#${id + 1} · ${row.map((v, i) => `${labels[i]}=${digits(v)}`).join(' · ')}` };
  });
}

function useData(data: number[][], type: string, seed: number) {
  return useMemo(() => type === '3' ? generate3D(seed) : data, [data, seed, type]);
}

export function Scree({ data, spectral }: { data: number[][]; spectral: PCA }) {
  const [source, setSource] = useSaved<'2' | '3' | 'spec'>('scree-source', '3');
  const [storedK, setK] = useSaved('scree-k', 1);
  const [threshold, setThreshold] = useSaved<'80' | '90' | '95' | '99'>('scree-threshold', '90');
  const rows = useData(data, source, 97);
  const base = useMemo(() => fit(rows), [rows]);
  const p = source === 'spec' ? spectral : base;
  const k = Math.min(storedK, p.vectors.length);
  const retained = sum(p.ratios.slice(0, k));
  const error = residual(p, k);
  const cumulative = p.ratios.map((_, i) => sum(p.ratios.slice(0, i + 1)));
  const needed = cumulative.findIndex(v => v + 1e-12 >= Number(threshold) / 100) + 1;
  const end = p.vectors.length + .55;
  const set = (i: number) => setK(i + 1);
  const row = (v: number, i: number) => ({ x: i + 1, y: v, id: i, label: `PC${i + 1}`, color: i < k ? colors.pc1 : colors.muted });
  return <>
    <Card title="主成分选择" action={<Reset action={() => { setSource('3'); setK(1); setThreshold('90'); }}/>}>
      <div className="form-grid three"><Select label="数据集" value={source} options={ [['2', '共享二维样本'], ['3', '三维样本'], ['spec', '星系模拟光谱']] } onChange={setSource}/><Slider label="保留主成分 k" value={k} min={0} max={p.vectors.length} onChange={setK}/><Select label="累计方差参考阈值" value={threshold} options={ [['80', '80%'], ['90', '90%'], ['95', '95%'], ['99', '99%']] } onChange={setThreshold}/></div>
      <div className="metrics four"><Metric label="保留方差" value={p.total ? percent(retained) : '—'} color="var(--teal)"/><Metric label="舍弃方差" value={p.total ? percent(1 - retained) : '—'}/><Metric label="重构平方误差 SSE" value={digits(error)}/><Metric label={`达到 ${threshold}% 的最小 k`} value={needed || '—'}/></div>
    </Card>
    <div className="even-grid">
      <Chart title="碎石图 · Scree plot" height={317} xLabel="主成分序号" yLabel="特征值 λ" bounds={[.45, end, 0, Math.max(.001, p.eigenvalues[0] * 1.2)]} onSelect={set}
        series={[{ color: colors.pc1, label: '保留成分', kind: 'bars', points: p.eigenvalues.map(row) }, { color: colors.muted, label: '舍弃成分', points: [] }]} note="点击柱形，将该成分及其之前的成分纳入重构。"/>
      <Chart title="累计方差解释率" height={317} xLabel="主成分序号" yLabel="累计解释率" suffix="%" bounds={[.45, end, 0, 105]} onSelect={set}
        series={[{ color: colors.pc2, kind: 'line', label: '累计解释率', points: cumulative.map((v, i) => row(v * 100, i)) }, { color: colors.pc2, points: cumulative.map((v, i) => ({ ...row(v * 100, i), radius: i + 1 === k ? 7 : 3.2 })) }, { ...line([.45, +threshold], [end, +threshold], colors.pc3, '6 5'), label: `${threshold}% 参考线` }]}/>
    </div>
    <Card title="方差解释明细" action={<CSVButton action={() => csv('pca-方差解释率', [['PC', 'eigenvalue', 'ratio', 'cumulative'], ...p.eigenvalues.map((x, i) => [i + 1, x, p.ratios[i], cumulative[i]])])}/>}>
      <Table label="方差解释明细" columns={['主成分', '特征值', '单项解释率', '累计解释率', '状态']} rows={p.eigenvalues.map((x, i) => [`PC${i + 1}`, digits(x), p.total ? percent(p.ratios[i]) : '—', p.total ? percent(cumulative[i]) : '—', i < k ? '保留' : '舍弃'])}/>
    </Card>
    <Lesson title="参考阈值与成分选择"><p>碎石图展示按大小排列的特征值。累计比例衡量保留子空间覆盖的总方差，常见阈值适合做对照。预测与分类任务可用独立验证集评估 k。物理任务还应检查特征谱、噪声和已知物理量。高方差可能主要来自整体亮度、尘埃或少量异常样本，低方差也可能承载类别信息。</p><Formula tex={String.raw`r_j=\frac{\lambda_j}{\sum_i\lambda_i},\quad R_k=\sum_{j=1}^k r_j,\quad \|X_c-T_kV_k^\top\|_F^2=(n-1)\sum_{j>k}\lambda_j`}/></Lesson>
  </>;
}

export function Reduction({ data }: { data: number[][] }) {
  const [type, setType] = useSaved<'2' | '3'>('reduction-source', '3');
  const [storedK, setK] = useSaved('reduction-k', 1);
  const [yaw, setYaw] = useSaved('reduction-yaw', 28);
  const [pitch, setPitch] = useSaved('reduction-pitch', 20);
  const [seed, setSeed] = useSaved('reduction-seed', 97);
  const rows = useData(data, type, seed);
  const p = useMemo(() => fit(rows), [rows]);
  const [d, k] = [p.vectors.length, Math.min(storedK, p.vectors.length)];
  const use3D = type === '3';
  const recovered = p.scores.map(row => reconstruct(p, row, k));
  const reduced = p.scores.map(r => r.map((v, i) => i < k ? v : 0));
  const error = residual(p, k);
  const map = (r: number[][], plot3d = use3D) => plot3d ? cameraPoints(r, yaw, pitch) : xy(r);
  const points = map(rows), recon = map(recovered);
  const space = boundsOf([...points, ...recon], .14);
  const scorePoints = use3D ? cameraPoints(p.scores, yaw, pitch, ['PC1', 'PC2', 'PC3']) : xy(p.scores);
  const reducedPoints = k === 3 ? cameraPoints(reduced, yaw, pitch, ['PC1', 'PC2', 'PC3']) : xy(reduced);
  const squared = rows.map((r, i) => sum(r.map((v, j) => (v - recovered[i][j]) ** 2)));
  const dims = rows[0].map((_, i) => i + 1);
  return <>
    <Card title="降维参数" action={<Reset action={() => { setType('3'); setK(1); setYaw(28); setPitch(20); setSeed(97); }}/>}>
      <div className="form-grid"><Select label="原始维数" value={type} options={ [['2', '二维共享样本'], ['3', '三维模拟样本']] } onChange={setType}/><Slider label="保留主成分 k" value={k} min={0} max={d} onChange={setK}/></div>
      {use3D && <div className="form-grid"><Slider label="三维视角 · 方位" value={yaw} min={-180} max={180} unit="°" onChange={setYaw}/><Slider label="三维视角 · 俯仰" value={pitch} min={-85} max={85} unit="°" onChange={setPitch}/></div>}
      <div className="metrics four"><Metric label="原始 → 保留维数" value={`${d} → ${k}`}/><Metric label="总平方误差 SSE" value={digits(error)} color="var(--teal)"/><Metric label="每样本平均平方误差" value={digits(mean(squared))}/><Metric label="舍弃特征值之和 × (n−1)" value={digits(sum(p.eigenvalues.slice(k)) * (rows.length - 1))}/></div>
      <div className="actions">{use3D && <button className="btn" onClick={() => setSeed(seed + 1)}>重新生成三维数据</button>}<CSVButton text="导出原始数据、得分与重构" action={() => csv('pca-降维与重构', [['id', ...dims.map(i => `X${i}`), ...dims.map(i => `PC${i}`), ...dims.map(i => `保留PC${i}`), ...dims.map(i => `重构X${i}`), 'squared_error'], ...rows.map((r, i) => [i + 1, ...r, ...p.scores[i], ...reduced[i], ...recovered[i], squared[i]])])}/></div>
    </Card>
    <div className="even-grid">
      <Chart title="原始数据空间" height={291} xLabel={use3D ? '视平面 U' : 'X₁'} yLabel={use3D ? '视平面 V' : 'X₂'} bounds={space} equal series={[{ points, color: colors.data, label: '原始样本' }]} note={use3D && '三维点经可旋转的正交相机投影。悬停标签包含实际三维坐标。'}/>
      <Chart title="主成分空间" height={291} xLabel={use3D ? '视平面 U' : 'PC1'} yLabel={use3D ? '视平面 V' : 'PC2'} equal series={[{ points: scorePoints, color: colors.pc1, label: '完整 PCA 得分' }]}/>
      <Chart key={`reduced-${k}`} title="降维后的得分" height={291} xLabel={k > 2 ? '视平面 U' : '保留的 PC1'} yLabel={k > 2 ? '视平面 V' : k > 1 ? '保留的 PC2' : '舍弃坐标 = 0'} equal series={[{ points: reducedPoints, color: colors.pc2, label: `保留 ${k} 个成分` }]}/>
      <Chart title="在原始空间重构" height={291} xLabel={use3D ? '视平面 U' : 'X₁'} yLabel={use3D ? '视平面 V' : 'X₂'} bounds={space} equal series={[...points.map((a, i) => line([a.x, a.y], [recon[i].x, recon[i].y], colors.loss, '3 4', 1)), { points, color: colors.data, label: '原始样本', opacity: .55 }, { points: recon, color: colors.recon, label: '重构样本' }]} note="粉色线段标出各原始点与重构点之间的残差。"/>
    </div>
    <Lesson title="最优低秩近似与丢失的信息"><Formula tex={String.raw`T_k=X_cV_k,\quad \widehat X=\mathbf 1\bar x^\top+T_kV_k^\top,\quad \|X-\widehat X\|_F^2=\sum_{j>k}\sigma_j^2`}/>
      <p>对任意 k 维标准正交基 B，平方误差是总能量减去捕获能量 tr(BᵀXcᵀXcB)。后者在取最大的 k 个特征方向时达到最大，等价于截断 SVD 的最优秩 k 近似。舍弃的是每个样本沿其余方向的坐标，连同该方向上的变化、噪声或潜在类别信号。k = 0 时每个点重构为均值。</p></Lesson>
  </>;
}
