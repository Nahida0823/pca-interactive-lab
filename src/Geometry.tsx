import { useEffect, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { CirclePlus, MousePointer2, Play, Pause, Shuffle, Trash2 } from 'lucide-react';
import { Chart, boundsOf, colors, digits, line, xy } from './Chart';
import type { Bounds, Series } from './Chart';
import { correlation, dot, fit, modeLabels, parseCloud, scatterMatrix, variance } from './pca';
import type { Mode, PCA } from './pca';
import { axisAngle, cloudDefaults, direction, generateCloud } from './simulate';
import type { CloudConfig } from './simulate';
import { csv } from './io';
import { Card, Check, CSVButton, Formula, Lesson, Metric, Reset, Select, Slider, Table, percent, useSaved } from './ui';

export type CloudState = { config: CloudConfig; custom: number[][] | null };
export const defaultCloud: CloudState = { config: cloudDefaults, custom: null };
type GeometryProps = { data: number[][]; model: PCA; cloud: CloudState; setCloud: Dispatch<SetStateAction<CloudState>> };
const add = (o: number[], v: number[], s: number) => o.map((x, i) => x + s * v[i]);
const rotation = (v: number[], deg: number) => { const [c, s] = direction(deg); return [c * v[0] + s * v[1], -s * v[0] + c * v[1]]; };
const matrixRows = (a: number[][]) => a.map((r, i) => [i + 1, ...r.map(x => digits(x))]);
const clampAngle = (a: number) => ((a % 180) + 180) % 180;
const exportCloud = (data: number[][], model: PCA) => csv('pca-二维样本与得分', [['id', 'x', 'y', '分析坐标1', '分析坐标2', 'PC1', 'PC2'], ...data.map((p, i) => [i + 1, ...p, ...model.values[i], ...model.scores[i]])]);

export function Geometry({ data, model, cloud, setCloud }: GeometryProps) {
  const [selected, setSelected] = useState<number>();
  const [edit, setEdit] = useState<'move' | 'add' | 'delete'>('move');
  const [show, setShow] = useSaved('geometry-projections', true);
  const [coord, setCoord] = useState(0);
  const [pcaCoords, setPcaCoords] = useState(false);
  const [fixed, setFixed] = useState<Bounds>();
  const [resetView, setResetView] = useState(0);
  const pivot = model.means;
  const angle = Math.atan2(model.vectors[0][1], model.vectors[0][0]) * 180 / Math.PI;
  // Reflect only the PC2 sign (which is arbitrary) to use a right-handed basis for the animation.
  const v1 = model.vectors[0], v2 = [-v1[1], v1[0]];
  const rotate = (p: number[]) => rotation(p.map((x, j) => x - coord * pivot[j]), coord * angle);
  const plotted = data.map(rotate);
  const origin = rotate(pivot);
  const localBounds = boundsOf([...xy(plotted), { x: 0, y: 0 }], .15);
  const length = 1.2 * Math.max(localBounds[1] - localBounds[0], localBounds[3] - localBounds[2]);
  const projection: Series[] = [v1, v2].flatMap((v, i) => {
    const color = i ? colors.pc2 : colors.pc1;
    const projected = data.map(p => rotate(add(pivot, v, dot(p.map((x, j) => x - pivot[j]), v))));
    return [
      ...plotted.map((p, j) => ({ ...line(p, projected[j], color, '3 4', 1), opacity: i ? .2 : .38 })),
      { points: xy(projected).map(p => ({ ...p, radius: 2.7 })), color, opacity: .76, interactive: false },
    ];
  });
  const axes = [v1, v2].map((v, i) => ({ ...line(rotate(add(pivot, v, -length)), rotate(add(pivot, v, length)), i ? colors.pc2 : colors.pc1, i ? '7 6' : undefined), label: i ? '第二主成分 PC2' : '第一主成分 PC1' }));
  const points = { points: xy(plotted).map(p => ({ ...p, radius: p.id === selected ? 7.5 : 4.7, label: `样本 ${p.id + 1}` })), color: colors.data, label: '原始数据' };
  const center = { points: [{ x: origin[0], y: origin[1], radius: 5.5, label: '样本均值' }], color: colors.pc3, label: '样本均值' };
  const update = (key: keyof CloudConfig, value: number) => {
    setCloud(prev => ({ config: { ...prev.config, [key]: value }, custom: null }));
    setSelected(undefined);
  };
  const editData = (custom: number[][]) => setCloud(prev => ({ ...prev, custom }));
  const select = (id: number) => {
    if (edit === 'delete' && data.length > 2) { editData(data.filter((_, i) => i !== id)); setSelected(undefined); }
    else setSelected(id);
  };
  const inverse = (x: number, y: number) => rotation([x, y], -coord * angle).map((v, j) => v + coord * pivot[j]);
  useEffect(() => {
    const begin = performance.now(), from = coord, to = pcaCoords ? 1 : 0;
    let frame = 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setCoord(to); return; }
    const tick = (now: number) => {
      const t = Math.min(1, (now - begin) / 640), eased = t * t * (3 - 2 * t);
      setCoord(from + (to - from) * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [pcaCoords]);
  const reset = () => { setCloud(defaultCloud); setSelected(undefined); setEdit('move'); setShow(true); setPcaCoords(false); setFixed(undefined); setResetView(n => n + 1); };
  const r = correlation(data.map(p => p[0]), data.map(p => p[1]));
  return <>
    <div className="lab-grid">
      <Chart key={resetView} title="二维散点图与主成分" xLabel={pcaCoords ? 'PC1 得分' : '变量 X₁'} yLabel={pcaCoords ? 'PC2 得分（旋转基）' : '变量 X₂'} height={340} equal bounds={fixed ?? localBounds}
        series={[...(show ? projection : []), ...axes, points, center]} legend={[points, ...axes, center]}
        onSelect={select} onBackground={(x, y) => { if (edit === 'add' && !pcaCoords && coord === 0 && data.length < 400) editData([...data, inverse(x, y)]); }}
        startDrag={(_, index) => {
          if (index === undefined || edit !== 'move' || pcaCoords || coord !== 0) return;
          setFixed(localBounds);
          return { type: 'point', index };
        }} onDrag={(op, x, y) => { if (op.type === 'point') { setSelected(op.index); editData(data.map((p, i) => i === op.index ? inverse(x, y) : p)); } }} onDrop={() => setFixed(undefined)}
        note={<><div className="chart-commands">
          <div className="segmented" aria-label="编辑样本">{([['move', MousePointer2, '移动'], ['add', CirclePlus, '添加'], ['delete', Trash2, '删除']] as const).map(([k, Icon, l]) => <button key={k} aria-pressed={edit === k} disabled={pcaCoords} onClick={() => setEdit(k)}><Icon size={14}/>{l}</button>)}</div>
          <button className="btn" aria-pressed={pcaCoords} onClick={() => { setResetView(n => n + 1); setPcaCoords(v => !v); }}><Play size={14}/>{pcaCoords ? '返回原始坐标' : '动画：切换到 PC 坐标'}</button>
        </div><p className="hint">{pcaCoords ? 'PC2 为动画采用的右手基方向，可能与矩阵模块中的符号相反。' : '拖动圆点编辑样本，拖动空白区域平移。Shift + 滚轮缩放。'}</p>
        {selected !== undefined && data[selected] && <p className="hint">样本 {selected + 1} 的原坐标为 ({data[selected].map(v => digits(v)).join(', ')})，PC 得分为 ({model.scores[selected].map(v => digits(v)).join(', ')})。</p>}</>}/>
      <div className="stack">
        <Card title="实验参数" action={<Reset action={reset}/>}>
          <Slider label="样本数量" value={data.length} min={2} max={Math.max(120, data.length)} onChange={v => update('count', v)}/>
          <Slider label="生成相关系数 ρ" value={cloud.config.rho} min={-.99} max={.99} step={.01} onChange={v => update('rho', v)}/>
          <Slider label="离散程度" value={cloud.config.spread} min={.15} max={3} step={.05} onChange={v => update('spread', v)}/>
          <Slider label="分布旋转" value={cloud.config.angle} min={-90} max={90} unit="°" onChange={v => update('angle', v)}/>
          {cloud.custom && <p className="hint">当前使用手动样本。滑块会按生成参数重新采样。</p>}
          <Check label="显示各主成分投影" checked={show} onChange={setShow}/>
          <div className="actions"><button className="btn grow" onClick={() => update('seed', cloud.config.seed + 1)}><Shuffle size={15}/>重新生成样本</button></div>
        </Card>
        <Card title="实时统计"><div className="metrics"><Metric label="样本均值 (X̄₁, X̄₂)" value={`(${pivot.map(v => digits(v, 2)).join(', ')})`}/><Metric label="样本相关 r" value={r === null ? '未定义' : digits(r)}/></div>
          <div className="variance-bars">{model.ratios.map((v, i) => <div key={i}><span style={{ color: i ? 'var(--teal)' : 'var(--lavender)' }}>PC{i + 1}</span><div><i style={{ width: percent(v), background: i ? colors.pc2 : colors.pc1 }}/></div><b>{model.total ? percent(v) : '—'}</b></div>)}</div>
          <p className="hint">λ₁ = {digits(model.eigenvalues[0])}　λ₂ = {digits(model.eigenvalues[1])} · PC1 轴 {digits(axisAngle(v1), 1)}°，PC2 轴 {digits(axisAngle(v2), 1)}°</p>
        </Card>
      </div>
    </div>
    <Lesson title="从几何正交到统计不相关"><p>两向量内积为零时正交，再要求各向量长度为 1 就得到标准正交基。PCA 把样本投影至这组方向，所得各列得分的样本协方差为零。主轴穿过样本均值，图中虚线连接原点云与它在各轴上的投影。</p>
      <Formula tex={String.raw`v_i^\top v_j=\delta_{ij},\qquad t_{ij}=(x_i-\bar x)^\top v_j,\qquad \operatorname{Cov}(T)=\operatorname{diag}(\lambda_1,\lambda_2)`}/>
      <p>不相关只约束线性关联。若随机变量 X 关于零对称且三阶矩存在，则 X 与 X² 的协方差为零，但知道 X 就完全决定 X²。联合高斯时，零协方差才足以推出独立。重根对应的主轴不唯一，特征向量正负号也可以反转。</p><CSVButton action={() => exportCloud(data, model)} text="导出样本与得分"/>
    </Lesson>
  </>;
}

export function Preprocess({ data, mode, setMode }: { data: number[][]; mode: Mode; setMode: (m: Mode) => void }) {
  const [scaleY, setScale] = useSaved('preprocess-scale', 1);
  const scaled = useMemo(() => data.map(([x, y]) => [x, y * scaleY]), [data, scaleY]);
  const variants = useMemo(() => (Object.keys(modeLabels) as Mode[]).map(k => fit(scaled, k)), [scaled]);
  const model = variants.find(p => p.mode === mode)!;
  const compared = (name: string, rows: number[][], model?: PCA) => {
    const pt = xy(rows), bounds = boundsOf([...pt, { x: 0, y: 0 }], .22);
    const span = Math.max(bounds[1] - bounds[0], bounds[3] - bounds[2]);
    const series: Series[] = [{ points: pt, label: '样本数据', color: colors.data }];
    if (model) model.vectors.forEach((v, j) => series.push({ ...line(v.map(x => -span * x), v.map(x => span * x), j ? colors.pc2 : colors.pc1, j ? '6 6' : undefined), label: `PC${j + 1}` }));
    return <Chart key={`${name}-${model?.mode}`} title={name} height={306} xLabel="变量 1" yLabel="变量 2" equal bounds={bounds} series={series}/>;
  };
  return <>
    <Card title="比较设置" action={<Reset action={() => { setMode('center'); setScale(1); }}/>}><div className="form-grid"><Select label="分析所用的预处理" value={mode} options={Object.entries(modeLabels) as [Mode, string][]} onChange={setMode}/><Slider label="变量 2 数值倍率" value={scaleY} min={.2} max={8} step={.1} onChange={setScale}/></div>
      <p className="hint">这项倍率只用于本章的单位对照。手动输入和编辑的二维样本在其他数学实验中仍按原数值使用。</p></Card>
    <div className="even-grid">{compared('预处理前', scaled)}{compared(`分析空间 · ${modeLabels[mode]}`, model.values, model)}</div>
    <div className="even-grid"><Card title="预处理前数据矩阵 X"><Table label="预处理前数据" columns={['行', 'X₁', 'X₂']} rows={matrixRows(scaled)}/></Card><Card title="当前分析矩阵 A"><Table label="当前分析矩阵" columns={['行', 'A₁', 'A₂']} rows={matrixRows(model.values)}/></Card></div>
    <Card title="三种预处理的实时比较"><Table label="三种预处理" columns={['方式', '分析矩阵的均值', 'PC1 轴', '成分 1 占比']} rows={variants.map(p => [modeLabels[p.mode], `(${p.means.map((v, j) => digits((v - p.offsets[j]) / p.scales[j])).join(', ')})`, `${digits(axisAngle(p.vectors[0]), 1)}°`, p.total ? percent(p.ratios[0]) : '—'])}/></Card>
    <Lesson title="协方差 PCA、相关矩阵 PCA 与原点"><Formula tex={String.raw`X_c=X-\mathbf 1\bar x^\top,\qquad Z_{ij}=\frac{(X_c)_{ij}}{s_j},\qquad S=\frac{X_c^\top X_c}{n-1},\quad R=\frac{Z^\top Z}{n-1}`}/>
      <p>中心化把每列的样本均值移至零，从而在均值附近寻找最佳仿射子空间。仅中心化保留各变量的原单位，数值尺度大的变量可以主导协方差 PCA。标准化把有变化的列缩放至单位样本方差，此时协方差矩阵就是相关矩阵。常数列中心化后保持为零，涉及该列的皮尔逊相关未定义。</p>
      <p>不预处理时，直接分解原点散布矩阵 XᵀX/(n−1)，图中轴被限制通过原点。此时显示的是关于原点的平方能量占比，平移数据可能改变方向和占比。真实的投影样本方差仍须扣除投影均值。</p></Lesson>
  </>;
}

export function MatrixLab({ data, mode, setMode, setCloud }: { data: number[][]; mode: Mode; setMode: (m: Mode) => void; setCloud: GeometryProps['setCloud'] }) {
  const [entry, setEntry] = useState(() => data.map(r => r.map(x => Number(x.toPrecision(10))).join(', ')).join('\n'));
  const [status, setStatus] = useState('');
  const [error, setError] = useState(false);
  const p = useMemo(() => fit(data, mode), [data, mode]);
  const centered = data.map(r => r.map((x, j) => x - p.means[j]));
  const s = scatterMatrix(p.values);
  return <>
    <div className="lab-grid matrix-grid">
      <Card title="样本、协方差与特征分解" action={<CSVButton action={() => csv('pca-特征分解', [['PC', '特征值', '占比', 'v1', 'v2', '得分样本方差'], ...p.vectors.map((v, i) => [i + 1, p.eigenvalues[i], p.ratios[i], ...v, variance(p.scores.map(row => row[i]))])])} text="特征结果 CSV"/>}>
        <Select label="分析所用的预处理" value={mode} options={Object.entries(modeLabels) as [Mode, string][]} onChange={setMode}/>
        <p>列均值 ({p.means.map(v => digits(v)).join(', ')})，n = {data.length}。{mode === 'raw' ? '当前分解原点散布矩阵，样本协方差另见下表。' : '当前分解分析矩阵的样本协方差。'}</p>
        <Formula tex={String.raw`\frac{A^\top A}{${data.length - 1}}=\begin{bmatrix}${s[0].map(v => digits(v, 5)).join('&')}\\${s[1].map(v => digits(v, 5)).join('&')}\end{bmatrix}`}/>
        {mode === 'raw' && <Table label="实际样本协方差" columns={['样本协方差', 'X₁', 'X₂']} rows={scatterMatrix(centered).map((r, i) => [`X${i + 1}`, ...r.map(x => digits(x))])}/>}
        <Table label="特征分解" columns={['成分', '特征值 λ', '单位特征向量', '得分样本方差', '占比']} rows={p.vectors.map((v, i) => [`PC${i + 1}`, digits(p.eigenvalues[i]), `(${v.map(x => digits(x)).join(', ')})`, digits(variance(p.scores.map(r => r[i]))), p.total ? percent(p.ratios[i]) : '—'])}/>
      </Card>
      <Card title="输入二维数据" action={<Reset action={() => { setCloud(defaultCloud); setEntry(generateCloud(cloudDefaults).map(r => r.join(', ')).join('\n')); setMode('center'); setStatus('已恢复默认样本'); setError(false); }}/>}>
        <p className="hint">每行两个值，以逗号或空格分隔。允许首行 x,y。应用后会更新共享的二维样本。</p>
        <textarea aria-label="二维数据矩阵" spellCheck={false} rows={7} value={entry} onChange={e => setEntry(e.target.value)}/>
        <div className="actions"><button className="btn primary" onClick={() => { try { const custom = parseCloud(entry); setCloud(prev => ({ ...prev, custom })); setStatus(`已应用 ${custom.length} 行数据`); setError(false); } catch (e) { setStatus((e as Error).message); setError(true); } }}>应用数据</button><CSVButton action={() => exportCloud(data, p)} text="数据 CSV"/></div>
        <p role={error ? 'alert' : 'status'} className={error ? 'error' : 'hint'}>{status}</p>
      </Card>
    </div>
    <div className="third-grid">{([['原始矩阵 X', data], ['中心化矩阵 Xc', centered], ['主成分得分 T', p.scores]] as const).map(([name, rows]) => <Card key={name} title={name}><Table label={name} columns={['行', '列 1', '列 2']} rows={matrixRows(rows)}/></Card>)}</div>
    <Lesson title="矩阵元素、对称性与得分方差"><Formula tex={String.raw`S_{jk}=\frac{\sum_{i=1}^n (x_{ij}-\bar x_j)(x_{ik}-\bar x_k)}{n-1},\qquad Sv_j=\lambda_jv_j`}/>
      <p>对角元素为各列方差，非对角元素衡量两列的同向变化。以当前分析矩阵为例，第一行对第 1、2 列散布元素分子的贡献为 ({digits(p.values[0][0])}) × ({digits(p.values[0][1])}) ≈ {digits(p.values[0][0] * p.values[0][1])}。将所有行的乘积相加得 {digits(s[0][1] * (data.length - 1))}，除以 n−1 = {data.length - 1} 得 {digits(s[0][1])}。</p><p>交换乘积中的 j、k 不改数值，因此 S 为实对称矩阵。谱定理保证存在标准正交特征基。相异特征值的向量正交，重根的特征子空间内也可以选取标准正交基。</p>
      <Formula tex={String.raw`T=AV,\quad V^\top V=I,\qquad \frac{T^\top T}{n-1}=V^\top\frac{A^\top A}{n-1}V=\Lambda`}/>
      <p>当 A 的各列均值为零时，T 也中心化，上式左边即得分协方差矩阵。于是成分 j 的方差就是 λⱼ，按方差排序就是按特征值排序。原点散布实验的左边衡量未中心化能量。</p></Lesson>
  </>;
}

export function VarianceLab({ data, model }: { data: number[][]; model: PCA }) {
  const [angle, setAngle] = useSaved('projection-angle', 18);
  const [playing, setPlaying] = useState(false);
  const center = model.means;
  const [max, min] = model.vectors.map(axisAngle);
  const radius = Math.max(.5, ...data.map(p => Math.hypot(p[0] - center[0], p[1] - center[1]))) * 1.25;
  const current = direction(angle);
  const spread = (a: number) => variance(model.values.map(r => dot(r, direction(a))));
  const scores = model.values.map(r => dot(r, current));
  const v = spread(angle), ymax = Math.max(.01, model.eigenvalues[0] * 1.12);
  const curve = useMemo(() => Array.from({ length: 181 }, (_, x) => ({ x, y: variance(model.values.map(r => dot(r, direction(x)))) })), [model]);
  const projected = scores.map(t => add(center, current, t));
  const endpoints = [add(center, current, -radius), add(center, current, radius)];
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setAngle(a => clampAngle(a + 1)), 38);
    return () => clearInterval(timer);
  }, [playing, setAngle]);
  const dots = { points: xy(data), color: colors.data, label: '原始数据' };
  const axis = { ...line(...endpoints as [number[], number[]], colors.pc2, undefined, 2.3), label: '当前投影轴' };
  return <>
    <div className="lab-grid">
      <Chart title="旋转投影轴" xLabel="变量 X₁" yLabel="变量 X₂" equal bounds={[center[0] - radius, center[0] + radius, center[1] - radius, center[1] + radius]}
        series={[...data.map((p, i) => ({ ...line(p, projected[i], colors.pc2, '4 4', 1), opacity: .45 })), axis, dots, { points: xy(projected).map(p => ({ ...p, radius: 3.5 })), color: colors.pc2, interactive: false }]}
        startDrag={() => ({ type: 'angle' })} onDrag={(_, x, y) => { setPlaying(false); setAngle(axisAngle([x - center[0], y - center[1]])); }} note="在图内按住并拖动，以样本均值为支点转动投影轴。"/>
      <Card title="投影参数" action={<Reset action={() => { setAngle(18); setPlaying(false); }}/> }>
        <Slider label="投影角度 θ" value={angle} min={0} max={180} step={.1} unit="°" onChange={v => { setPlaying(false); setAngle(v); }}/>
        <div className="metrics"><Metric label="当前投影方差" value={digits(v)} color="var(--teal)"/><Metric label="当前单位方向" value={`(${current.map(v => digits(v, 2)).join(', ')})`}/></div>
        <div className="actions"><button className="btn primary" aria-pressed={playing} onClick={() => setPlaying(p => !p)}>{playing ? <Pause size={15}/> : <Play size={15}/>} {playing ? '暂停旋转' : '自动旋转'}</button></div>
        <div className="actions"><button className="btn" onClick={() => { setPlaying(false); setAngle(max); }}>对齐 PC1</button><button className="btn" onClick={() => { setPlaying(false); setAngle(min); }}>对齐 PC2</button></div>
        <p className="hint">最大值 {digits(model.eigenvalues[0])}（{digits(max, 1)}°），最小值 {digits(model.eigenvalues[1])}（{digits(min, 1)}°）。重根时任意方向均达到相同方差。</p>
      </Card>
    </div>
    <div className="even-grid">
      <Chart title="角度与投影方差" xLabel="θ（度）" yLabel="样本方差" bounds={[0, 180, 0, ymax]} height={290}
        series={[{ color: colors.pc1, label: '方差曲线', points: curve, kind: 'line' }, { ...line([angle, 0], [angle, v], colors.pc2, '5 4'), label: '当前角度' }, { color: colors.pc3, label: '极值', points: [{ x: max, y: model.eigenvalues[0], label: '最大值（PC1）' }, { x: min, y: model.eigenvalues[1], label: '最小值（PC2）' }] }]}
        onBackground={x => { setPlaying(false); setAngle(Math.max(0, Math.min(180, x))); }}/>
      <Chart title="投影后的一维分布" xLabel="投影得分 t" yLabel="" height={290} bounds={[-radius, radius, -1, 1]} series={[line([-radius, 0], [radius, 0], colors.muted), { label: '得分', color: colors.pc2, points: scores.map((x, i) => ({ x, y: 0, label: `样本 ${i + 1}` })) }]} note="所有圆点都在同一条数轴上。横坐标是中心化点沿当前单位方向的有符号距离。"/>
    </div>
    <Lesson title="拉格朗日推导：从最大方差到特征值"><p>令 u 为单位投影向量。得分 t = Xc u 的样本方差为 Rayleigh 商分子 uᵀSu。单位长度约束消除任意拉伸向量导致的方差放大。</p>
      <Formula tex={String.raw`\begin{aligned}\max_{u^\top u=1}\;&u^\top S u,\quad \mathcal L(u,\lambda)=u^\top S u-\lambda(u^\top u-1)\\ \nabla_u\mathcal L&=2Su-2\lambda u=0\implies Su=\lambda u\\ u^\top S u&=\lambda,\qquad u=\sum_j a_jv_j\implies u^\top Su=\sum_j a_j^2\lambda_j\le\lambda_1.\end{aligned}`}/>
      <p>因 Σaⱼ² = 1，最大权重可全放在 λ₁ 的特征子空间。再加上 uᵀv₁ = 0，展开系数 a₁ 必为零，剩余方向的最大值是 λ₂，由 v₂ 达到。二维中 PC2 也是整条曲线的最小值方向，曲线以 180° 为周期。</p>
    </Lesson>
  </>;
}
