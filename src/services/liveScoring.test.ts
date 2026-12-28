import { describe, expect, it } from "vitest";
import { gameweekSettled, benchPoints, captainInfo, provisionalGameweekPoints, rankedByProjectedTotals, scoredManagers, weightedProgress } from "./liveScoring";
import type { ManagerRow, SquadPlayer } from "../types";

/**
 * The league's live projections are the widget's and the table's shared source of truth,
 * so the guarantees that matter are pinned here: projected substitutions are counted once
 * and never double-counted once FPL settles, the armband doubles, and ordering follows the
 * projected totals.
 */

function player(over: Partial<SquadPlayer> = {}): SquadPlayer {
  return {
    id: over.id ?? 1, squadPosition: over.squadPosition ?? 1, name: over.name ?? "P", club: "C", clubCode: 1,
    opponent: "X", venue: "H", position: over.position ?? "MID", points: over.points ?? 0, bonus: over.bonus ?? 0,
    minutes: over.minutes ?? 90, cost: 5, ownership: 1, state: over.state ?? "finished",
    fixtures: over.fixtures ?? [{ state: over.state ?? "finished" }], starter: over.starter ?? true,
    captain: over.captain ?? false, viceCaptain: over.viceCaptain ?? false,
  };
}

function manager(over: Partial<ManagerRow> = {}): ManagerRow {
  return {
    id: over.id ?? 1, position: over.position ?? 1, previousPosition: over.previousPosition ?? 1,
    teamName: over.teamName ?? `Team ${over.id ?? 1}`, managerName: over.managerName ?? "Manager",
    gameweekPoints: over.gameweekPoints ?? 0, provisionalBonus: 0, totalPoints: over.totalPoints ?? 0,
    overallRank: 1, rankedPoints: 0, previousOverallRank: 0, captain: over.captain ?? "", captainPoints: 0, chip: over.chip,
    transfers: [], hit: over.hit ?? 0, availableChips: [], usedChips: [], seasonTransfers: 0, seasonHitPoints: 0,
    benchPointsBeforeGw: 0, teamValue: 100, previousTeamValue: 100, finished: 0, live: 0, upcoming: 0,
    form: [], formGameweeks: [], formRankMovement: [], squad: over.squad ?? [], wildcardPreviousTeamPoints: undefined,
    freeTransfersAfter: 0,
  };
}

/** A full eleven with one goalkeeper and a fit bench. */
function squad(): SquadPlayer[] {
  return [
    player({ id: 1, position: "GK", squadPosition: 1, points: 4 }),
    player({ id: 2, position: "DEF", squadPosition: 2 }),
    player({ id: 3, position: "DEF", squadPosition: 3 }),
    player({ id: 4, position: "DEF", squadPosition: 4, minutes: 0, points: 0 }),
    player({ id: 5, position: "DEF", squadPosition: 5 }),
    player({ id: 6, position: "MID", squadPosition: 6, points: 6 }),
    player({ id: 7, position: "MID", squadPosition: 7, points: 5 }),
    player({ id: 8, position: "MID", squadPosition: 8, points: 4 }),
    player({ id: 9, position: "FWD", squadPosition: 9, points: 7 }),
    player({ id: 10, position: "FWD", squadPosition: 10 }),
    player({ id: 11, position: "FWD", squadPosition: 11 }),
    player({ id: 12, position: "MID", squadPosition: 12, starter: false, points: 20 }),
    player({ id: 13, position: "DEF", squadPosition: 13, starter: false }),
    player({ id: 14, position: "MID", squadPosition: 14, starter: false }),
    player({ id: 15, position: "GK", squadPosition: 15, starter: false }),
  ];
}

describe("provisionalGameweekPoints", () => {
  it("counts the projected substitution instead of the blanked starter", () => {
    const m = manager({ squad: squad() });
    // Without autosubs the blanked fourth defender scores 0; with them the fit bench
    // midfielder's 20 replaces him, exactly once.
    expect(provisionalGameweekPoints(m, false)).toBe(26);
    expect(provisionalGameweekPoints(m, true)).toBe(46);
  });

  it("doubles the captain and triples him under the triple captain chip", () => {
    const base = squad().map((p) => ({ ...p, captain: p.id === 6 }));
    expect(provisionalGameweekPoints(manager({ squad: base }), false)).toBe(32);
    expect(provisionalGameweekPoints(manager({ squad: base, chip: "TC" } as Partial<ManagerRow>), false)).toBe(38);
  });

  it("ignores a bench player who cannot replace anyone", () => {
    // The fit-but-blanked bench midfielder cannot come in for a blanked defender,
    // so his points stay on the bench.
    const blankedBench = squad().map((p) => (p.id === 12 ? { ...p, minutes: 0, points: 20 } : p));
    expect(provisionalGameweekPoints(manager({ squad: blankedBench }), true)).toBe(26);
  });
});

describe("scoredManagers", () => {
  it("never counts a settled gameweek twice", () => {
    const settled = manager({ squad: squad(), gameweekPoints: 46, totalPoints: 46 });
    const [row] = scoredManagers([settled], true, false);
    expect(row).toBe(settled);
    expect(row.gameweekPoints).toBe(46);
  });

  it("projects the gap while matches are live and reorders by projected totals", () => {
    const low = manager({ id: 1, squad: squad(), gameweekPoints: 26, totalPoints: 26 });
    const high = manager({ id: 2, squad: [], gameweekPoints: 90, totalPoints: 90 });
    const rows = scoredManagers([low, high], true, true);
    // The ordering lives in `position`, the way the table reads it: the projected leader
    // is first even though the input order says otherwise.
    expect(rows.find((row) => row.id === 2)!.position).toBe(1);
    expect(rows.find((row) => row.id === 1)!.position).toBe(2);
    expect(rows.find((row) => row.id === 1)!.gameweekPoints).toBe(46);
  });

  it("keeps FPL ordering while roster data is pending", () => {
    const rows = scoredManagers([manager({ id: 1, squad: squad() }), manager({ id: 2, gameweekPoints: 5 })], true, false);
    expect(rows.map((row) => row.id)).toEqual([1, 2]);
  });
});

describe("bench and armband figures", () => {
  it("reports the bench after projected substitutions", () => {
    const m = manager({ squad: squad() });
    // The fit midfielder comes in, so the bench loses him and keeps the other three.
    expect(benchPoints(m, true)).toBe(0);
    expect(benchPoints(m, false)).toBe(20);
  });

  it("passes the armband to the vice when the captain is substituted out", () => {
    const m = manager({ squad: squad().map((p) => ({ ...p, captain: p.id === 4, viceCaptain: p.id === 12 })) });
    // The blanked captain is replaced by the fit bench midfielder, who inherits C.
    expect(captainInfo(m, true).id).toBe(12);
    expect(captainInfo(m, true).points).toBe(40);
    expect(captainInfo(m, false).id).toBe(4);
  });

  it("weights progress by the eleven who can still score", () => {
    const m = manager({ squad: squad() });
    expect(weightedProgress(m, true).total).toBe(11);
  });
});

describe("rankedByProjectedTotals", () => {
  it("orders by the league ranking when the rows carry it", () => {
    const rows = [manager({ id: 1, position: 3 }), manager({ id: 2, position: 1 }), manager({ id: 3, position: 2 })];
    expect(rankedByProjectedTotals(rows).map((row) => row.id)).toEqual([2, 3, 1]);
  });

  it("does not mutate the input and keeps ties in input order", () => {
    const rows = [manager({ id: 1, position: 2 }), manager({ id: 2, position: 2 }), manager({ id: 3, position: 1 })];
    const sorted = rankedByProjectedTotals(rows);
    expect(sorted.map((row) => row.id)).toEqual([3, 1, 2]);
    expect(rows.map((row) => row.id)).toEqual([1, 2, 3]);
  });
});

it("keeps ranks provisional through event processing and stale pre-autosub totals", () => {
  const final = { finished: true, data_checked: true };
  const team = { ...manager({ squad: squad(), hit: 4, totalPoints: 1084, gameweekPoints: 65 }), rankedPoints: 1080 };
  const projected = provisionalGameweekPoints(team, true);
  team.squad[0].points += 74 - projected;
  expect(provisionalGameweekPoints(team, true)).toBe(74);
  const updated = { ...team, gameweekPoints: 74, totalPoints: 1093, rankedPoints: 1089 };
  expect(gameweekSettled({ ...final, finished: false }, [updated])).toBe(false);
  expect(gameweekSettled({ ...final, data_checked: false }, [updated])).toBe(false);
  expect(gameweekSettled(final, [team])).toBe(false);
  expect(gameweekSettled(final, [{ ...updated, rankedPoints: 1080 }])).toBe(false);
  expect(gameweekSettled(final, [updated])).toBe(true);
});
