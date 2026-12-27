export type Language = "fi" | "en";
export type PlayerState = "finished" | "live" | "upcoming";

/** Round totals from the existing FPL live response, including double gameweeks. */
export interface PlayerLiveStats {
  bps?: number;
  defensive_contribution?: number;
  clearances_blocks_interceptions?: number;
  recoveries?: number;
  tackles?: number;
  saves?: number;
  goals_conceded?: number;
  expected_goals?: string | number;
  expected_assists?: string | number;
  expected_goal_involvements?: string | number;
  expected_goals_conceded?: string | number;
}

export interface SquadPlayer {
  id: number;
  squadPosition: number;
  name: string;
  club: string;
  clubCode: number;
  /** Premier League player code used by the portrait CDN, distinct from the FPL id. */
  photoCode?: number;
  opponent: string;
  venue: "H" | "A";
  position: "GK" | "DEF" | "MID" | "FWD";
  points: number;
  bonus: number;
  minutes: number;
  cost: number;
  /**
   * What this squad paid for him, which is not what he costs: FPL keeps it to the manager's
   * own team page, so it is reconstructed from the transfer log and the season's start
   * prices. It is the only figure a selling price can be worked out from.
   */
  purchasePrice?: number;
  pointBreakdown?: Array<{ fixture: number; stats: Array<{ identifier: string; value: number; points: number }> }>;
  liveStats?: PlayerLiveStats;
  ownership: number;
  /** FPL's own availability letter: a, d, i, s or u. Absent on demo data. */
  status?: string;
  /** FPL's own chance of playing the next round, 0–100. Null unless he is a doubt. */
  chance?: number | null;
  /** FPL's own sentence about why, which is the text its site shows on hover. */
  news?: string;
  newsAt?: string | null;
  /** Starts so far, and how many games his club has played, for the flag FPL does not raise. */
  starts?: number;
  teamGames?: number;
  /** FPL's own 1–5 fixture difficulty, from the player's side of the tie. */
  difficulty?: number;
  /** Kick-off of the fixture this player is waiting for. */
  kickoff?: string;
  state: PlayerState;
  fixtures?: Array<{ state: PlayerState }>;
  starter: boolean;
  captain?: boolean;
  viceCaptain?: boolean;
}

export type FixtureStatus = "upcoming" | "live" | "provisional" | "final";

export interface FixtureStatEntry {
  id?: number;
  photoCode?: number;
  name: string;
  club: string;
  value: number;
  /** Distinguishes the two sides of a combined category: card colour, penalty outcome. */
  variant?: "yellow" | "red" | "saved" | "missed";
  /** Only set for defCon, to check the entry's value against the threshold for his position. */
  position?: SquadPlayer["position"];
}

export type FixtureStatKey = "goals" | "ownGoals" | "assists" | "cards" | "bonus" | "bps" | "defCon" | "saves" | "penalties";

export interface FixtureStatCategory {
  key: FixtureStatKey;
  entries: FixtureStatEntry[];
}

export interface GameweekFixture {
  id: number;
  kickoff: string;
  home: string;
  away: string;
  homeName?: string;
  awayName?: string;
  homeScore: number | null;
  awayScore: number | null;
  minutes: number;
  status: FixtureStatus;
  /** FPL's own per-match breakdown, once the fixture has kicked off. */
  stats?: FixtureStatCategory[];
}

export interface SquadSwap { incoming: number; outgoing: number }

export interface ManagerRow {
  automaticSubs?: SquadSwap[];
  gameweekHistory?: Array<{ gameweek: number; month: string; points: number; hit: number }>;
  id: number;
  position: number;
  previousPosition: number;
  teamName: string;
  managerName: string;
  gameweekPoints: number;
  provisionalBonus: number;
  totalPoints: number;
  overallRank: number;
  /**
   * The stored season total. Other squads can move past this row even when it stays unchanged.
   */
  rankedPoints: number;
  previousOverallRank: number;
  captain: string;
  captainPoints: number;
  transfers: Array<{ out: string; in: string; outId?: number; inId?: number; outPoints: number; inPoints: number }>;
  hit: number;
  chip?: string;
  availableChips: string[];
  usedChips: string[];
  freeTransfersAfter?: number;
  wildcardPreviousTeamPoints?: number;
  seasonTransfers: number;
  seasonHitPoints: number;
  benchPointsBeforeGw: number;
  teamValue: number;
  previousTeamValue: number;
  finished: number;
  live: number;
  upcoming: number;
  form: number[];
  /** Which gameweek each form figure belongs to, so the series can label itself. */
  formGameweeks: number[];
  formRankMovement: number[];
  squad: SquadPlayer[];
}

/** One of FPL's own projections: how far along the player is expected to be in `offset` days. */
export interface PriceProjection {
  /** 0 is tonight's change, 1 tomorrow's, 2 the one after. */
  offset: number;
  /** Can pass 100, which is the point at which the price moves. */
  percent: number;
  /** FPL's own confidence, -5…5. Negative is a fall. */
  likelihood: number;
}

export interface PriceRow {
  id: number;
  name: string;
  club: string;
  clubCode: number;
  position: SquadPlayer["position"];
  cost: number;
  /** Price movement since the season started, in millions. */
  costChangeStart: number;
  ownership: number;
  netTransfers: number;
  /** Progress toward the next change: 100 is where the price moves. Negative is a fall. */
  progress: number;
  projections: PriceProjection[];
  /** Percentage points per hour, derived from the projections a day apart. */
  perHour: number;
  lockedUntil: string | null;
  calibrating: boolean;
}

export type PlayerFlag = {
  /** `out` is red, `major` a doubt of 50 or less, `doubt` the ordinary 75. */
  level: "out" | "major" | "doubt" | "none";
  chance: number | null;
};

/** One player FPL has something to say about, with the league's exposure to him attached. */
export interface PlayerNews {
  id: number;
  name: string;
  club: string;
  position: SquadPlayer["position"];
  cost: number;
  ownership: number;
  status: string;
  chance: number | null;
  news: string;
  newsAt: string | null;
  /** FPL's own link to the club's word on it, when it has one. */
  link?: string;
  starts: number;
  minutes: number;
  teamGames: number;
  /** Which squads in this league hold him, and whether he is in their eleven. */
  owners: Array<{ managerId: number; teamName: string; starter: boolean; captain: boolean }>;
}

/**
 * FPL's own season figures for one player.
 *
 * The bootstrap carries a hundred and nine fields per element and the statistics page lets
 * a reader choose which of them to look at, so the useful ones are carried through rather
 * than picked over here. Everything in this shape is FPL's own and is a season total; the
 * per-match figures live in `services/insights.ts` and come from somewhere else.
 */
export interface PlayerStat {
  id: number;
  totalPoints: number;
  eventPoints: number;
  form: number;
  pointsPerGame: number;
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  goalsConceded: number;
  ownGoals: number;
  penaltiesSaved: number;
  penaltiesMissed: number;
  yellowCards: number;
  redCards: number;
  saves: number;
  bonus: number;
  bps: number;
  influence: number;
  creativity: number;
  threat: number;
  ictIndex: number;
  expectedGoals: number;
  expectedAssists: number;
  expectedGoalInvolvements: number;
  expectedGoalsConceded: number;
  defensiveContribution: number;
  clearancesBlocksInterceptions: number;
  recoveries: number;
  tackles: number;
  dreamteamCount: number;
  valueSeason: number;
  transfersInEvent: number;
  transfersOutEvent: number;
  /** 1 is the first-choice taker; absent when he is not on the list at all. */
  penaltiesOrder: number | null;
  cornersOrder: number | null;
  freekicksOrder: number | null;
}

export interface PriceMarket {
  /** FPL publishes the exact change times; the countdown is not guesswork. */
  deadlines: string[];
  /** The next gameweek deadline, which is as far ahead as the price page looks. */
  gameweekDeadline: string | null;
  players: PriceRow[];
}

import type { FeedEvent } from "./services/liveFeed";

export interface DashboardData {
  leagueName: string;
  gameweek: number;
  deadline: string;
  /** The gameweek after this one, which the header counts down to once this one is done. */
  nextEvent?: { gameweek: number; deadline: string };
  updatedAt: string;
  isPreview: boolean;
  rosterOnly?: boolean;
  dataPending?: boolean;
  pointsFinalized: boolean;
  activeMonths: string[];
  fixtures?: GameweekFixture[];
  fixtureKickoffs?: Record<number, string>;
  recentPlayerMatches?: Record<number, { points: number; matches: number }>;
  clubStrength?: Record<string, number>;
  completedFixtures?: DashboardData["planningFixtures"];
  planningFixtures?: Array<{ gameweek: number; home: string; away: string; homeDifficulty: number; awayDifficulty: number; kickoff: string }>;
  managers: ManagerRow[];
  /** FPL's own average score per gameweek, which is what form is measured against. */
  gameweekAverages?: Record<number, number>;
  prices?: PriceMarket;
  /** Every player FPL has flagged or written a note about, league exposure included. */
  playerNews?: PlayerNews[];
  /** FPL's own season figures, for the statistics page's column picker. */
  playerStats?: PlayerStat[];
  /** Current player details for the full FPL catalogue, including unowned players. */
  players?: SquadPlayer[];
  /** Only demo data carries its own feed; live data reads it from the Worker. */
  feed?: FeedEvent[];
}
