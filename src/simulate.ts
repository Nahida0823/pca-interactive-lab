import { mean } from './pca.ts';

export function random(seed: number) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ n >>> 15, 1 | n);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const normal = (rng: () => number) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
export const radians = (deg: number) => deg * Math.PI / 180;
export const direction = (deg: number) => [Math.cos(radians(deg)), Math.sin(radians(deg))];
export const axisAngle = ([x, y]: number[]) => ((Math.atan2(y, x) * 180 / Math.PI) % 180 + 180) % 180;

export const cloudDefaults = { count: 36, rho: 0.82, spread: 1.2, angle: -10, seed: 48 };
export type CloudConfig = typeof cloudDefaults;

export function generateCloud(c: CloudConfig) {
  const rng = random(c.seed), [a, b] = direction(c.angle);
  return Array.from({ length: c.count }, () => {
    const x = normal(rng) * c.spread, w = normal(rng) * c.spread;
    const y = c.rho * x + Math.sqrt(1 - c.rho ** 2) * w;
    return [0.35 + a * x - b * y, 0.2 + b * x + a * y];
  });
}

export function generate3D(seed: number) {
  const rng = random(seed);
  return Array.from({ length: 52 }, () => {
    const a = normal(rng) * 1.4, b = normal(rng) * 0.7, c = normal(rng) * 0.22;
    return [a + b * 0.5 + 0.4, a * 0.61 - b, a * 0.36 + b + c + 0.25];
  });
}

export const galaxyTypes = ['SFG', 'QG', 'PSB', 'DSFG'] as const;
export type GalaxyType = typeof galaxyTypes[number];
export const galaxyNames = { SFG: '恒星形成', QG: '宁静', PSB: '后星暴', DSFG: '富尘埃恒星形成' };
export const spectrumDefaults = {
  break4000: 1, balmer: 1, slope: 0, dust: 0.25, dustScatter: 0.18, emission: 1,
  snr: 45, count: 54, start: 3500, end: 6900, step: 5, seed: 120,
  brightness: 0.15, dusty: false, normalize: true,
};
export type SpectrumConfig = typeof spectrumDefaults;
const templates: Record<GalaxyType, number[]> = {
  SFG: [.12, .12, .17, -.6, .17, .82], QG: [.61, .07, .13, .38, .75, .005],
  PSB: [.31, .22, .63, -.23, .35, .04], DSFG: [.16, .12, .18, -.46, .18, .74],
};
const balmerLines = [[3835, .32], [3889, .48], [3970, .51], [4102, 1], [4340, .78], [4861, .67], [6563, .2]];
const metalLines = [[3934, 1], [3969, .7], [4304, .52], [5175, .6], [5892, .39]];
const emissionLines = [[3727, .48], [4861, .33], [4959, .18], [5007, .53], [6563, 1], [6583, .3]];
const sigmoid = (x: number) => (1 + Math.tanh(x)) / 2;
const bands = (w: number, lines: number[][], width: number) => lines.reduce((s, [center, weight]) => s + weight * Math.exp(-0.5 * ((w - center) / width) ** 2), 0);

export function generateSpectra(c: SpectrumConfig) {
  const wave = Array.from({ length: Math.floor((c.end - c.start) / c.step) + 1 }, (_, j) => c.start + j * c.step);
  const types = galaxyTypes.slice(0, c.dusty ? 4 : 3);
  const spectra = Array.from({ length: c.count }, (_, i) => {
    const rng = random(c.seed + 1481 * i), type = types[i % types.length];
    const [br, jump, abs, tilt, metal, em] = templates[type];
    const features = {
      break4000: Math.max(0, br + .07 * normal(rng)) * c.break4000,
      balmer: Math.max(0, abs + .07 * normal(rng)) * c.balmer,
      slope: tilt + c.slope + .18 * normal(rng),
      dust: Math.max(0, c.dust + (type === 'DSFG' ? .95 : 0) + c.dustScatter * normal(rng)),
      brightness: Math.exp(c.brightness * normal(rng)),
    };
    const balmerJump = Math.max(0, jump + .025 * normal(rng));
    const strength = em * (0.8 + .4 * rng()) * c.emission;
    const observed = wave.map(w => {
      const continuum = (w / 4500) ** features.slope * (1 + features.break4000 * sigmoid((w - 4000) / 22)) * (1 + balmerJump * sigmoid((w - 3646) / 17));
      const stellar = continuum * Math.max(.08, 1 - .47 * features.balmer * bands(w, balmerLines, 8) - .31 * metal * bands(w, metalLines, 5.5));
      const attenuated = features.brightness * (stellar + strength * bands(w, emissionLines, 5.5)) * Math.exp(-features.dust * (w / 5500) ** -1.0);
      const noise = normal(random(c.seed * 2141 + i * 4973 + w * 9973)) / Math.max(1, c.snr);
      return attenuated + noise;
    });
    const level = mean(observed);
    const values = c.normalize && level > 0 ? observed.map(x => x / level) : observed;
    return { type, observed, values, features };
  });
  return { wave, spectra };
}
