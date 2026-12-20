export interface Forecast {
  name: string;
  team: string;
  position: string;
  id?: number;
  prPoints: number;
  ownership?: number;
  opponents?: { opponent: string; isHome: boolean }[];
  captainProjPoints?: number;
  prGoals?: number;
  prAssists?: number;
  prBonusPoints?: number;
  prDefConProb?: number;
  transfers?: number;
  local?: number;
}
export interface ClubForecast {
  team: string;
  code?: string;
  fixtures: NonNullable<Forecast["opponents"]>;
  csProb: number;
  prGoalsFor: number;
  prGoalsAgainst: number;
}
export const lists = [
  "topProjected",
  "topCaptains",
  "topDifferentials",
  "topGoals",
  "topAssists",
  "topBonus",
  "topDefCon",
  "topTransfersIn",
  "topTransfersOut",
] as const;
export type Solio = Record<(typeof lists)[number], Forecast[]> & {
  gameweek: number;
  generatedAt: string;
  deadlineIso: string;
  bestCleanSheets: ClubForecast[];
  bestAttackingFixtures: ClubForecast[];
};
export function valid(
  s: Solio,
  gw: number,
  deadline: string,
  now = Date.now(),
) {
  const age = now - Date.parse(s.generatedAt);
  return (
    s.gameweek === gw &&
    Date.parse(s.deadlineIso) === Date.parse(deadline) &&
    Date.parse(deadline) > now &&
    age >= -300000 &&
    age < 86400000
  );
}
export function ranked(s: Solio) {
  return [
    ...new Map(
      [...s.topProjected, ...s.topDifferentials]
        .filter((p) => p.id && p.local != null)
        .map((p) => [p.id, p]),
    ).values(),
  ].sort(
    (a, b) =>
      b.prPoints * (1 - b.local! / 100) - a.prPoints * (1 - a.local! / 100),
  );
}
