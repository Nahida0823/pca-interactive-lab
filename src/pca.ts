import { Matrix, SingularValueDecomposition } from 'ml-matrix';

export type Mode = 'raw' | 'center' | 'standard';
export const modeLabels = { raw: '不预处理', center: '仅中心化', standard: '中心化并标准化' };
export const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
export const mean = (v: number[]) => v[0] + v.reduce((s, x) => s + (x - v[0]), 0) / v.length;
export const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
export const variance = (v: number[]) => {
  const m = mean(v);
  return sum(v.map(x => (x - m) ** 2)) / (v.length - 1);
};
export const correlation = (a: number[], b: number[]) => {
  const x = mean(a), y = mean(b);
  const u = a.map(v => v - x), v = b.map(w => w - y);
  const scale = Math.sqrt(dot(u, u) * dot(v, v));
  return scale ? dot(u, v) / scale : null;
};

export function fit(data: number[][], mode: Mode = 'center') {
  const n = data.length, p = data[0]?.length ?? 0;
  if (n < 2 || !p || data.some(row => row.length !== p || row.some(x => !Number.isFinite(x)))) {
    throw new Error('请提供至少两行等长的有限数值。');
  }
  if (data.some(row => row.some(x => Math.abs(x) > 1e100))) throw new Error('输入数值的绝对值须小于或等于 10¹⁰⁰。');
  const columns = Array.from({ length: p }, (_, j) => data.map(row => row[j]));
  const means = columns.map(mean);
  const scales = mode === 'standard' ? columns.map(c => Math.sqrt(variance(c)) || 1) : means.map(() => 1);
  const offsets = mode === 'raw' ? means.map(() => 0) : means;
  const values = data.map(row => row.map((x, j) => (x - offsets[j]) / scales[j]));
  const count = Math.min(n, p);
  const magnitude = values.reduce((max, row) => row.reduce((m, x) => Math.max(m, Math.abs(x)), max), 0);
  const svd = magnitude ? new SingularValueDecomposition(new Matrix(values.map(row => row.map(x => x / magnitude))), {
    autoTranspose: true, computeLeftSingularVectors: false, computeRightSingularVectors: true,
  }) : null;
  const eigenvalues = Array.from({ length: count }, (_, i) => ((svd?.diagonal[i] ?? 0) * magnitude / Math.sqrt(n - 1)) ** 2);
  const vectors = Array.from({ length: count }, (_, i) => {
    const v = svd?.rightSingularVectors.getColumn(i) ?? means.map((_, j) => Number(i === j));
    const pivot = v.reduce((j, a, k) => Math.abs(a) > Math.abs(v[j]) ? k : j, 0);
    return v[pivot] < 0 ? v.map(x => -x) : v;
  });
  const total = sum(eigenvalues);
  const ratios = eigenvalues.map(v => total ? v / total : 0);
  const scores = values.map(row => vectors.map(v => dot(row, v)));
  return { means, offsets, scales, values, eigenvalues, vectors, total, ratios, scores, mode };
}

export type PCA = ReturnType<typeof fit>;

export function scatterMatrix(values: number[][]) {
  const cols = values[0].map((_, j) => values.map(r => r[j]));
  return cols.map(a => cols.map(b => dot(a, b) / (values.length - 1)));
}

export function reconstruct(pca: PCA, scores: number[], k = scores.length, originalUnits = true) {
  return pca.means.map((_, j) => {
    const x = scores.slice(0, k).reduce((s, t, i) => s + t * pca.vectors[i][j], 0);
    return originalUnits ? pca.offsets[j] + x * pca.scales[j] : x;
  });
}

export function residual(pca: PCA, k: number) {
  return sum(pca.values.map((r, i) => {
    const recovered = reconstruct(pca, pca.scores[i], k, false);
    return sum(r.map((x, j) => (x - recovered[j]) ** 2));
  }));
}

export function parseCloud(input: string) {
  const rows = input.trim().split(/\r?\n/).filter(row => row.trim());
  if (rows[0]?.trim().toLowerCase().match(/^x\s*[,，\s]\s*y$/)) rows.shift();
  if (rows.length < 2 || rows.length > 400) throw new Error('请输入 2 至 400 行二维数据。');
  return rows.map((row, i) => {
    const s = row.trim();
    const fields = /[,，]/.test(s) ? s.split(/[,，]/).map(v => v.trim()) : s.split(/\s+/);
    if (fields.length !== 2 || fields.some(v => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v) || !Number.isFinite(Number(v)) || Math.abs(Number(v)) > 1e8)) {
      throw new Error(`第 ${i + 1} 行需要两个绝对值不超过 10⁸ 的有限十进制数。`);
    }
    return fields.map(Number);
  });
}
