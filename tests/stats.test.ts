import { describe as d, expect, it } from "vitest";
import { describe, histogram, imrChart, pChart, pareto, pearson, quantile, sturges } from "@/lib/stats";

d("descriptive statistics", () => {
  it("computes mean, median, sample SD, range", () => {
    const s = describe([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(s.n).toBe(8);
    expect(s.mean).toBe(5);
    expect(s.median).toBe(4.5);
    expect(s.min).toBe(2);
    expect(s.max).toBe(9);
    expect(s.range).toBe(7);
    expect(s.sd).toBeCloseTo(2.13809, 4); // sample SD
  });
  it("handles empty input", () => {
    expect(describe([]).n).toBe(0);
    expect(Number.isNaN(describe([]).mean)).toBe(true);
  });
  it("linear-interpolated quantiles", () => {
    expect(quantile([1, 2, 3, 4], 0.25)).toBeCloseTo(1.75);
  });
});

d("histogram", () => {
  it("counts every observation exactly once", () => {
    const xs = Array.from({ length: 100 }, (_, i) => i % 17);
    const bins = histogram(xs, 5);
    expect(bins).toHaveLength(5);
    expect(bins.reduce((a, b) => a + b.count, 0)).toBe(100);
  });
  it("uses Sturges rule by default", () => {
    expect(sturges(100)).toBe(8);
    expect(histogram(Array.from({ length: 100 }, (_, i) => i))).toHaveLength(8);
  });
});

d("pareto", () => {
  it("sorts descending, accumulates to 100% and marks vital few from data", () => {
    const rows = pareto({ a: 10, b: 50, c: 30, d: 10 }, {}, 80);
    expect(rows.map((r) => r.key)).toEqual(["b", "c", "a", "d"]);
    expect(rows[rows.length - 1].cumPct).toBeCloseTo(100);
    expect(rows.filter((r) => r.vital).map((r) => r.key)).toEqual(["b", "c"]);
  });
  it("does not force 80/20 — uniform data needs most categories", () => {
    const rows = pareto({ a: 1, b: 1, c: 1, d: 1, e: 1 }, {}, 80);
    expect(rows.filter((r) => r.vital)).toHaveLength(4);
  });
});

d("correlation", () => {
  it("perfect positive/negative", () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1);
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1);
  });
  it("undefined for constant series", () => {
    expect(Number.isNaN(pearson([1, 1, 1], [1, 2, 3]))).toBe(true);
  });
});

d("control charts", () => {
  it("I-MR limits use 2.66 and 3.267 constants", () => {
    const xs = [10, 12, 11, 13, 12, 11, 10, 12, 13, 11, 12, 10, 11, 12, 13, 12, 11, 10, 12, 11];
    const { i, mr } = imrChart(xs);
    const mrbar = xs.slice(1).reduce((a, v, k) => a + Math.abs(v - xs[k]), 0) / (xs.length - 1);
    const xbar = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(i.cl).toBeCloseTo(xbar);
    expect(i.ucl).toBeCloseTo(xbar + 2.66 * mrbar);
    expect(mr.ucl).toBeCloseTo(3.267 * mrbar);
    expect(i.sufficient).toBe(true);
    expect(i.warning).toBeUndefined();
  });
  it("flags points beyond limits", () => {
    const xs = [10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 40];
    const { i } = imrChart(xs);
    expect(i.points[19].outOfControl).toBe(true);
  });
  it("warns and withholds limits when data is insufficient", () => {
    const { i } = imrChart([1, 2, 3, 4, 5]);
    expect(i.sufficient).toBe(false);
    expect(i.points).toHaveLength(0);
    expect(i.warning).toMatch(/at least/);
  });
  it("provisional warning between 8 and 19 points", () => {
    const { i } = imrChart([1, 2, 3, 2, 1, 2, 3, 2, 1, 2]);
    expect(i.sufficient).toBe(true);
    expect(i.warning).toMatch(/provisional/);
  });
  it("p-chart with variable subgroup sizes", () => {
    const def = Array.from({ length: 20 }, () => 3);
    const n = Array.from({ length: 20 }, (_, k) => 40 + k);
    const c = pChart(def, n);
    const pbar = 60 / n.reduce((a, b) => a + b, 0);
    expect(c.cl).toBeCloseTo(pbar);
    expect(c.points[0].ucl).toBeCloseTo(pbar + 3 * Math.sqrt((pbar * (1 - pbar)) / 40));
    expect(c.points[0].lcl).toBe(0);
  });
});
