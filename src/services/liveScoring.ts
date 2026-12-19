import { provisionalAutosubSquad } from "./fplRules";
import { liveLeagueStandings } from "./leagueStandings";
import type { ManagerRow } from "../types";

/**
 * The league's own live scoring, shared by the main table and the desktop widget so the
 * two can never disagree. Farmisarja projects its automatic substitutions before FPL
 * processes them: a manager's shown gameweek total is the higher of the official figure and
 * the locally projected one, taken off the hit only once.
 *
 * Gross, like `gameweekPoints`: the hit is taken off where it is displayed.
 */
export function provisionalGameweekPoints(manager: ManagerRow, autosubs: boolean) {
  const squad = provisionalAutosubSquad(manager.squad, autosubs);
  const scoring = manager.chip === "BB" ? squad : squad.filter((player) => player.starter);
  return scoring.reduce((sum, player) =>
    sum + (player.points + player.bonus) * (player.captain ? (manager.chip === "TC" ? 3 : 2) : 1), 0);
}

/** Weighted progress of the eleven that will actually score, after projected substitutions. */
export function weightedProgress(manager: ManagerRow, autosubs: boolean) {
  const effectiveSquad = provisionalAutosubSquad(manager.squad, autosubs);
  const players = manager.chip === "BB" ? effectiveSquad : effectiveSquad.filter((player) => player.starter);
  return players.reduce((counts, player) => {
    const weight = player.captain ? (manager.chip === "TC" ? 3 : 2) : 1;
    const fixtures = player.fixtures ?? [{ state: player.state }];
    fixtures.forEach((fixture) => {
      counts.total += weight;
      if (fixture.state === "finished") counts.finished += weight;
      if (fixture.state === "live") counts.live += weight;
    });
    return counts;
  }, { finished: 0, live: 0, total: 0 });
}

/** Points sitting on the bench after projected substitutions; a Wildcard card has none. */
export function benchPoints(manager: ManagerRow, autosubs = false) {
  return manager.chip === "BB" ? 0 : provisionalAutosubSquad(manager.squad, autosubs).filter((player) => !player.starter).reduce((sum, player) => sum + player.points + player.bonus, 0);
}

/** The armband as it applies after projected substitutions, with its doubled points. */
export function captainInfo(manager: ManagerRow, autosubs: boolean) {
  const effective = provisionalAutosubSquad(manager.squad, autosubs).find((player) => player.captain);
  const multiplier = manager.chip === "TC" ? 3 : 2;
  return effective
    ? { id: effective.id as number | undefined, name: effective.name, points: (effective.points + effective.bonus) * multiplier }
    : { id: undefined as number | undefined, name: manager.captain, points: manager.captainPoints };
}

/**
 * The rows every surface reads: projected substitutions applied on top of the official
 * figures (never below them, so an officially processed gameweek is not counted twice),
 * optionally re-ranked by the projected totals. `ordered` is false while the roster data
 * is still pending, when FPL's own ordering is the only honest one.
 */
export function scoredManagers(managers: ManagerRow[], autosubs: boolean, ordered: boolean) {
  const scored = managers.map((manager) => {
    const provisional = provisionalGameweekPoints(manager, autosubs);
    if (provisional <= manager.gameweekPoints) return manager;
    const gained = provisional - manager.gameweekPoints;
    return { ...manager, gameweekPoints: provisional, totalPoints: manager.totalPoints + gained };
  });
  return ordered ? liveLeagueStandings(scored) : scored;
}

/**
 * The display order of the league table: the league's own ranking when the rows carry it,
 * otherwise the projected net totals. The widget must never rely on input order, which is
 * the order the roster data arrived in.
 */
export function rankedByProjectedTotals(managers: ManagerRow[]) {
  const ranked = managers.every((manager) => typeof manager.position === "number");
  return [...managers].sort((a, b) => ranked
    ? (a.position as number) - (b.position as number)
    : (b.totalPoints + b.provisionalBonus - b.hit) - (a.totalPoints + a.provisionalBonus - a.hit));
}