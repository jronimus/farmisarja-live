import { describe, expect, it, vi } from "vitest";
import type { SquadPlayer, GameweekFixture } from "../types";
import { liveOverallRank, scoreSample, needsLiveRank, estimateRank, type RankCurve } from "./liveRank";

// A field of a million, sampled as four equal quarters scoring 90, 70, 50 and 30.
const curve: RankCurve = {
  gameweek: 2,
  ranked: 1_000_000,
  weight: 400,
  above: [[90, 0], [70, 100], [50, 200], [30, 300]],
  scoredAt: "2026-08-29T15:00:00Z",
  coverage: 1,
  settled: false,
};

describe("live overall rank", () => {
  it("counts who stands above a total, because that is what a rank is", () => {
    expect(estimateRank(90, curve)).toBe(1);
    expect(estimateRank(70, curve)).toBe(250_001);
    expect(estimateRank(50, curve)).toBe(500_001);
    expect(estimateRank(30, curve)).toBe(750_001);
  });

  it("does not interpolate between two sampled totals, because nobody is there", () => {
    // There are no sampled scores between these values.
    expect(estimateRank(89, curve)).toBe(estimateRank(71, curve));
    expect(estimateRank(89, curve)).toBe(250_001);
  });

  it("puts a total above the whole sample first and one below it last", () => {
    expect(estimateRank(200, curve)).toBe(1);
    expect(estimateRank(0, curve)).toBe(1_000_000);
  });

  it("has nothing to say without a curve", () => {
    expect(estimateRank(60, null)).toBeNull();
    expect(estimateRank(60, { ...curve, above: [] })).toBeNull();
    expect(estimateRank(60, { ...curve, weight: 0 })).toBeNull();
  });
});

describe("browser live ranks", () => {
  const codes = Array.from({ length: 15 }, (_, i) => (i + 1) * 4 + (i === 0 ? 2 : i < 11 ? 1 : 0));
  const sample = { gameweek: 17, ranked: 1000, complete: true, rows: [
    [500, 94, 2, 13, ...codes], [500, 70, 2, 14, ...codes],
  ] };
  const players = codes.map((_, i) => ({ id: i + 1, minutes: 90, points: 0, bonus: 0 } as SquadPlayer));
  it("moves an unchanged manager when the field scores, counting captain and hit once", () => {
    const row = { totalPoints: 104, hit: 4, provisionalBonus: 0, seasonTransfers: 14 };
    expect(liveOverallRank(row, scoreSample(sample, players, true))).toBe(1);
    const updated = players.map(player => player.id === 1 ? { ...player, points: 4 } : player);
    expect(liveOverallRank(row, scoreSample(sample, updated, true))).toBe(501);
    expect(liveOverallRank(row, scoreSample(sample, [], false))).toBeNull();
  });
  it("counts strictly fewer transfers only at the same net total", () => {
    const scored = scoreSample(sample, players, true);
    expect(estimateRank(94, scored, 12)).toBe(1);
    expect(estimateRank(94, scored, 13)).toBe(1);
    expect(estimateRank(94, scored, 14)).toBe(501);
    expect(estimateRank(70, scored, 14)).toBe(501);
    expect(estimateRank(70, scored, 15)).toBe(1000);
  });
  it("only starts after kick-off and hands back to FPL at confirmation", () => {
    const fixtures = [{ status: "live" } as GameweekFixture];
    expect(needsLiveRank({ fixtures, pointsFinalized: false })).toBe(true);
    expect(needsLiveRank({ fixtures: [{ status: "final" } as GameweekFixture], pointsFinalized: false })).toBe(true);
    expect(needsLiveRank({ fixtures, pointsFinalized: true })).toBe(false);
    expect(needsLiveRank({ fixtures, pointsFinalized: false, dataPending: true })).toBe(false);
    expect(needsLiveRank({ fixtures: [{ status: "upcoming" } as GameweekFixture], pointsFinalized: false })).toBe(false);
  });
  it("refreshes only the last growing block and retains the full field on a network failure", async () => {
    vi.stubEnv("VITE_FPL_API_URL", "https://example.org/api");
    vi.resetModules();
    vi.useFakeTimers();
    const rows = Array.from({length: 512}, (_, i) => [i % 4, 94, 2, 13, ...codes]);
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ ...sample, rows, block: 0, full: true, complete: false }))
      .mockResolvedValueOnce(Response.json({ ...sample, rows, block: 1, full: false, complete: false }))
      .mockRejectedValueOnce(new Error("offline"));
    vi.stubGlobal("fetch", fetcher);
    try {
      const {loadRankSample} = await import("./liveRank");
      expect((await loadRankSample(17))?.rows).toHaveLength(1024);
      vi.advanceTimersByTime(900_001);
      expect((await loadRankSample(17))?.rows).toHaveLength(1024);
      expect(fetcher.mock.calls.map(call => call[0].slice(-7))).toEqual(["block=0","block=1","block=1"]);
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
  it("shares pending requests and never reloads a complete sample for the same GW", async () => {
    vi.stubEnv("VITE_FPL_API_URL", "https://example.org/api");
    vi.resetModules();
    vi.useFakeTimers();
    const fetcher = vi.fn(async () => Response.json({ ...sample, block: 0, full: true,
      rows: Array.from({length: 512}, (_, i) => [i % 4, 94, 2, 13, ...codes]) }));
    vi.stubGlobal("fetch", fetcher);
    try {
      const { loadRankSample } = await import("./liveRank");
      await Promise.all([loadRankSample(17), loadRankSample(17)]);
      vi.advanceTimersByTime(3_600_000);
      const loaded = await loadRankSample(17);
      expect(loaded?.rows).toHaveLength(512);
      expect(loaded?.rows.reduce((sum,row) => sum + row[0],0)).toBeCloseTo(1000);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(await loadRankSample(18)).toBeNull();
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});
