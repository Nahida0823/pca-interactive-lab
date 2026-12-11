import { useMemo } from 'react';
import { Chart, colors, digits, line, xy } from './Chart';
import { correlation, fit, reconstruct, residual } from './pca';
import { axisAngle, generateCloud, cloudDefaults, generateSpectra, spectrumDefaults, direction } from './simulate';
import { markers, spectrumSeries } from './Spectra';
import { Card, Check, Formula, Lesson, Metric, Reset, Select, Slider, percent, useSaved } from './ui';

const cases = [
  ['light', '整体亮度主导'], ['dust', '尘埃衰减主导'], ['noise', '观测噪声'], ['outlier', '异常值'],
  ['wave', '波长范围'], ['classification', '高方差与分类'], ['nonlinearity', '非线性结构'],
] as const;
type Case = typeof cases[number][0];

function spectralComparison(kind: Case, amount: number) {
  const base = { ...spectrumDefaults, count: 36, step: 5, snr: 95 };
  const c = kind === 'light' ? { ...base, brightness: amount * 2, normalize: true, snr: 1000 } : kind === 'dust' ? { ...base, dust: 0, dustScatter: 0 } : base;
  const changed = kind === 'light' ? { ...c, normalize: false } : kind === 'dust' ? { ...c, dust: amount, dustScatter: 1.4 * amount } :
    kind === 'noise' ? { ...c, snr: Math.round(95 - 92 * amount) } : { ...c, start: Math.round(3500 + 1750 * amount) };
  return [c, changed].map(config => {
    const s = generateSpectra(config);
    return { ...s, p: fit(s.spectra.map(a => a.values)), snr: config.snr };
  });
}

export function Limitations() {
  const [kind, setKind] = useSaved<Case>('limitation', 'light');
  const [amount, setAmount] = useSaved('limitation-strength', .86);
  const [show, setShow] = useSaved('limitation-effect', true);
  const strength = show ? amount : 0;
  const spectral = kind === 'light' || kind === 'dust' || kind === 'noise' || kind === 'wave';
  const spectra = useMemo(() => spectral ? spectralComparison(kind, strength) : [], [spectral, kind, strength]);
  const base = useMemo(() => generateCloud({ ...cloudDefaults, count: 42 }), []);
  const mathematical = useMemo(() => {
    const weak = .12;
    if (kind === 'classification') return Array.from({ length: 42 }, (_, i) => [(i % 21 - 10) * (.02 + strength * .2), i < 21 ? -weak : weak]);
    if (kind === 'nonlinearity') return Array.from({ length: 48 }, (_, i) => {
      const x = -2.5 + 5 * i / 47;
      return [x, strength * 2.4 * Math.cos(x * 1.25)];
    });
    return kind === 'outlier' && strength ? [...base, [-10 * strength, 17 * strength]] : base;
  }, [kind, strength, base]);
  const pa = useMemo(() => fit(base), [base]), pb = useMemo(() => fit(mathematical), [mathematical]);
  const hints = {
    light: '同一组星系使用相同的亮度系数，左侧按谱平均通量归一化，右侧保留原通量。提高亮度散布并比较 PC1。',
    dust: '左侧的尘埃光深固定为零。右侧增加尘埃光深及其对象间散布，保持其余随机输入相同。',
    noise: '两组光谱复用同一噪声实现，右侧将噪声幅度放大。比较 PC1 曲线与方差份额。',
    wave: '调整右侧的起始波长，保持终止波长与采样间隔。每个波段独立做归一化和 PCA。',
    outlier: '左图是基线样本，右图额外加入一个远离点云的点。观察主轴角度与解释率如何变化。',
    classification: '两种颜色表示模拟类别。X 方向的扰动在两类中完全相同，Y 方向有较弱但可靠的类别分隔。提高 X 方差后比较 PC1 和 PC2 的得分分布。',
    nonlinearity: '弯曲程度由滑块决定。两图使用同一组非线性样本，将其重构为一条直线，观察残差与弯曲结构。',
  };
  const cloudChart = (title: string, data: number[][], p: typeof pb, showOutlier = false) => {
    const scale = Math.max(...data.flatMap(r => r.map(Math.abs))) * 1.4;
    const ends = [-scale, scale].map(t => p.means.map((m, i) => m + t * p.vectors[0][i]));
    return <Chart key={title} title={title} xLabel="X₁" yLabel="X₂" equal height={325}
      series={[{ ...line(ends[0], ends[1], colors.pc1), label: 'PC1' }, { points: xy(data), color: colors.data, label: '样本' }, ...(showOutlier ? [{ points: xy([data.at(-1)!]), color: colors.loss, label: '额外样本' }] : [])]}/>;
  };
  const classificationChart = (comp: number) => <Chart title={`类别在 PC${comp + 1} 上的得分`} xLabel={`PC${comp + 1} 得分`} yLabel="样本行（便于辨认）" height={300}
    series={[0, 1].map(j => ({ points: pb.scores.slice(j * 21, (j + 1) * 21).map((r, i) => ({ x: r[comp], y: i % 7, label: `类别 ${j + 1}` })), color: j ? colors.pc2 : colors.pc3, label: `类别 ${j + 1}` }))}/>;
  const recovered = pb.scores.map(r => reconstruct(pb, r, 1));
  const nonLinear = <Chart title="一维线性重构与残差" xLabel="X₁" yLabel="X₂" equal height={325} series={[
    ...mathematical.map((m, i) => line(m, recovered[i], colors.loss, '3 4', 1)), { points: xy(mathematical), color: colors.data, label: '曲线样本' }, { points: xy(recovered), color: colors.pc2, label: '一维重构' },
  ]}/>;
  const correlate = (s: typeof spectra[number]) => correlation(s.p.scores.map(r => r[0]), s.spectra.map(a => kind === 'light' ? a.features.brightness : a.features.dust));
  return <>
    <Card title="设置对照实验" action={<Reset action={() => { setKind('light'); setAmount(.86); setShow(true); }}/>}><div className="form-grid"><Select label="对照实验" value={kind} options={cases.map(x => [...x] as [Case, string])} onChange={setKind}/><Slider label="处理强度" value={amount} min={0} max={1} step={.01} onChange={setAmount}/></div><Check label="启用对照扰动" checked={show} onChange={setShow}/><p>{hints[kind]}</p></Card>
    {spectral ? <>
      <div className="even-grid">{spectra.map((s, i) => <Chart key={`${kind}-${i}`} title={i ? '干预后 · PC1 特征光谱' : '基线 · PC1 特征光谱'} xLabel="静止参考系波长（Å）" yLabel="载荷" height={324}
        series={[...markers(s.wave, s.p.vectors[0]), spectrumSeries(s.wave, s.p.vectors[0], 'PC1', i ? colors.pc2 : colors.pc1)]} note={`PC1 解释 ${percent(s.p.ratios[0])} 方差 · S/N ${s.snr} · ${s.wave[0]}–${s.wave.at(-1)} Å`}/>)}</div>
      {(kind === 'light' || kind === 'dust') && <Card title="与干预因素的关联"><div className="metrics"><Metric label="基线 PC1 得分与输入的 Pearson r" value={correlate(spectra[0]) === null ? '未定义' : digits(correlate(spectra[0])!)}/><Metric label="干预后 PC1 得分与输入的 Pearson r" value={correlate(spectra[1]) === null ? '未定义' : digits(correlate(spectra[1])!)}/></div></Card>}
    </> : kind === 'classification' ? <div className="even-grid">{classificationChart(0)}{classificationChart(1)}</div> : <div className="even-grid">
      {kind === 'outlier' ? cloudChart('基线样本', base, pa) : cloudChart('弯曲样本与线性主轴', mathematical, pb)}
      {kind === 'outlier' ? cloudChart('加入异常值', mathematical, pb, !!strength) : nonLinear}
    </div>}
    {!spectral && <Card title="变化量"><div className="metrics four"><Metric label={kind === 'outlier' ? 'PC1 轴：基线 → 干预' : 'PC1 轴方向'} value={kind === 'outlier' ? `${digits(axisAngle(pa.vectors[0]), 1)}° → ${digits(axisAngle(pb.vectors[0]), 1)}°` : `${digits(axisAngle(pb.vectors[0]), 1)}°`}/><Metric label="PC1 方差解释率" value={percent(pb.ratios[0])}/><Metric label="PC2 方差解释率" value={percent(pb.ratios[1])}/><Metric label="仅用 PC1 的重构 SSE" value={digits(residual(pb, 1))}/></div></Card>}
    <Lesson title="怎样验证主成分的物理意义"><p>逐条检查特征光谱，看变化集中于连续谱、断裂还是特定谱线。沿单一得分方向重构光谱，并查看残差。用独立测量的年龄、恒星形成率、尘埃和金属丰度检验关联，控制红移、信噪比与选择效应。最后用完整恒星族群合成模型进行注入和恢复实验，检验相似谱形是否可能由不同物理过程产生。</p><Formula tex={String.raw`r_{ij}=f_i(\lambda_j)-\hat f_i(\lambda_j)`}/><p>变化最大只说明在当前样本、波段和预处理下，该统计方向贡献较大。异常值和噪声都能占用方差，弯曲流形也可能需要多个线性方向。</p></Lesson>
  </>;
}
