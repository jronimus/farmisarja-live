import type { DashboardData, ManagerRow, SquadPlayer } from "../types";
import { provisionalAutosubSquad } from "./fplRules";

export interface RankSample {
  gameweek: number;
  ranked: number;
  complete: boolean;
  // Weight, net points before play, vice id, then 15 (player id * 4 + multiplier) values.
  rows: number[][];
}

export interface RankCurve {
  gameweek: number;
  /** Entries FPL has ranked, which is what a rank is out of. */
  ranked: number;
  /** The weight of the whole sample, which the counts below are out of. */
  weight: number;
  /** Total points → the weight standing strictly above it, densest first. */
  above: Array<[number, number]>;
  scoredAt: string;
  /** How much of the sample is built, 0–1. Below 1 the curve is coarser than it will be. */
  coverage: number;
  /**
   * Every fixture is `finished` — confirmed, not merely at full time — so nothing about
   * this curve can move again. Bonus is still recalculated between the two.
   */
  settled: boolean;
}

const configuredApi = import.meta.env.VITE_FPL_API_URL?.replace(/\/$/, "");

const endpoint = configuredApi?.replace(/\/api$/, "");
let lastRead: { gw: number; until: number; result: Promise<RankSample | null> } | undefined;

// Share the in-flight read across remounts. Never poll a completed sample.
export function loadRankSample(gw: number): Promise<RankSample | null> {
  if (!endpoint) return Promise.resolve(null);
  if (lastRead?.gw === gw && Date.now() < lastRead.until) return lastRead.result;
  const result = fetch(`${endpoint}/rank-sample?gw=${gw}`, { signal: AbortSignal.timeout(15000) })
    .then(async response => {
      if (!response.ok) return null;
      const sample: RankSample = await response.json();
      if (sample?.gameweek !== gw || !sample.ranked || !sample.rows?.length) return null;
      if (sample.complete && lastRead?.gw === gw) lastRead.until = Infinity;
      return sample;
    }).catch(() => null);
  lastRead = { gw, until: Date.now() + 300_000, result };
  return result;
}

export function needsLiveRank(data: Pick<DashboardData, "fixtures" | "pointsFinalized" | "dataPending" | "rosterOnly">) {
  return !data.pointsFinalized && !data.dataPending && !data.rosterOnly &&
    !!data.fixtures?.some(fixture => fixture.status !== "upcoming");
}

export function scoreSample(sample: RankSample, players: SquadPlayer[], autosubs: boolean): RankCurve | null {
  const byId = new Map(players.map(player => [player.id, player]));
  const totals = new Map<number, number>();
  let weight = 0;
  for (const [share, base, vice, ...codes] of sample.rows) {
    if (codes.length !== 15 || codes.some(code => !byId.has(Math.floor(code / 4)))) continue;
    const squad = codes.map((code, index) => {
      const player = byId.get(Math.floor(code / 4))!;
      return { ...player, squadPosition: index + 1, starter: code % 4 > 0,
        captain: code % 4 > 1, viceCaptain: player.id === vice };
    });
    const captain = codes.find(code => code % 4 > 1);
    const multiplier = captain ? captain % 4 : 1;
    const scoring = autosubs && squad.some(player => !player.starter)
      ? provisionalAutosubSquad(squad, true) : squad;
    const total = scoring.reduce((sum, player) => sum + (player.starter
      ? (player.points + player.bonus) * (player.captain ? multiplier : 1) : 0), base);
    totals.set(total, (totals.get(total) ?? 0) + share);
    weight += share;
  }
  if (!weight || weight < sample.ranked * 0.9) return null;
  let running = 0;
  const above = [...totals.keys()].sort((a, b) => b - a).map((points): [number, number] => {
    const row: [number, number] = [points, running];
    running += totals.get(points)!;
    return row;
  });
  return { gameweek: sample.gameweek, ranked: sample.ranked, weight, above,
    coverage: weight / sample.ranked, scoredAt: new Date().toISOString(), settled: false };
}

export function liveOverallRank(manager: Pick<ManagerRow, "totalPoints" | "provisionalBonus" | "hit">, curve: RankCurve | null) {
  return estimateRank(manager.totalPoints + manager.provisionalBonus - manager.hit, curve);
}

/**
 * Where a total stands.
 *
 * The curve is sorted densest first, and each row carries the weight strictly above its own
 * total — so the first row at or below ours already counts everyone ahead of us. No
 * interpolation: a rank is a count, and between two sampled totals there is nobody to
 * count.
 */
export function estimateRank(total: number, curve: RankCurve | null): number | null {
  if (!curve || !curve.weight || !curve.above.length) return null;
  const row = curve.above.find(([points]) => points <= total);
  const above = row ? row[1] : curve.weight;
  return Math.min(curve.ranked, 1 + Math.round((above / curve.weight) * curve.ranked));
}
