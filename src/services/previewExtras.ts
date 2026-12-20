import { lists, type Solio } from "../solio";
import type { DashboardData, Language } from "../types";
import { planningClubName, type PlanningHighlight } from "./planning";

type Fixtures = NonNullable<DashboardData["planningFixtures"]>;
function matches(fixtures: Fixtures, club: string) {
  return fixtures
    .filter((f) => f.home === club || f.away === club)
    .sort(
      (a, b) =>
        a.gameweek - b.gameweek ||
        (a.kickoff ?? "").localeCompare(b.kickoff ?? ""),
    )
    .map((f) => ({
      gameweek: f.gameweek,
      opponent: f.home === club ? f.away : f.home,
      venue: f.home === club ? ("H" as const) : ("A" as const),
      difficulty: f.home === club ? f.homeDifficulty : f.awayDifficulty,
      kickoff: f.kickoff,
    }));
}

export function fixtureSwings(data: DashboardData) {
  const future = data.planningFixtures ?? [];
  const clubs = new Set(future.flatMap((f) => [f.home, f.away]));
  return [...clubs].flatMap((club) => {
    const past = matches(data.completedFixtures ?? [], club)
      .sort((a, b) => a.kickoff.localeCompare(b.kickoff))
      .slice(-5);
    const next = matches(future, club).slice(0, 5);
    if (
      past.length !== 5 ||
      next.length !== 5 ||
      [...past, ...next].some((f) => !(f.difficulty >= 1 && f.difficulty <= 5))
    )
      return [];
    const before = past.reduce((n, f) => n + f.difficulty, 0);
    const after = next.reduce((n, f) => n + f.difficulty, 0);
    return [
      {
        club,
        before: before / 5,
        after: after / 5,
        change: (after - before) / 5,
        next,
      },
    ];
  });
}

export function valueGroups(data: DashboardData, solio: Solio) {
  const projections = new Map(
    lists.flatMap((k) => solio[k]).map((p) => [p.id, p.prPoints]),
  );
  return (data.players ?? [])
    .flatMap((player) => {
      const xp = projections.get(player.id);
      return xp != null && xp > 0 && player.cost > 0
        ? [{ player, xp, ratio: xp / player.cost }]
        : [];
    })
    .sort((a, b) => b.ratio - a.ratio || b.xp - a.xp);
}

export function previewExtras(
  data: DashboardData,
  solio: Solio | null,
  language: Language,
  selected: Record<string, string>,
): PlanningHighlight[] {
  const fi = language === "fi";
  const cards: PlanningHighlight[] = [];
  const swings = fixtureSwings(data);
  const points = new Map(data.playerStats?.map((p) => [p.id, p.totalPoints]));
  for (const easier of [true, false]) {
    const id = easier ? "easier" : "harder";
    const choices = swings
      .filter((x) => (easier ? x.change < 0 : x.change > 0))
      .sort(
        (a, b) =>
          Math.abs(b.change) - Math.abs(a.change) ||
          a.club.localeCompare(b.club),
      )
      .slice(0, 3);
    const pick = choices.find((x) => x.club === selected[id]) ?? choices[0];
    if (!pick) continue;
    const { club, next } = pick;
    cards.push({
      id,
      tone: easier ? "mint" : "gold",
      title: easier
        ? fi
          ? "Helpottuva ohjelma"
          : "Easier fixtures"
        : fi
          ? "Vaikeutuva ohjelma"
          : "Tougher fixtures",
      label: fi ? "FPL · Edelliset 5 → seuraavat 5" : "FPL · Last 5 → next 5",
      filters: choices.map((x) => ({
        key: x.club,
        label: x.club + " " + (x.change > 0 ? "+" : "") + x.change.toFixed(1),
      })),
      activeFilter: club,
      club: { code: club, name: planningClubName(data, club) },
      note:
        planningClubName(data, club) +
        " · FDR " +
        pick.before.toFixed(1) +
        " → " +
        pick.after.toFixed(1) +
        (fi ? " · 1 helppo, 5 vaikea" : " · 1 easy, 5 hard"),
      fixtures: next.map((f) => ({
        ...f,
        opponentName: planningClubName(data, f.opponent),
      })),
      rows: (data.players ?? [])
        .filter(
          (p) =>
            p.club === club &&
            points.has(p.id) &&
            (!p.status || p.status === "a"),
        )
        .sort((a, b) => points.get(b.id)! - points.get(a.id)!)
        .slice(0, 3)
        .map((p) => ({
          playerId: p.id,
          name: p.name,
          detail: points.get(p.id) + (fi ? " kausipistettä" : " season points"),
          value: "£" + p.cost.toFixed(1) + "m",
        })),
    });
  }
  if (solio) {
    const ranked = valueGroups(data, solio);
    const filters = ["GK", "DEF", "MID", "FWD"]
      .filter((pos) => ranked.some((x) => x.player.position === pos))
      .map((key) => ({ key, label: key }));
    const position =
      filters.find((f) => f.key === selected.value)?.key ??
      ranked[0]?.player.position;
    if (position)
      cards.push({
        id: "value",
        title: fi ? "Vastinetta rahalle" : "Value for money",
        tone: "purple",
        label: "Solio Analytics · GW " + solio.gameweek,
        filters,
        activeFilter: position,
        note: fi
          ? "xP / £1m · Solion kärkilistat · xP > 0"
          : "xP / £1m · Solio leaderboards · xP > 0",
        rows: ranked
          .filter((x) => x.player.position === position)
          .slice(0, 5)
          .map(({ player: p, xp, ratio }) => ({
            playerId: p.id,
            name: p.name,
            detail:
              p.club +
              " · £" +
              p.cost.toFixed(1) +
              "m · " +
              xp.toFixed(2) +
              " xP",
            value: ratio.toFixed(2),
          })),
      });
  }
  return cards;
}
