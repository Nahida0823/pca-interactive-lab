import { test, expect, devices } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const goto = (page, hash = 'geometry') => page.goto(`/#${hash}`);
const chart = (page, title) => page.locator('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const slider = (page, name) => page.getByRole('slider', { name, exact: true });
const change = async (page, name, key = 'ArrowRight') => slider(page, name).press(key);
const polylines = target => target.locator('.chart-frame polyline').evaluateAll(nodes => nodes.map(n => n.getAttribute('points')).join('|'));
const samplePoints = page => chart(page, '二维散点图与主成分').locator('circle[data-point="原始数据"]');
const download = async (page, name) => {
  const [event] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name, exact: true }).click()]);
  return { name: event.suggestedFilename(), file: await readFile(await event.path()) };
};

test('几何：添加、删除、拖点、动画、参数、投影开关、重置与保存', async ({ page }) => {
  await goto(page);
  const plot = chart(page, '二维散点图与主成分');
  await expect(samplePoints(page)).toHaveCount(36);
  await page.getByRole('button', { name: '开始几何实验' }).click();
  await page.getByRole('button', { name: '添加', exact: true }).click();
  const svg = plot.getByRole('group', { name: '二维散点图与主成分' });
  await svg.click({ position: { x: 74, y: 28 } });
  await expect(samplePoints(page)).toHaveCount(37);
  await page.getByRole('button', { name: '删除', exact: true }).click();
  await samplePoints(page).last().click();
  await expect(samplePoints(page)).toHaveCount(36);
  await page.getByRole('button', { name: '移动', exact: true }).click();
  const dot = samplePoints(page).first();
  await dot.scrollIntoViewIfNeeded();
  const box = await dot.boundingBox(), former = await dot.getAttribute('cx');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 29, box.y + 14, { steps: 5 });
  await page.mouse.up();
  await expect(dot).not.toHaveAttribute('cx', former);
  const moved = await dot.getAttribute('cx');
  await page.reload();
  await expect(samplePoints(page).first()).toHaveAttribute('cx', moved);
  const before = await plot.locator('.chart-frame polyline').count();
  await page.getByRole('checkbox', { name: '显示各主成分投影' }).uncheck();
  await expect(plot.locator('.chart-frame polyline')).toHaveCount(2);
  expect(before).toBeGreaterThan(2);
  await page.getByRole('button', { name: '动画：切换到 PC 坐标' }).click();
  await expect(plot.getByText('PC1 得分', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回原始坐标' }).click();
  await change(page, '样本数量');
  await expect(samplePoints(page)).toHaveCount(37);
  for (const name of ['生成相关系数 ρ', '离散程度', '分布旋转']) {
    const pos = await polylines(plot);
    await change(page, name);
    await expect.poll(() => polylines(plot)).not.toBe(pos);
  }
  const pos = await polylines(plot);
  await page.getByRole('button', { name: '重新生成样本' }).click();
  await expect.poll(() => polylines(plot)).not.toBe(pos);
  await page.getByRole('button', { name: '重置实验' }).click();
  await expect(samplePoints(page)).toHaveCount(36);
  await expect(page.getByRole('checkbox', { name: '显示各主成分投影' })).toBeChecked();
});

test('图表：悬停、缩放、平移、视图复位以及 SVG、PNG、CSV 文件', async ({ page }) => {
  await goto(page);
  const plot = chart(page, '二维散点图与主成分');
  await samplePoints(page).first().hover();
  await expect(plot.locator('.plot-tooltip')).toContainText('样本 1');
  const original = await polylines(plot);
  await plot.getByRole('button', { name: '放大' }).click();
  await expect.poll(() => polylines(plot)).not.toBe(original);
  await plot.getByRole('button', { name: '缩小' }).click();
  await plot.getByRole('button', { name: '重置视图' }).click();
  await expect.poll(() => polylines(plot)).toBe(original);
  const bounds = await plot.locator('.chart-frame svg').boundingBox();
  await page.mouse.move(bounds.x + 72, bounds.y + 19);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 110, bounds.y + 33, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => polylines(plot)).not.toBe(original);
  await plot.getByRole('button', { name: '重置视图' }).click();
  await page.mouse.move(bounds.x + 74, bounds.y + 30);
  await page.keyboard.down('Shift');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Shift');
  await expect.poll(() => polylines(plot)).not.toBe(original);
  await plot.getByLabel('导出图表').click();
  const svg = await download(page, 'SVG 矢量图');
  expect(svg.name).toMatch(/\.svg$/);
  expect(svg.file.toString()).toContain('第一主成分 PC1');
  expect(svg.file.toString()).not.toContain('var(--');
  const png = await download(page, 'PNG 图片');
  expect(png.name).toMatch(/\.png$/);
  expect(png.file.subarray(1, 4).toString()).toBe('PNG');
  const csv = await download(page, '导出样本与得分');
  expect(csv.file.toString().split('\r\n')).toHaveLength(37);
});

test('中心化和标准化：三种预处理、倍率、数值以及 KaTeX', async ({ page }) => {
  await goto(page, 'preprocessing');
  const ref = page.getByLabel('分析所用的预处理');
  for (const option of ['raw', 'center', 'standard']) {
    await ref.selectOption(option);
    await expect(page.getByRole('heading', { name: /分析空间/ })).toBeVisible();
  }
  const table = page.getByRole('table', { name: '三种预处理' });
  const before = await table.innerText();
  await change(page, '变量 2 数值倍率', 'End');
  await expect.poll(() => table.innerText()).not.toBe(before);
  await expect(page.locator('.katex')).toHaveCount(1);
  await page.getByRole('button', { name: '重置实验' }).click();
  await expect(ref).toHaveValue('center');
});

test('协方差：导入错误提示、解析手动矩阵以及共享状态', async ({ page }) => {
  await goto(page, 'covariance');
  const input = page.getByRole('textbox', { name: '二维数据矩阵' });
  await input.fill('0,1\n2,NaN');
  await page.getByRole('button', { name: '应用数据' }).click();
  await expect(page.getByRole('alert')).toContainText('第 2 行');
  await input.fill('x,y\n-1,0\n1,0\n0,-1\n0,1');
  await page.getByRole('button', { name: '应用数据' }).click();
  await expect(page.getByRole('status')).toContainText('4 行');
  await expect(page.getByRole('table', { name: '特征分解' }).getByRole('cell', { name: '0.667' })).toHaveCount(4);
  const csv = await download(page, '特征结果 CSV');
  expect(csv.file.toString()).toContain('得分样本方差');
  await page.getByRole('link', { name: /几何意义/ }).first().click();
  await expect(samplePoints(page)).toHaveCount(4);
});

test('最大方差：滑块、直接拖轴、旋转演示、极值匹配', async ({ page }) => {
  await goto(page, 'variance');
  const angle = slider(page, '投影角度 θ');
  await change(page, '投影角度 θ', 'End');
  await expect(angle).toHaveValue('180');
  const plot = chart(page, '旋转投影轴');
  const r = await plot.locator('.chart-frame svg').boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + 88);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 + 42, r.y + 165, { steps: 5 });
  await page.mouse.up();
  await expect(angle).not.toHaveValue('180');
  await page.getByRole('button', { name: '对齐 PC1' }).click();
  const stat = page.locator('.metric').filter({ hasText: '当前投影方差' }).locator('strong');
  const max = +(await stat.innerText());
  await page.getByRole('button', { name: '对齐 PC2' }).click();
  const min = +(await stat.innerText());
  expect(max).toBeGreaterThan(min);
  const initial = await angle.inputValue();
  await page.getByRole('button', { name: '自动旋转' }).click();
  await expect(angle).not.toHaveValue(initial);
  await page.getByRole('button', { name: '暂停旋转' }).click();
  await expect(page.locator('.katex-error')).toHaveCount(0);
});

test('方差解释与重构：阈值、Scree、k、摄影视角、全维重构', async ({ page }) => {
  await goto(page, 'scree');
  await page.getByLabel('累计方差参考阈值').selectOption('95');
  await expect(page.getByText('达到 95% 的最小 k')).toBeVisible();
  await chart(page, '碎石图 · Scree plot').getByRole('button', { name: 'PC2' }).click();
  await expect(slider(page, '保留主成分 k')).toHaveValue('2');
  await page.getByLabel('数据集').selectOption('spec');
  await expect(page.getByRole('table', { name: '方差解释明细' }).getByRole('row')).toHaveCount(55);
  await change(page, '保留主成分 k', 'End');
  await expect(page.locator('.metric').filter({ hasText: '保留方差' })).toContainText('100.0%');
  await page.getByRole('link', { name: /降维与重构/ }).first().click();
  await expect(page.getByRole('heading', { name: '在原始空间重构' })).toBeVisible();
  const orig = chart(page, '原始数据空间');
  const before = await orig.locator('circle').first().getAttribute('cx');
  await change(page, '三维视角 · 方位', 'End');
  await expect(orig.locator('circle').first()).not.toHaveAttribute('cx', before);
  await change(page, '保留主成分 k', 'End');
  const sse = page.locator('.metric').filter({ hasText: '总平方误差 SSE' }).locator('strong');
  expect(+(await sse.innerText())).toBeLessThan(1e-20);
  await page.getByLabel('原始维数').selectOption('2');
  await expect(slider(page, '保留主成分 k')).toHaveValue('2');
  const csv = await download(page, '导出原始数据、得分与重构');
  expect(csv.file.toString()).toContain('squared_error');
});

test('星系模拟与特征光谱：每项参数、模型联动、系数、重构和导出', async ({ page }) => {
  await goto(page, 'spectra');
  const plot = chart(page, '静止参考系光谱');
  for (const label of ['4000 Å break 强度', 'Balmer 吸收线强度', '连续谱斜率偏移', '发射线强度', '尘埃光深 τ₅₅₀₀', '名义信噪比 S/N', '起始波长', '终止波长', '采样间隔']) {
    const before = await polylines(plot);
    await change(page, label);
    await expect.poll(() => polylines(plot)).not.toBe(before);
  }
  await change(page, '样本数量');
  await expect(page.locator('.metric').filter({ hasText: '模拟星系数' })).toContainText('57');
  await page.getByRole('checkbox', { name: '加入富尘埃恒星形成星系' }).check();
  await expect(plot.getByText(/富尘埃恒星形成/)).toBeVisible();
  await page.getByRole('checkbox', { name: '标记断裂与 Balmer 谱线' }).uncheck();
  await expect(plot.locator('.chart-frame polyline')).toHaveCount(4);
  await page.getByRole('checkbox', { name: '每条光谱按平均通量归一化' }).uncheck();
  await expect(plot.getByText('通量（任意单位）')).toBeVisible();
  const before = await polylines(plot);
  await page.getByRole('button', { name: '重新生成光谱' }).click();
  await expect.poll(() => polylines(plot)).not.toBe(before);
  const csv = await download(page, '导出模拟光谱与得分');
  expect(csv.file.toString().split('\r\n')).toHaveLength(58);
  await page.getByRole('link', { name: /特征光谱与物理意义/ }).first().click();
  await expect(page.getByRole('heading', { name: '前三个特征光谱' })).toBeVisible();
  const reconstruction = chart(page, '平均谱与交互重构');
  for (const i of [1, 2, 3]) {
    const prior = await polylines(reconstruction);
    await change(page, `PC${i} 系数`, 'Home');
    await expect.poll(() => polylines(reconstruction)).not.toBe(prior);
  }
  await page.getByRole('button', { name: '重置实验' }).click();
  await expect(slider(page, 'PC1 系数')).toHaveValue('0');
  expect((await download(page, '导出平均谱、特征光谱与重构')).file.toString()).toContain('PC3_loading');
});

test('宁静星系：按标签分组、直击数据点、对照光谱、3D 和重算', async ({ page }) => {
  await goto(page, 'classification');
  const plane = chart(page, '星系主成分空间 · PC1–PC2');
  await plane.getByRole('button', { name: /^星系 G6 ·/ }).click();
  await expect(page.getByLabel('星系 A')).toHaveValue('5');
  await page.getByLabel('星系 B').selectOption('8');
  await expect(page.getByRole('table', { name: '选中样本得分' })).toContainText('G9');
  const before = await plane.locator('circle[data-id="5"]').getAttribute('cx');
  await page.getByRole('checkbox', { name: '显示模拟类别标签' }).uncheck();
  await expect(plane.locator('circle[data-id="5"]')).toHaveAttribute('cx', before);
  await expect(plane.getByText('宁静 QG', { exact: true })).toHaveCount(0);
  await page.getByRole('combobox', { name: '主成分空间', exact: true }).selectOption('3');
  const space = chart(page, '三维主成分空间 · PC1–PC3');
  const former = await space.locator('circle').first().getAttribute('cx');
  await change(page, '三维方位角', 'End');
  await expect(space.locator('circle').first()).not.toHaveAttribute('cx', former);
  await change(page, '名义信噪比 S/N', 'Home');
  await change(page, '尘埃光深 τ₅₅₀₀');
  await change(page, '起始波长', 'End');
  await expect(chart(page, '选中星系的原始模拟光谱').getByText('静止参考系波长（Å）')).toBeVisible();
});

test('七个局限性对照都随干预参数更新', async ({ page }) => {
  await goto(page, 'limitations');
  for (const value of ['light', 'dust', 'noise', 'outlier', 'wave', 'classification', 'nonlinearity']) {
    await page.getByLabel('对照实验').selectOption(value);
    const coordinates = () => page.locator('.chart-frame svg').evaluateAll(list => list.map(node => node.innerHTML).join('|'));
    const before = await coordinates();
    await change(page, '处理强度', 'Home');
    await expect.poll(coordinates).not.toBe(before);
    await change(page, '处理强度', 'End');
    await expect(page.locator('.chart-card')).toHaveCount(2);
  }
  await page.getByRole('checkbox', { name: '启用对照扰动' }).uncheck();
  await expect(page.getByRole('checkbox', { name: '启用对照扰动' })).not.toBeChecked();
});

test('桌面视觉、主题本地保存、公式和参考文献链接', async ({ page }, info) => {
  const uncaught = [], failed = [];
  page.on('pageerror', err => uncaught.push(err.message));
  page.on('response', response => { if (response.status() >= 400 && response.url().includes('127.0.0.1')) failed.push(response.url()); });
  await goto(page);
  expect(await page.locator('.galaxy').evaluate(el => getComputedStyle(el).backgroundImage)).toContain('spiral-galaxy.jpg');
  expect((await page.request.get('/spiral-galaxy.jpg')).ok()).toBe(true);
  await page.screenshot({ path: info.outputPath('desktop-dark.png') });
  await page.getByRole('button', { name: '切换浅色主题' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.screenshot({ path: info.outputPath('desktop-light.png') });
  for (const key of ['geometry', 'preprocessing', 'covariance', 'variance', 'scree', 'reconstruction', 'spectra', 'eigenspectra', 'classification', 'limitations', 'references']) {
    await goto(page, key);
    await expect(page.locator('#experiment-title')).toBeVisible();
    await expect(page.locator('.katex-error')).toHaveCount(0);
  }
  await expect(page.getByRole('link', { name: '开放 PDF · 图 2' })).toHaveAttribute('href', 'https://arxiv.org/pdf/0706.3113#page=6');
  await expect(page.getByRole('link', { name: '开放 PDF · §3.1.2' })).toHaveAttribute('href', 'https://arxiv.org/pdf/2606.12156#page=8');
  expect(uncaught).toEqual([]);
  expect(failed).toEqual([]);
});

test('GitHub Pages 子目录下可加载静态资源、直开章节并刷新', async ({ page }) => {
  const prefix = '/pca-interactive-lab/';
  const localAssets = [];
  page.on('request', request => localAssets.push(new URL(request.url()).pathname));
  await page.route('**/pca-interactive-lab/**', async route => {
    const url = new URL(route.request().url());
    url.pathname = url.pathname.replace(prefix, '/');
    await route.fulfill({ response: await route.fetch({ url: url.href }) });
  });
  await page.goto(`${prefix}#spectra`);
  await expect(page.getByRole('heading', { name: '静止参考系光谱' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '静止参考系光谱' })).toBeVisible();
  await page.getByRole('link', { name: /几何意义/ }).click();
  await page.waitForLoadState('networkidle');
  expect(localAssets).toContain(`${prefix}spiral-galaxy.jpg`);
  expect(localAssets.filter(path => path.startsWith('/assets/'))).toEqual([]);
});

test.describe('移动触控', () => {
  const { defaultBrowserType, ...phone } = devices['iPhone 13'];
  test.use(phone);
  test('手机抽屉、触控、无横向页面溢出，并检查平板断点', async ({ page }, info) => {
    await goto(page);
    await expect(page.getByRole('heading', { name: /主成分分析.*交互式实验室/ })).toBeVisible();
    await page.screenshot({ path: info.outputPath('phone-dark.png') });
    for (const name of ['方差解释率', '协方差与特征分解', '星系光谱模拟', '特征光谱与物理意义', '宁静星系筛选']) {
      await page.getByRole('button', { name: '打开导航' }).tap();
      await page.getByRole('navigation').getByRole('link', { name: new RegExp(name) }).tap();
      await expect(page.getByRole('button', { name: '打开导航' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    }
    const point = chart(page, '星系主成分空间 · PC1–PC2').getByRole('button', { name: /^星系 G8 ·/ });
    await point.evaluate(el => el.scrollIntoView({ block: 'center' }));
    const box = await point.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByLabel('星系 A')).toHaveValue('7');
    await page.setViewportSize({ width: 820, height: 1000 });
    await goto(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: info.outputPath('tablet-dark.png') });
  });
});
