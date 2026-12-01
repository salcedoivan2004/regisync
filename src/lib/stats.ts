/** Statistical quality control utilities (pure, unit-tested). */

export interface Descriptive {
  n: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  range: number;
  sd: number; // sample standard deviation (n − 1)
  q1: number;
  q3: number;
}

const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);

export function quantile(xs: number[], q: number) {
  if (!xs.length) return NaN;
  const s = sorted(xs);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export function mean(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
}

export function sampleSD(xs: number[]) {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

export function describe(xs: number[]): Descriptive {
  const clean = xs.filter((x) => Number.isFinite(x));
  if (!clean.length)
    return { n: 0, mean: NaN, median: NaN, min: NaN, max: NaN, range: NaN, sd: NaN, q1: NaN, q3: NaN };
  const s = sorted(clean);
  return {
    n: s.length,
    mean: mean(s),
    median: quantile(s, 0.5),
    min: s[0],
    max: s[s.length - 1],
    range: s[s.length - 1] - s[0],
    sd: sampleSD(s),
    q1: quantile(s, 0.25),
    q3: quantile(s, 0.75),
  };
}

export interface Bin {
  x0: number;
  x1: number;
  count: number;
  label: string;
}

/** Sturges' rule bin count. */
export const sturges = (n: number) => Math.max(1, Math.ceil(Math.log2(Math.max(n, 1)) + 1));

export function histogram(xs: number[], bins?: number, digits = 1): Bin[] {
  const clean = xs.filter((x) => Number.isFinite(x));
  if (!clean.length) return [];
  const k = bins ?? sturges(clean.length);
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const width = max === min ? 1 : (max - min) / k;
  const out: Bin[] = Array.from({ length: k }, (_, i) => {
    const x0 = min + i * width;
    const x1 = i === k - 1 ? max : min + (i + 1) * width;
    return { x0, x1, count: 0, label: `${x0.toFixed(digits)}–${x1.toFixed(digits)}` };
  });
  for (const x of clean) {
    let i = Math.floor((x - min) / width);
    if (i >= k) i = k - 1;
    out[i].count++;
  }
  return out;
}

export interface ParetoRow {
  key: string;
  label: string;
  count: number;
  pct: number;
  cumPct: number;
  vital: boolean;
}

/**
 * Pareto table sorted by descending frequency. `threshold` marks the
 * categories needed to reach that cumulative share — computed from the data,
 * never assuming an 80/20 split.
 */
export function pareto(counts: Record<string, number>, labels: Record<string, string> = {}, threshold = 80) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const rows = Object.entries(counts)
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1]);
  let cum = 0;
  let reached = false;
  return rows.map(([key, count]): ParetoRow => {
    const pct = total ? (count / total) * 100 : 0;
    const vital = !reached;
    cum += pct;
    if (cum >= threshold - 1e-9) reached = true;
    return { key, label: labels[key] ?? key, count, pct, cumPct: cum, vital };
  });
}

export function pearson(xs: number[], ys: number[]) {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return NaN;
  const mx = mean(xs.slice(0, n));
  const my = mean(ys.slice(0, n));
  let sxy = 0,
    sxx = 0,
    syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return NaN;
  return sxy / Math.sqrt(sxx * syy);
}

export function linearFit(xs: number[], ys: number[]) {
  const n = Math.min(xs.length, ys.length);
  const mx = mean(xs.slice(0, n));
  const my = mean(ys.slice(0, n));
  let sxy = 0,
    sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  return { slope, intercept: my - slope * mx };
}

export function correlationStrength(r: number) {
  const a = Math.abs(r);
  if (!Number.isFinite(r)) return "undefined";
  if (a < 0.1) return "negligible";
  if (a < 0.3) return "weak";
  if (a < 0.5) return "moderate";
  if (a < 0.7) return "strong";
  return "very strong";
}

export interface ControlPoint {
  i: number;
  label: string;
  value: number;
  ucl: number;
  cl: number;
  lcl: number;
  outOfControl: boolean;
  rule?: string;
}

export interface ControlChart {
  kind: "I" | "MR" | "p";
  points: ControlPoint[];
  cl: number;
  ucl: number;
  lcl: number;
  sufficient: boolean;
  warning?: string;
}

/** Minimum observations before limits are considered reliable. */
export const MIN_CONTROL_POINTS = 20;
export const ABSOLUTE_MIN_POINTS = 8;

function sufficiency(n: number) {
  if (n < ABSOLUTE_MIN_POINTS)
    return { sufficient: false, warning: `Only ${n} observations — at least ${ABSOLUTE_MIN_POINTS} are needed to compute limits.` };
  if (n < MIN_CONTROL_POINTS)
    return {
      sufficient: true,
      warning: `${n} observations available. Limits are provisional; ${MIN_CONTROL_POINTS}–25 subgroups are recommended.`,
    };
  return { sufficient: true as const, warning: undefined };
}

/** Run rule: 8 consecutive points on one side of the center line (Western Electric rule 4). */
function applyRunRule(points: ControlPoint[], cl: number) {
  let run = 0;
  let side = 0;
  points.forEach((p, idx) => {
    const s = p.value > cl ? 1 : p.value < cl ? -1 : 0;
    if (s !== 0 && s === side) run++;
    else {
      side = s;
      run = s === 0 ? 0 : 1;
    }
    if (run >= 8) {
      for (let k = idx - run + 1; k <= idx; k++) {
        if (!points[k].outOfControl) {
          points[k].outOfControl = true;
          points[k].rule = "Run of 8 on one side of center line";
        }
      }
    }
  });
}

/** Individuals (X) and moving-range charts for individual observations. */
export function imrChart(values: number[], labels: string[] = []): { i: ControlChart; mr: ControlChart } {
  const n = values.length;
  const suff = sufficiency(n);
  const xbar = mean(values);
  const mrs = values.slice(1).map((v, k) => Math.abs(v - values[k]));
  const mrbar = mean(mrs);
  const ucl = xbar + 2.66 * mrbar;
  const lcl = Math.max(0, xbar - 2.66 * mrbar);
  const iPoints: ControlPoint[] = values.map((v, k) => {
    const out = v > ucl || v < lcl;
    return { i: k + 1, label: labels[k] ?? String(k + 1), value: v, ucl, cl: xbar, lcl, outOfControl: out, rule: out ? "Beyond 3σ limit" : undefined };
  });
  if (suff.sufficient) applyRunRule(iPoints, xbar);
  const mrUcl = 3.267 * mrbar;
  const mrPoints: ControlPoint[] = mrs.map((v, k) => {
    const out = v > mrUcl;
    return { i: k + 2, label: labels[k + 1] ?? String(k + 2), value: v, ucl: mrUcl, cl: mrbar, lcl: 0, outOfControl: out, rule: out ? "Beyond UCL" : undefined };
  });
  return {
    i: { kind: "I", points: suff.sufficient ? iPoints : [], cl: xbar, ucl, lcl, ...suff },
    mr: { kind: "MR", points: suff.sufficient ? mrPoints : [], cl: mrbar, ucl: mrUcl, lcl: 0, ...suff },
  };
}

/** p-chart for proportion defective with variable subgroup sizes. */
export function pChart(defects: number[], sizes: number[], labels: string[] = []): ControlChart {
  const valid = defects.map((d, k) => ({ d, n: sizes[k], label: labels[k] ?? String(k + 1) })).filter((s) => s.n > 0);
  const suff = sufficiency(valid.length);
  const totalD = valid.reduce((a, s) => a + s.d, 0);
  const totalN = valid.reduce((a, s) => a + s.n, 0);
  const pbar = totalN ? totalD / totalN : 0;
  const points: ControlPoint[] = valid.map((s, k) => {
    const sigma = Math.sqrt((pbar * (1 - pbar)) / s.n);
    const ucl = Math.min(1, pbar + 3 * sigma);
    const lcl = Math.max(0, pbar - 3 * sigma);
    const p = s.d / s.n;
    const out = p > ucl || p < lcl;
    return { i: k + 1, label: s.label, value: p, ucl, cl: pbar, lcl, outOfControl: out, rule: out ? "Beyond 3σ limit" : undefined };
  });
  if (suff.sufficient) applyRunRule(points, pbar);
  const avgN = valid.length ? totalN / valid.length : 0;
  const sAvg = avgN ? Math.sqrt((pbar * (1 - pbar)) / avgN) : 0;
  // np ≥ 5 heuristic for normal approximation adequacy
  const lowNp = pbar * avgN < 5 && valid.length > 0;
  const warning = [suff.warning, lowNp ? "Average n·p̄ < 5 — normal approximation for p-chart limits is weak." : undefined]
    .filter(Boolean)
    .join(" ");
  return {
    kind: "p",
    points: suff.sufficient ? points : [],
    cl: pbar,
    ucl: Math.min(1, pbar + 3 * sAvg),
    lcl: Math.max(0, pbar - 3 * sAvg),
    sufficient: suff.sufficient,
    warning: warning || undefined,
  };
}

export function fmt(n: number, digits = 2) {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
