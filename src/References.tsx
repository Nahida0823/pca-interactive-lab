import { ArrowUpRight, BookOpen } from 'lucide-react';
import { Card } from './ui';

export function References() {
  return <>
    <Card title="Wild et al. (2007) · 星系核球的光谱指标">
      <p>Vivienne Wild 等，<cite>Bursty stellar populations and obscured active galactic nuclei in galaxy bulges</cite>，MNRAS 381(2), 543–572。作者从 BC03 恒星族群合成模型中提取静止系 3750–4150 Å 波段，归一化各模型谱并减去均谱，随后把 SDSS 星系核球光谱投影到该模型特征基。</p>
      <p>第 3.2–3.3 节与图 2 展示均谱和特征光谱。在作者选定的波段和样本下，首个模式与 4000 Å 断裂相关，第二个可度量相对给定断裂强度的 Balmer 吸收变化，第三个主要涉及 Ca II H 和 K。第 7.1 节和图 9 用 PC1–PC2 划分核球类型，作者指出总体分布连续、分区边界部分依赖定义。</p>
      <div className="actions"><a className="btn" href="https://academic.oup.com/mnras/article/381/2/543/1018107" target="_blank" rel="noreferrer"><BookOpen size={15}/>期刊原文<ArrowUpRight size={15}/></a><a className="btn" href="https://arxiv.org/pdf/0706.3113#page=6" target="_blank" rel="noreferrer">开放 PDF · 图 2<ArrowUpRight size={15}/></a><a className="btn" href="https://arxiv.org/pdf/0706.3113#page=12" target="_blank" rel="noreferrer">开放 PDF · 图 9<ArrowUpRight size={15}/></a></div>
    </Card>
    <Card title="Whitaker & Bezanson (2026) · 宁静星系的筛选">
      <p>Katherine E. Whitaker 与 Rachel Bezanson，<cite>Quenching of Star Formation in Massive Galaxies</cite>，Annual Review of Astronomy and Astrophysics 64, 179–222。</p>
      <p>期刊 PDF 第 186–187 页的 §3.1.2 讨论基于光谱或 SED 特征的筛选。PCA 能提取与 Balmer/4000 Å 断裂和 Balmer 吸收有关的变化，可作为颜色或 sSFR 筛选的补充。相邻的图 2 比较 UVJ 色–色与随红移变化的 sSFR 选样，并给出不同样本的 sSFR 分布。</p>
      <div className="actions"><a className="btn" href="https://www.annualreviews.org/content/journals/10.1146/annurev-astro-043024-121502" target="_blank" rel="noreferrer"><BookOpen size={15}/>期刊原文<ArrowUpRight size={15}/></a><a className="btn" href="https://arxiv.org/pdf/2606.12156#page=8" target="_blank" rel="noreferrer">开放 PDF · §3.1.2<ArrowUpRight size={15}/></a></div>
    </Card>
    <Card title="本实验采用的推导与数据"><p>数学模块使用通用的样本协方差、Rayleigh 商和 SVD 推导。光谱模块使用本页面生成的简化谱，PC 基底与得分均由当前参数重新计算。首屏星系是生成式插图。页面内没有引用原论文的观测点或重绘其图表。</p></Card>
  </>;
}
