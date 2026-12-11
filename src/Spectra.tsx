import { useMemo } from 'react';
import { Shuffle } from 'lucide-react';
import { Chart, colors, digits, line, path, xy } from './Chart';
import type { Series } from './Chart';
import { correlation, fit, reconstruct } from './pca';
import type { PCA } from './pca';
import { galaxyNames, galaxyTypes, generateSpectra, spectrumDefaults } from './simulate';
import type { GalaxyType, SpectrumConfig } from './simulate';
import { cameraPoints } from './Reduction';
import { csv } from './io';
import { Card, Check, CSVButton, Formula, Lesson, Metric, Reset, Select, Slider, Table, percent, useSaved } from './ui';

const shades = { SFG: colors.data, QG: colors.pc2, PSB: colors.pc3, DSFG: 'var(--plot-dust)' };
const pcColors = [colors.pc1, colors.pc2, colors.pc3];
export type SpectralData = ReturnType<typeof generateSpectra>;
type SpectrumProps = { config: SpectrumConfig; setConfig: (v: SpectrumConfig) => void; sample: SpectralData; pca: PCA };
const name = (type: GalaxyType) => `${galaxyNames[type]} ${type}`;

export function spectrumSeries(wave: number[], data: number[], title: string, color: string, dash?: string): Series {
  return { points: path(wave, data), kind: 'line', label: title, color, dash };
}

export function markers(wave: number[], ys: number[]): Series[] {
  const min = Math.min(...ys), max = Math.max(...ys);
  return [[3646, 'Balmer break'], [4000, '4000 Å break'], [4102, 'Hδ'], [4340, 'Hγ'], [4861, 'Hβ'], [6563, 'Hα']].flatMap(([w, tag]) => {
    const x = Number(w);
    if (x < wave[0] || x > wave.at(-1)!) return [];
    return [{ ...line([x, min], [x, max], colors.muted, '3 5', 1), opacity: .58 }, { points: [{ x, y: max, radius: 3.5, label: String(tag) }], color: colors.muted }];
  });
}

function Controls({ config: c, setConfig, full = false }: Pick<SpectrumProps, 'config' | 'setConfig'> & { full?: boolean }) {
  const update = <K extends keyof SpectrumConfig>(key: K, val: SpectrumConfig[K]) => setConfig({ ...c, [key]: val });
  const slider = (key: keyof SpectrumConfig, label: string, min: number, max: number, step = 1, unit = '') => <Slider label={label} value={Number(c[key])} min={min} max={max} step={step} unit={unit} onChange={v => update(key, v)}/>;
  return <Card title="光谱参数" action={<Reset action={() => setConfig(spectrumDefaults)}/>}>
    {full && <>{slider('break4000', '4000 Å break 强度', 0, 2, .05)}{slider('balmer', 'Balmer 吸收线强度', 0, 2, .05)}{slider('slope', '连续谱斜率偏移', -2, 2, .05)}{slider('emission', '发射线强度', 0, 2, .05)}</>}
    {slider('dust', '尘埃光深 τ₅₅₀₀', 0, 1.7, .05)}
    {slider('snr', '名义信噪比 S/N', 3, 100)}
    {full && slider('count', '样本数量', 12, 99, 3)}
    {slider('start', '起始波长', 3400, Math.min(5700, c.end - 200), 50, ' Å')}
    {slider('end', '终止波长', Math.max(3850, c.start + 200), 7200, 50, ' Å')}
    {full && slider('step', '采样间隔', 4, 24, 1, ' Å')}
    <Check label="加入富尘埃恒星形成星系" checked={c.dusty} onChange={v => update('dusty', v)}/>
    <Check label="每条光谱按平均通量归一化" checked={c.normalize} onChange={v => update('normalize', v)}/>
    <div className="actions"><button className="btn grow" onClick={() => update('seed', c.seed + 1)}><Shuffle size={15}/>重新生成光谱</button></div>
  </Card>;
}

const approximation = '这些教学光谱是简化的示意性模型，来自参数化连续谱、平滑断裂、线轮廓与添加噪声。它们只用于观察统计规律。真实观测、仪器处理和完整恒星族群合成均未纳入。';

function spectralCSV(sample: SpectralData, p: PCA) {
  csv('星系模拟光谱与PCA得分', [['id', '模拟标签', ...p.vectors.map((_, i) => `PC${i + 1}`), ...sample.wave.map(w => `分析通量_${w}A`), ...sample.wave.map(w => `观测模拟通量_${w}A`)],
    ...sample.spectra.map((s, i) => [i + 1, s.type, ...p.scores[i], ...s.values, ...s.observed])]);
}

export function SpectrumLab({ config, setConfig, sample, pca }: SpectrumProps) {
  const [feature, setFeature] = useSaved('show-spectral-lines', true);
  const show = galaxyTypes.flatMap(type => {
    const spectrum = sample.spectra.find(s => s.type === type);
    return spectrum ? [spectrumSeries(sample.wave, spectrum.values, name(type), shades[type])] : [];
  });
  const legend = feature ? [...show, ...markers(sample.wave, show.flatMap(s => s.points.map(p => p.y)))] : show;
  return <>
    <div className="notice">教学模拟 · {approximation}</div>
    <div className="lab-grid"><div className="stack">
      <Chart title="静止参考系光谱" xLabel="静止参考系波长（Å）" yLabel={config.normalize ? '平均值归一化通量' : '通量（任意单位）'} series={legend} legend={show} height={410} note={<Check label="标记断裂与 Balmer 谱线" checked={feature} onChange={setFeature}/>}/>
      <Card title="分析样本"><div className="metrics four"><Metric label="模拟星系数" value={sample.spectra.length}/><Metric label="波长变量数" value={sample.wave.length}/><Metric label="PC1 解释率" value={pca.total ? percent(pca.ratios[0]) : '—'}/><Metric label="使用波段 Å" value={`${sample.wave[0]}–${sample.wave.at(-1)}`}/></div><div className="actions"><CSVButton action={() => spectralCSV(sample, pca)} text="导出模拟光谱与得分"/></div></Card>
    </div><Controls config={config} setConfig={setConfig} full/></div>
    <Lesson title="模型怎样生成每条光谱"><Formula tex={String.raw`f_i(\lambda)=L_i\,[C_i(\lambda)(1-A_i(\lambda))+E_i(\lambda)]e^{-\tau_i(\lambda/5500\,\mathring{\rm A})^{-1}}+\epsilon_i(\lambda)`}/>
      <p>连续谱 C 是幂律乘以 3646 Å Balmer 断裂与 4000 Å 断裂的平滑阶跃。吸收 A 和发射 E 通过高斯线轮廓叠加，包括 Balmer 系、Ca II、Mg、Na，以及可关闭的 [O II]、[O III] 与其他发射线。类别仅决定参数分布，类别内有独立随机扰动。名义 S/N 定义为单位通量除以添加噪声标准差，单像素实际 S/N 会随通量变化。粗采样可能漏掉窄线。</p>
      <p>如果启用平均通量归一化，每条谱先除以当前波段内的平均通量，再对同一波长的所有星系中心化。归一化有助于比较形状，同时也会改变各像素噪声和模型权重。</p></Lesson>
  </>;
}

export function Eigenspectra({ sample, pca }: Pick<SpectrumProps, 'sample' | 'pca'>) {
  const [sigmas, setSigmas] = useSaved('spectral-scores', [0, 0, 0]);
  const scores = sigmas.map((s, i) => s * Math.sqrt(pca.eigenvalues[i]));
  const reconstruction = reconstruct(pca, scores, 3);
  const vectors = pca.vectors.slice(0, 3);
  const factors = ['break4000', 'balmer', 'slope', 'dust', 'brightness'] as const;
  const labels = ['4000 Å 断裂输入', 'Balmer 吸收输入', '斜率输入', '尘埃光深', '整体亮度系数'];
  return <>
    <div className="lab-grid">
      <Chart title="平均谱与交互重构" xLabel="静止参考系波长（Å）" yLabel="分析通量" height={365} series={[spectrumSeries(sample.wave, pca.means, '平均光谱', colors.muted, '6 4'), spectrumSeries(sample.wave, reconstruction, '重构光谱', colors.pc2)]} note="将滑块置零回到平均谱。观察相同波段内增减系数时，连续谱和谱线如何一起变化。"/>
      <Card title="设置主成分得分" action={<Reset action={() => setSigmas([0, 0, 0])}/> }>
        {sigmas.map((v, i) => <Slider key={i} label={`PC${i + 1} 系数`} value={v} min={-3} max={3} step={.1} unit=" σ" onChange={s => setSigmas(sigmas.map((x, j) => i === j ? s : x))}/>)}
        <Table label="前三个特征光谱的方差" columns={['成分', 'λ', '解释率']} rows={vectors.map((_, i) => [`PC${i + 1}`, digits(pca.eigenvalues[i]), pca.total ? percent(pca.ratios[i]) : '—'])}/>
      </Card>
    </div>
    <Chart title="前三个特征光谱" xLabel="静止参考系波长（Å）" yLabel="归一化载荷" height={326} series={vectors.map((v, i) => spectrumSeries(sample.wave, v, `PC${i + 1} 特征光谱`, pcColors[i]))}>
      <CSVButton text="导出平均谱、特征光谱与重构" action={() => csv('特征光谱与重构', [['wavelength_A', 'mean', 'PC1_loading', 'PC2_loading', 'PC3_loading', 'reconstructed'], ...sample.wave.map((w, j) => [w, pca.means[j], ...vectors.map(v => v[j]), reconstruction[j]])])}/>
    </Chart>
    <Card title="得分与已知模拟输入的相关性"><p>每次重新拟合后，用当前样本实际计算 Pearson r。符号随特征向量取向变化。高相关可用于提出候选解释，多个输入也可能同时相关。</p><Table label="得分与模拟物理参数相关性" columns={['模拟输入', 'PC1 得分', 'PC2 得分', 'PC3 得分']} rows={factors.map((f, j) => [labels[j], ...vectors.map((_, i) => {
      const r = correlation(pca.scores.map(s => s[i]), sample.spectra.map(s => s.features[f]));
      return r === null ? '—' : digits(r, 2);
    })])}/></Card>
    <Lesson title="从波长网格到特征光谱"><Formula tex={String.raw`x_i=(f_i(\lambda_1),\dots,f_i(\lambda_p)),\qquad t_{ij}=(x_i-\bar f)^\top v_j,\quad \hat f=\bar f+\sum_{j=1}^3 t_j\,v_j`}/>
      <p>样本是星系，变量是共享网格的波长像素。载荷 vⱼ 的每个元素都可按波长放回曲线，表示相对均值的有符号变化，允许负值。得分 tᵢⱼ 是第 i 个星系在这整条变化模式上的一个数。改变特征光谱的符号和得分的符号会得到相同重构。</p>
      <p>特征光谱在采样的像素空间互相正交，实际尘埃、恒星族群与金属丰度可以有相关性，也可以在同一个统计方向上贡献变化。通过上表和重构实验解释当前结果，避免预先把成分编号绑定到某个物理过程。</p></Lesson>
  </>;
}

export function Classification({ config, setConfig, sample, pca }: SpectrumProps) {
  const [labels, setLabels] = useSaved('class-labels', true);
  const [view, setView] = useSaved<'2' | '3'>('class-view', '2');
  const [yaw, setYaw] = useSaved('class-yaw', 28);
  const [pitch, setPitch] = useSaved('class-pitch', 18);
  const [selection, setSelection] = useSaved('class-selection', [0, 1]);
  const first = Math.min(selection[0], sample.spectra.length - 1), second = Math.min(selection[1], sample.spectra.length - 1);
  const spatial = view === '3';
  const points = useMemo(() => spatial ? cameraPoints(pca.scores.map(s => s.slice(0, 3)), yaw, pitch, ['PC1', 'PC2', 'PC3']) : xy(pca.scores), [pca, spatial, yaw, pitch]);
  const all = points.map((p, i) => ({ ...p, label: `星系 G${i + 1}${labels ? ` · ${sample.spectra[i].type}` : ''} · ${pca.scores[i].slice(0, 3).map((v, j) => `PC${j + 1}=${digits(v)}`).join(' · ')}`, radius: i === first || i === second ? 7.4 : 4.5 }));
  const groups = labels ? galaxyTypes.flatMap(t => {
    const items = all.filter((_, i) => sample.spectra[i].type === t);
    return items.length ? [{ points: items, label: name(t), color: shades[t] }] : [];
  }) : [{ points: all, label: '模拟样本', color: colors.data }];
  const compare = [first, second].map((i, j) => spectrumSeries(sample.wave, sample.spectra[i].observed, `G${i + 1}${labels ? ` · ${name(sample.spectra[i].type)}` : ''}`, j ? colors.pc3 : colors.pc2));
  const setSelected = (i: number) => setSelection([i, i === first ? second : first]);
  const options = sample.spectra.map((s, i) => [String(i), `G${i + 1}${labels ? ` · ${name(s.type)}` : ''}`] as [string, string]);
  return <>
    <div className="lab-grid"><div className="stack">
      <Chart key={view} title={spatial ? '三维主成分空间 · PC1–PC3' : '星系主成分空间 · PC1–PC2'} xLabel={spatial ? '视平面 U' : 'PC1 得分'} yLabel={spatial ? '视平面 V' : 'PC2 得分'} height={399} equal series={groups} onSelect={setSelected}
        note={<><div className="form-grid"><Select label="主成分空间" value={view} options={ [['2', 'PC1–PC2（二维）'], ['3', 'PC1–PC3（三维）']] } onChange={setView}/><Check label="显示模拟类别标签" checked={labels} onChange={setLabels}/></div>
          {spatial && <div className="form-grid"><Slider label="三维方位角" value={yaw} min={-180} max={180} unit="°" onChange={setYaw}/><Slider label="三维俯仰角" value={pitch} min={-85} max={85} unit="°" onChange={setPitch}/></div>}
          <p className="hint">点击散点查看原始模拟光谱，前一次选择会留下作对照。</p></>}/>
      <Chart title="选中星系的原始模拟光谱" xLabel="静止参考系波长（Å）" yLabel="归一化前通量" height={326} series={compare}>
        <div className="form-grid"><Select label="星系 A" value={String(first)} options={options} onChange={i => setSelection([+i, second])}/><Select label="星系 B" value={String(second)} options={options} onChange={i => setSelection([first, +i])}/></div>
      </Chart>
    </div><div className="stack">
      <Controls config={config} setConfig={setConfig}/>
      <Card title="选中样本的得分" action={<Reset action={() => { setLabels(true); setView('2'); setSelection([0, 1]); setYaw(28); setPitch(18); }}/>}><Table label="选中样本得分" columns={['星系', 'PC1', 'PC2', 'PC3']} rows={[first, second].map(i => [`G${i + 1}`, ...pca.scores[i].slice(0, 3).map(v => digits(v))])}/><div className="actions"><CSVButton action={() => spectralCSV(sample, pca)} text="导出带标签样本"/></div></Card>
    </div></div>
    <Lesson title="PCA 得分与宁静星系筛选"><p>每个点的位置仅由通量矩阵决定。类别标签由模拟器设定，隐藏标签不会改变拟合。尘埃、噪声、样本和波长选择会改变分布。真实筛选还需在得分空间定义或训练决策规则，并用独立标签评估纯度和完备性。</p><p>原论文的 PC1–PC2 分区与本实验的 SFG、QG、PSB 输入类型来自不同流程。可以用本实验观察特征提取和样本重叠，文献页给出了研究中样本和特征基的来源。</p></Lesson>
  </>;
}
