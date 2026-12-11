import { StrictMode, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ArrowDown, ArrowLeft, ArrowRight, Atom, AudioWaveform, BookOpen, ChartNoAxesCombined, CircleHelp, FlaskConical, Focus, Grid2X2, Layers3, Menu, Moon, Orbit, SlidersHorizontal, Sun, X } from 'lucide-react';
import { defaultCloud, Geometry, MatrixLab, Preprocess, VarianceLab } from './Geometry';
import { Reduction, Scree } from './Reduction';
import { Classification, Eigenspectra, SpectrumLab } from './Spectra';
import { Limitations } from './Limitations';
import { References } from './References';
import { fit } from './pca';
import type { Mode } from './pca';
import { generateCloud, generateSpectra, spectrumDefaults } from './simulate';
import { useSaved } from './ui';
import './style.css';

const lessons = [
  { id: 'geometry', title: '几何意义', english: 'PCA Geometry', icon: Orbit, headline: 'PCA 的几何意义', description: '拖动散点，观察数据中心、主轴方向和投影如何随样本改变。' },
  { id: 'preprocessing', title: '中心化与标准化', english: 'Preprocessing', icon: SlidersHorizontal, headline: '数据中心化与标准化', description: '改变变量的尺度，对比预处理如何改变主轴和方差解释率。' },
  { id: 'covariance', title: '协方差与特征分解', english: 'Eigen Decomposition', icon: Grid2X2, headline: '协方差矩阵与特征值分解', description: '输入自己的二维矩阵，跟踪从样本到得分的数值计算。' },
  { id: 'variance', title: '最大方差原理', english: 'Maximum Variance', icon: ChartNoAxesCombined, headline: '最大方差原理', description: '旋转任意投影方向，并在方差曲线上寻找第一和第二主轴。' },
  { id: 'scree', title: '方差解释率', english: 'Explained Variance', icon: Activity, headline: '方差解释率与主成分选择', description: '点击碎石图或使用滑块，比较保留的方差和相应的重构误差。' },
  { id: 'reconstruction', title: '降维与重构', english: 'Reconstruction', icon: Layers3, headline: '数据降维与重构', description: '在二维与三维空间中跟踪样本、主成分得分和重构残差。' },
  { id: 'spectra', title: '星系光谱模拟', english: 'Galaxy Spectra', icon: AudioWaveform, headline: '星系光谱中的 PCA', description: '改变静止参考系模拟光谱的参数，实时计算星系样本的 PCA。' },
  { id: 'eigenspectra', title: '特征光谱与物理意义', english: 'Eigenspectra', icon: Focus, headline: '特征光谱与物理意义', description: '改变 PCA 得分并重构光谱，比较主成分与实际模拟输入之间的关联。' },
  { id: 'classification', title: '宁静星系筛选', english: 'Galaxy Selection', icon: Orbit, headline: '宁静星系的筛选', description: '探索模拟星系在得分空间的分布，选中任意两个星系比较原始光谱。' },
  { id: 'limitations', title: '局限性与物理验证', english: 'Limits & Validation', icon: CircleHelp, headline: 'PCA 的局限性与物理验证', description: '改变单个条件，比较统计主轴与实际物理或分类信号之间的差异。' },
] as const;

const readRoute = () => {
  const hash = location.hash.slice(1);
  if (hash === 'references') return lessons.length;
  return Math.max(0, lessons.findIndex(l => l.id === hash));
};

function App() {
  const [route, setRoute] = useState(readRoute);
  const [theme, setTheme] = useSaved<'light' | 'dark'>('theme', 'dark');
  const [sidebar, setSidebar] = useState(false);
  const [cloud, setCloud] = useSaved('cloud', defaultCloud);
  const [mode, setMode] = useSaved<Mode>('preprocessing', 'center');
  const [config, setConfig] = useSaved('spectra-config', spectrumDefaults);
  const deferred = useDeferredValue(config);
  const data = useMemo(() => cloud.custom ?? generateCloud(cloud.config), [cloud]);
  const model = useMemo(() => fit(data), [data]);
  const spectral = useMemo(() => {
    if (route !== 4 && (route < 6 || route > 8)) return;
    const sample = generateSpectra(deferred);
    return { sample, pca: fit(sample.spectra.map(s => s.values)) };
  }, [deferred, route === 4 || (route >= 6 && route <= 8)]);
  useEffect(() => {
    const onHash = () => { setRoute(readRoute()); setSidebar(false); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b1020' : '#f1f4fb');
  }, [theme]);
  useEffect(() => {
    if (!sidebar) return;
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setSidebar(false); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [sidebar]);
  const unit = route < 6 ? '数学实验' : '天体物理应用';
  const lesson = lessons[route];
  const spectrumProps = spectral ? { config, setConfig, ...spectral } : null;
  const nav = (start: number, end: number) => lessons.slice(start, end).map((l, j) => <a key={l.id} href={`#${l.id}`} onClick={() => setSidebar(false)} aria-current={route === start + j ? 'page' : undefined}><l.icon size={16}/><span>{l.title}</span><small>{String(j + start + 1).padStart(2, '0')}</small></a>);
  const body = [
    () => <Geometry data={data} model={model} cloud={cloud} setCloud={setCloud}/>,
    () => <Preprocess data={data} mode={mode} setMode={setMode}/>,
    () => <MatrixLab data={data} mode={mode} setMode={setMode} setCloud={setCloud}/>,
    () => <VarianceLab data={data} model={model}/>,
    () => spectral && <Scree data={data} spectral={spectral.pca}/>,
    () => <Reduction data={data}/>,
    () => spectrumProps && <SpectrumLab {...spectrumProps}/>,
    () => spectrumProps && <Eigenspectra {...spectrumProps}/>,
    () => spectrumProps && <Classification {...spectrumProps}/>,
    () => <Limitations/>,
    () => <References/>,
  ];
  return <div className="app-shell">
    {sidebar && <button className="scrim" aria-label="关闭章节导航" onClick={() => setSidebar(false)}/>}
    <aside id="chapters" className={sidebar ? 'sidebar open' : 'sidebar'}>
      <a className="brand" href="#geometry" onClick={() => setSidebar(false)}><span className="brand-mark"><Atom size={23}/></span><span><strong>PCA Interactive Lab</strong><small>主成分分析交互式实验室</small></span></a>
      <nav aria-label="章节导航"><div className="nav-label">数学实验</div>{nav(0, 6)}<div className="nav-label second">天体物理应用</div>{nav(6, 10)}</nav>
      <div className="side-bottom"><a href="#references" aria-current={!lesson ? 'page' : undefined} onClick={() => setSidebar(false)}><BookOpen size={16}/><span>参考文献</span></a><div><span className="status-dot"/> 浏览器本地计算</div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="trail"><button className="icon mobile-menu" aria-label={sidebar ? '关闭导航' : '打开导航'} aria-expanded={sidebar} aria-controls="chapters" onClick={() => setSidebar(v => !v)}>{sidebar ? <X size={21}/> : <Menu size={21}/>}</button><a href="#geometry">实验室</a><span>/</span><b>{lesson ? unit : '参考文献'}</b></div><div className="top-actions"><a className="ref-link" href="#references"><BookOpen size={16}/>文献</a><button className="icon theme" aria-label={theme === 'dark' ? '切换浅色主题' : '切换深色主题'} title={theme === 'dark' ? '切换浅色主题' : '切换深色主题'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button></div></header>
      <main id="main" key={route}>
        {route === 0 && <div className="hero"><div className="galaxy"/><div className="hero-content"><div className="hero-tag"><FlaskConical size={13}/> PCA INTERACTIVE LAB</div><h1>主成分分析<br className="small-break"/>交互式实验室</h1><p>从二维点云到星系光谱。通过实时计算和可操作的实验，理解 PCA 如何捕捉数据中方差最大的方向。</p><button className="btn hero-button" onClick={() => document.getElementById('experiment')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })}>开始几何实验 <ArrowDown size={15}/></button></div></div>}
        <section id="experiment" aria-labelledby="experiment-title" className="experiment"><div className="section-head"><div>
          <span className="eyebrow">{lesson ? `实验 ${String(route + 1).padStart(2, '0')} / ${lesson.english}` : '原文与实验依据'}</span>
          {route === 0 ? <h2 id="experiment-title">{lesson.headline}</h2> : <h1 id="experiment-title">{lesson?.headline ?? '参考文献'}</h1>}
          <p>{lesson?.description ?? '核对原文 PDF 中的章节和图表，理解研究方法与教学模拟的关系。'}</p>
        </div>{config !== deferred && route >= 6 && route <= 8 && <div role="status" className="hint">重新计算光谱…</div>}</div>
        <div className="stack experiment-body">{body[route]()}</div></section>
        <footer className="chapter-footer">{route > 0 ? <a href={`#${lessons[route - 1].id}`}><ArrowLeft size={16}/>{lessons[route - 1].title}</a> : <span/>}
          {route < lessons.length && <a href={`#${lessons[route + 1]?.id ?? 'references'}`}>{lessons[route + 1]?.title ?? '参考文献'}<ArrowRight size={16}/></a>}
        </footer>
      </main>
    </div>
  </div>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>);
