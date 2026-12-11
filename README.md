# PCA Interactive Lab · 主成分分析交互式实验室

面向具备线性代数、统计学与天体物理基础的学习者。十个实验从可编辑二维点云开始，逐步进入静止系模拟星系光谱、特征光谱与宁静星系筛选。可拖动、选择、缩放、悬停或调整参数。多数图表支持 PNG 与 SVG，数据和数值结果支持 CSV。主题和实验参数保存在当前浏览器的 `localStorage`。

## 本地运行

安装 Node.js 22.16 或更高版本，建议用 Node.js 24 LTS。在项目目录执行：

```bash
npm ci
npm run dev
```

打开终端打印的本机地址。正式构建与预览使用以下命令：

```bash
npm test
npm run build
npm run preview
```

PowerShell 若拦截 `npm.ps1`，使用 `npm.cmd` 执行相同命令。预览服务器默认只监听本机。`dist/` 可以交给任意静态托管服务。网页加载完成后，计算、公式、图表和导出均使用已加载的本地资源。打开参考文献时会访问出版方或 arXiv。

## 项目结构

| 路径 | 内容 |
| --- | --- |
| `src/pca.ts` | 输入校验、三种预处理、薄 SVD、样本方差和重构 |
| `src/simulate.ts` | 可复现的随机样本、教学光谱、模拟星系标签 |
| `src/Chart.tsx`、`src/io.ts` | 交互 SVG 图表与 SVG、PNG、CSV 导出 |
| `src/Geometry.tsx`、`src/Reduction.tsx` | 数据编辑、矩阵、旋转投影、碎石图、降维实验 |
| `src/Spectra.tsx`、`src/Limitations.tsx` | 光谱、特征光谱、星系筛选、七组对照实验 |
| `src/References.tsx`、`src/ui.tsx` | 文献依据、KaTeX、共享界面部件和浏览器设置 |
| `src/main.tsx`、`src/style.css` | 章节导航、共享状态、响应式布局与主题 |
| `public/spiral-galaxy.jpg` | 生成式星系示意插图 |
| `tests/` | Node 数值测试与 Playwright 浏览器测试 |
| `.github/workflows/pages.yml` | 构建、数值测试与 GitHub Pages 部署 |

## 数值计算

- 每行是一个样本，每列是一个变量。中心化使用样本均值。标准化使用以 `n−1` 为分母的样本标准差，零方差列在中心化后保留为零。
- 使用 `ml-matrix` 的实矩阵 SVD。分析矩阵 `A = UΣVᵀ` 的右奇异向量是特征基，`λⱼ = σⱼ²/(n−1)`，`T = AV`。矩阵先按最大绝对值缩放，再恢复奇异值的尺度。宽矩阵采用带自动转置的薄 SVD，保存 `min(n,p)` 个方向，足以重构所有已拟合样本。
- 不预处理实验分解 `XᵀX/(n−1)`。这里的特征值和占比衡量原点平方能量。标准 PCA 用中心化矩阵，使特征值对应得分的样本方差。
- 重构保留前 `k` 列得分并乘回基底，再逆变换尺度与中心。报告的 SSE 在分析空间中计算。使用部分成分时，SSE 等于 `(n−1)` 乘以被舍弃的特征值之和。谱线参数、得分图、方差和重构都根据当前样本重新计算。
- 重复特征值对应的子空间可选不同的标准正交基。特征向量整体符号可以反转。总方差为零时，界面以 `—` 表示无定义的解释率。浏览器使用 IEEE 754 双精度。

## 教学数据

- 二维样本由带相关系数的高斯生成器生成，再缩放、旋转和平移。可在第一章用指针编辑，也可在矩阵章输入 2–400 行数据。三维数据用独立的模拟器生成，可用滑块旋转正交相机，数值构造与重构仍在三维中完成。
- 共享静止系波长网格以 Å 为单位。模型叠加幂律连续谱、Balmer 和 4000 Å 平滑断裂、高斯吸收和发射特征、简化尘埃衰减、整体幅度与高斯噪声。类别是生成器的输入，共支持 SFG、QG、PSB 和可选的富尘埃 SFG。标签不会用于 PCA 拟合。为了让浏览器交互保持流畅，常规光谱实验限制在 12–99 条光谱、4–24 Å 采样间隔，波段在 3400–7200 Å 内可调。
- 每条光谱可选按所在波段的平均通量归一化，再对每个采样波长跨星系中心化。导出文件保留模拟观测通量和实际分析通量。名义 S/N 是单位通量除以噪声标准差，实际每像素 S/N 随通量而异。
- 这里采用教学参数化光谱。星系分类模块观察降维空间并比较已知模拟标签，不训练分类器。页面内的特征谱、得分和重构均由模拟数据算得。真实观测校准、速度弥散、仪器响应、遮线、物理族群合成与观测误差传播都超出本实验的模型范围。

## 文献核查

- Wild et al. (2007)，MNRAS 381, 543–572，DOI `10.1111/j.1365-2966.2007.12256.x`。核对了第 3.1–3.3、7.1 节及图 1、2、9 的 PDF 内容。图 2 展示特定模型样本与波段的特征谱，图 9 展示实际 SDSS 核球在 PC1–PC2 平面的连续分布与分区。开放 PDF 的图 2 和图 9 分别从第 6 页和第 12 页打开。[期刊原文](https://academic.oup.com/mnras/article/381/2/543/1018107) · [开放 PDF](https://arxiv.org/pdf/0706.3113)
- Whitaker & Bezanson (2026)，ARA&A 64, 179–222，DOI `10.1146/annurev-astro-043024-121502`。核对了期刊 PDF 第 186–187 页的 §3.1.2 与图 2。该节讨论 PCA 及相关数据驱动方法，图 2 比较颜色与 sSFR 选样并展示不同样本的 sSFR 分布。[期刊原文](https://www.annualreviews.org/content/journals/10.1146/annurev-astro-043024-121502) · [开放 PDF](https://arxiv.org/pdf/2606.12156#page=8)

## GitHub Pages 部署

1. 在 GitHub 创建一个空仓库，例如 `pca-interactive-lab`。GitHub Free 可将公开仓库发布到 Pages。如果希望保留私有源码，先检查当前账户的方案和访问设置。使用已有仓库时请先确认 `main` 分支和 Pages 配置。
2. 解压项目源文件，在含 `package.json` 的目录执行下列命令，把 `OWNER` 替换成 GitHub 用户名或组织名。首次提交时 Git 可能需要设置提交者姓名和邮箱。HTTPS 推送可使用 Git Credential Manager 登录 GitHub，或使用有该仓库权限的 SSH URL。

   ```bash
   git init -b main
   git add .
   git commit -m "Build PCA Interactive Lab"
   git remote add origin https://github.com/OWNER/pca-interactive-lab.git
   git push -u origin main
   ```

3. 在仓库的 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。如果首次推送时 Pages 尚未启用，设置后在 **Actions → Publish PCA Interactive Lab** 点击 **Run workflow**。工作流会安装锁定依赖、跑数值测试、构建并部署 `dist/`。
4. 工作流成功后，从 **Settings → Pages** 打开实际发布地址。项目站点通常是 `https://OWNER.github.io/pca-interactive-lab/`。确认主页加载，然后打开例如 `#spectra` 的章节链接。Vite 使用相对资源路径，章节用 URL hash 定位，可直接刷新。
5. 后续更新提交到 `main` 后会自动部署。检查 **Actions** 的 Build 和 Deploy 日志定位失败阶段。若部署环境要求审核，按仓库的环境规则批准运行。[GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

已经有 `dist/` 时也可以直接部署构建产物。创建一个存放成品的仓库，把 `dist/` **目录中的所有文件**一并上传到根目录，保留 `assets/` 结构。然后在 Pages 中选 **Deploy from a branch → main → / (root)**。此方法的每次更新都要重新构建并上传。你的 GitHub Pages 网址在发布成功前可能返回 404。

## 维护与测试

- 修改模拟模型后，检查 `src/simulate.ts` 中参数范围与光谱标签是否和教学说明一致。修改计算时，运行 `npm test`，覆盖特征向量标准正交、得分方差和协方差、解释率、完全及部分重构、光谱薄 SVD、常数列、重根、无效输入与随机种子。
- 浏览器测试启动生产预览。先执行 `npm run build`，再执行 `npx playwright install chromium` 与 `npm run test:browser`。Windows 已有 Edge 时可使用 `$env:PCA_CHROME_CHANNEL='msedge'` 运行同一套测试。测试包含真实指针操作、下载读取、桌面与移动触控模拟。浏览器截图在 `test-results/` 中。
- 更新依赖时提交新的 `package-lock.json`，重跑数值和浏览器测试。增加章节时同步更新导航与章节链接。若以后改变设置格式，更新或迁移 `pca-lab:v1` 的存储键以兼容已有浏览器设置。
