import { it, expect } from "vitest";
import { fixtureSwings, valueGroups } from "./previewExtras";
import { lists, type Solio } from "../solio";
import type { DashboardData } from "../types";
it("counts matches including doubles and uses the correct side", () => {
  const games = Array.from({ length: 6 }, (_, i) => ({
    gameweek: 1 + Math.floor(i / 2),
    kickoff: String(i),
    home: "ARS",
    away: "AVL",
    homeDifficulty: i === 0 ? 1 : 4,
    awayDifficulty: 2,
  }));
  const data = {
    completedFixtures: games,
    planningFixtures: games.map((g) => ({
      ...g,
      homeDifficulty: 2,
      awayDifficulty: 3,
    })),
  } as DashboardData;
  expect(fixtureSwings(data).map((x) => x.change)).toEqual([-2, 1]);
  expect(
    fixtureSwings({ ...data, completedFixtures: games.slice(0, 4) }),
  ).toEqual([]);
});
it("ranks distinct positive projections by points per million", () => {
  const data = {
    players: [
      { id: 1, cost: 10 },
      { id: 2, cost: 5 },
      { id: 3, cost: 4 },
      { id: 4, cost: 4 },
    ],
  } as DashboardData;
  const s = Object.fromEntries(
    lists.map((k) => [
      k,
      [
        { id: 1, prPoints: 6 },
        { id: 2, prPoints: 4 },
        { id: 3, prPoints: 0 },
      ],
    ]),
  ) as unknown as Solio;
  expect(valueGroups(data, s).map((x) => x.ratio)).toEqual([0.8, 0.6]);
});
