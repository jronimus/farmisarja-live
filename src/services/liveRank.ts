import type { DashboardData, ManagerRow, SquadPlayer } from "../types";
import { provisionalAutosubSquad } from "./fplRules";

export interface RankSample {
  gameweek: number;
  ranked: number;
  complete: boolean;
  // Weight, net points before play, vice id, season transfers, then 15 (player id * 4 + multiplier) values.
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
  // Within a score, only strictly fewer transfers rank above the manager.
  ties?: Map<number, Map<number, number>>;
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
interface FieldBlock extends RankSample { block: number; full: boolean }
let loaded: FieldBlock[] = [];
let lastRead: { gw: number; until: number; result: Promise<RankSample | null> } | undefined;

async function readBlocks(gw: number): Promise<RankSample | null> {
  if (loaded[0]?.gameweek !== gw) loaded = [];
  const blocks = loaded;
  // Only re-read the growing tail. A completed block is immutable for this GW.
  for (let block = blocks.at(-1)?.full ? blocks.length : Math.max(0, blocks.length - 1); block < 8; block++) {
    const response = await fetch(`${endpoint}/rank-field?gw=${gw}&block=${block}`, { signal: AbortSignal.timeout(15000) })
      .catch(() => null);
    if (!response?.ok) break;
    const part: FieldBlock = await response.json();
    if (part?.gameweek !== gw || part.block !== block || !part.ranked || !part.rows?.length) break;
    if (blocks.length && blocks[0].ranked !== part.ranked) break;
    if (!blocks[block] || blocks[block].rows.length <= part.rows.length) blocks[block] = part;
    if (!part.full || part.complete) break;
  }
  const last = blocks.at(-1);
  if (!last) return null;
  const rows = blocks.flatMap(part => part.rows);
  if (rows.length < 512) return null;
  // Each tick covers 0–5%, 5–20%, 20–50% and 50–100% equally.
  const shares = [.05, .15, .30, .50];
  const counts = shares.map(() => 0);
  for (const [band] of rows) counts[band]++;
  if (counts.some(count => !count)) return null;
  return { gameweek: gw, ranked: last.ranked, complete: last.complete,
    rows: rows.map(([band,...rest]) => [last.ranked * shares[band] / counts[band], ...rest]) };
}

export function loadRankSample(gw: number): Promise<RankSample | null> {
  if (!endpoint) return Promise.resolve(null);
  if (lastRead?.gw === gw && Date.now() < lastRead.until) return lastRead.result;
  const result = readBlocks(gw).then(sample => {
    if (lastRead?.gw === gw && sample) lastRead.until = sample.complete ? Infinity : Date.now() + 900_000;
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
  const ties = new Map<number, Map<number, number>>();
  let weight = 0;
  for (const [share, base, vice, transfers, ...codes] of sample.rows) {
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
    const counts = ties.get(total) ?? new Map<number, number>();
    counts.set(transfers, (counts.get(transfers) ?? 0) + share);
    ties.set(total, counts);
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
  return { gameweek: sample.gameweek, ranked: sample.ranked, weight, above, ties,
    coverage: weight / sample.ranked, scoredAt: new Date().toISOString(), settled: false };
}

export function liveOverallRank(manager: Pick<ManagerRow, "totalPoints" | "provisionalBonus" | "hit" | "seasonTransfers">, curve: RankCurve | null) {
  return estimateRank(manager.totalPoints + manager.provisionalBonus - manager.hit, curve, manager.seasonTransfers);
}

export function estimateRank(total: number, curve: RankCurve | null, transfers = 0): number | null {
  if (!curve || !curve.weight || !curve.above.length) return null;
  const row = curve.above.find(([points]) => points <= total);
  let above = row ? row[1] : curve.weight;
  for (const [count, share] of curve.ties?.get(total) ?? []) {
    if (count < transfers) above += share;
  }
  return Math.min(curve.ranked, 1 + Math.round((above / curve.weight) * curve.ranked));
}
