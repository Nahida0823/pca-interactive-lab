import assert from 'node:assert/strict';
import test from 'node:test';
import { dot, fit, mean, parseCloud, reconstruct, residual, scatterMatrix, sum, variance } from '../src/pca.ts';
import { cloudDefaults, generateCloud, generateSpectra, spectrumDefaults } from '../src/simulate.ts';

const close = (a, b, epsilon = 1e-10) => assert.ok(Math.abs(a - b) <= epsilon * Math.max(1, Math.abs(a), Math.abs(b)), `${a} ≈ ${b}`);
const data = [[2, 11, -1], [3, 15, 2], [0, 7, .1], [8, 17, 5], [4, 12, -2], [1, 9, 1]];

test('正交性、特征方程和按特征值递减排序', () => {
  for (const mode of ['raw', 'center', 'standard']) {
    const p = fit(data, mode);
    const s = scatterMatrix(p.values);
    p.vectors.forEach((v, i) => {
      p.vectors.forEach((w, j) => close(dot(v, w), Number(i === j)));
      s.forEach((row, j) => close(dot(row, v), p.eigenvalues[i] * v[j]));
      if (i) assert.ok(p.eigenvalues[i - 1] >= p.eigenvalues[i]);
    });
  }
});

test('中心化和标准化得分的方差等于特征值，得分协方差为零', () => {
  for (const mode of ['center', 'standard']) {
    const p = fit(data, mode);
    const cov = scatterMatrix(p.scores);
    p.vectors.forEach((_, i) => {
      const col = p.scores.map(row => row[i]);
      close(mean(col), 0);
      close(variance(col), p.eigenvalues[i]);
      cov[i].forEach((v, j) => close(v, i === j ? p.eigenvalues[i] : 0));
    });
    close(sum(p.ratios), 1);
  }
});

test('全保留精确重构，所有截断的 SSE 等于舍弃特征值之和乘以 n−1', () => {
  for (const mode of ['center', 'standard', 'raw']) {
    const p = fit(data, mode);
    data.forEach((r, i) => reconstruct(p, p.scores[i]).forEach((x, j) => close(x, r[j])));
    for (let k = 0; k <= p.vectors.length; k++) close(residual(p, k), (data.length - 1) * sum(p.eigenvalues.slice(k)));
  }
});

test('重复特征值时保留正交基，角度上的投影方差恒定', () => {
  const p = fit([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  close(p.eigenvalues[0], p.eigenvalues[1]);
  close(dot(p.vectors[0], p.vectors[1]), 0);
  close(variance(p.values.map(row => dot(row, [.6, .8]))), p.eigenvalues[0]);
});

test('常数列和总方差为零时，输出有限且完整重构', () => {
  const p = fit([[.1, .2], [.1, .2], [.1, .2]], 'standard');
  assert.deepEqual(p.eigenvalues, [0, 0]);
  assert.deepEqual(p.ratios, [0, 0]);
  assert.deepEqual(reconstruct(p, p.scores[0]), [.1, .2]);
  const q = fit([[6, 5], [6, 8], [6, 9]], 'standard');
  assert.equal(q.scales[0], 1);
  assert.ok(q.values.every(v => v[0] === 0));
  close(q.eigenvalues[1], 0);
});

test('未中心化的特征值衡量原点能量，与样本方差不同', () => {
  const p = fit([[10, -1], [10, 1]], 'raw');
  close(p.eigenvalues[0], 200);
  close(variance(p.scores.map(r => r[0])), 0);
  close(sum(p.ratios), 1);
});

test('光谱宽矩阵薄 SVD 的方差、正交性和重构保持一致', () => {
  const cfg = { ...spectrumDefaults, count: 24, step: 11, dusty: true };
  const sample = generateSpectra(cfg);
  assert.deepEqual(sample, generateSpectra(cfg));
  const rows = sample.spectra.map(s => s.values);
  assert.ok(rows[0].length > rows.length);
  const p = fit(rows);
  assert.equal(p.vectors.length, rows.length);
  close(sum(p.ratios), 1);
  close(variance(p.scores.map(r => r[0])), p.eigenvalues[0]);
  p.vectors.forEach((a, i) => p.vectors.forEach((b, j) => close(dot(a, b), Number(i === j))));
  close(residual(p, 0), (rows.length - 1) * p.total);
  close(residual(p, 3), (rows.length - 1) * sum(p.eigenvalues.slice(3)));
  close(residual(p, p.vectors.length), 0);
});

test('输入异常、范围约束和合法十进制输入', () => {
  for (const rows of [[], [[]], [[1, 2]], [[1], [1, 2]], [[Infinity], [2]], [[1], [NaN]], [[1e101], [0]]]) assert.throws(() => fit(rows));
  for (const raw of ['1,2', '1,2\n0,', '1,2\nfoo,9', '1,2\nNaN,9', '1,2\n0x2,9', '1,2\n1e100,0']) assert.throws(() => parseCloud(raw));
  assert.deepEqual(parseCloud('x,y\n1e1，2\n-.5  -3.0'), [[10, 2], [-.5, -3]]);
});

test('随机样本可复现，新的种子改变云图', () => {
  assert.deepEqual(generateCloud(cloudDefaults), generateCloud(cloudDefaults));
  assert.notDeepEqual(generateCloud(cloudDefaults), generateCloud({ ...cloudDefaults, seed: 88 }));
});
