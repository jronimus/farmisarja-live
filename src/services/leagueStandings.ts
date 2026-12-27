import type { ManagerRow } from "../types";

/** Rank the net live season totals shown in the table; break ties by fewer transfers, then preserve display order. */
export type StandingScore = Pick<ManagerRow, "id" | "position" | "totalPoints" | "provisionalBonus" | "hit" | "seasonTransfers">;

export function liveLeagueStandings<T extends StandingScore>(managers: T[]): T[] {
  const net = (manager: T) => manager.totalPoints + manager.provisionalBonus - manager.hit;
  const sorted = [...managers].sort((a, b) => net(b) - net(a) || a.seasonTransfers - b.seasonTransfers || a.position - b.position || a.id - b.id);
  const positions = new Map<number, number>();
  sorted.forEach((manager, index) => {
    const previous = sorted[index - 1];
    const tied = previous && net(previous) === net(manager) && previous.seasonTransfers === manager.seasonTransfers;
    positions.set(manager.id, tied ? positions.get(previous.id)! : index + 1);
  });
  return managers.map((manager) => ({ ...manager, position: positions.get(manager.id)! }));
}
