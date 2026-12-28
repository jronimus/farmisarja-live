import { provisionalAutosubSquad, type ScoringPlayer } from "./fplRules";
import { liveLeagueStandings, type StandingScore } from "./leagueStandings";
import type { ManagerRow, PlayerState, SquadPlayer } from "../types";

type ScoringTeam = { squad: ScoringPlayer[]; chip?: string };
export type ScoringFixture = { team_h: number; team_a: number; started: boolean; finished: boolean; finished_provisional: boolean };

export const chipName = (name: string | null | undefined) => ({ wildcard: "WC", freehit: "FH", bboost: "BB", "3xc": "TC" }[name ?? ""]);
export const positionName = (type: number): SquadPlayer["position"] => (["GK", "DEF", "MID", "FWD"] as const)[type - 1] ?? "MID";

function fixtureState(fixture: ScoringFixture): PlayerState {
  // finished_provisional marks full time; finished follows later when FPL confirms the data.
  if (fixture.finished || fixture.finished_provisional) return "finished";
  if (fixture.started) return "live";
  return "upcoming";
}

export function playerMatchState(playerFixtures: ScoringFixture[]) {
  const states = playerFixtures.map((fixture) => ({ state: fixtureState(fixture) }));
  const state: PlayerState = states.some((item) => item.state === "live") ? "live" : states.length > 0 && states.every((item) => item.state === "finished") ? "finished" : "upcoming";
  return { state, fixtures: states.length ? states : undefined };
}

// Fixture finality only settles player stats. FPL processes autosubs and ranks separately,
// and the cached standings can still lag the event flags.
export function gameweekSettled(event: { finished: boolean; data_checked: boolean }, managers: ManagerRow[]) {
  return event.finished && event.data_checked && managers.every(manager =>
    manager.totalPoints - manager.hit === manager.rankedPoints &&
    provisionalGameweekPoints(manager, true) <= manager.gameweekPoints);
}

// Gross values for the table. The caller deducts the current hit once at display.
export function liveTotals(current: { points: number; total_points: number; event_transfers_cost: number },
  previousTotal: number, picks: { element: number; multiplier: number }[], points: (id: number) => number, official: boolean) {
  const live = picks.reduce((sum, pick) => sum + points(pick.element) * pick.multiplier, 0);
  const gameweekPoints = official ? current.points : Math.max(current.points, live);
  const totalPoints = official ? current.total_points + (current.event_transfers_cost ?? 0) : previousTotal + gameweekPoints;
  return { gameweekPoints, totalPoints };
}

/**
 * The league's own live scoring, shared by the main table and the desktop widget so the
 * two can never disagree. Farmisarja projects its automatic substitutions before FPL
 * processes them: a manager's shown gameweek total is the higher of the official figure and
 * the locally projected one, taken off the hit only once.
 *
 * Gross, like `gameweekPoints`: the hit is taken off where it is displayed.
 */
export function provisionalGameweekPoints(manager: ScoringTeam, autosubs: boolean) {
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
export function captainInfo(manager: ScoringTeam & Pick<ManagerRow, "captain" | "captainPoints">, autosubs: boolean) {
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
export function scoredManagers<T extends ScoringTeam & StandingScore & Pick<ManagerRow, "gameweekPoints">>(managers: T[], autosubs: boolean, ordered: boolean) {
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