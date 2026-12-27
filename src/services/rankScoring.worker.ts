import { loadRankSample, scoreSample } from "./liveRank";
import type { SquadPlayer } from "../types";

// Keep the sample, its downloads and squad scoring off the table's UI thread.
self.onmessage = async ({ data }: MessageEvent<{
  gameweek: number; players: SquadPlayer[]; autosubs: boolean; revision: number;
}>) => {
  const sample = await loadRankSample(data.gameweek);
  const curve = sample && scoreSample(sample, data.players, data.autosubs);
  self.postMessage({ revision: data.revision, curve, complete: sample?.complete });
};
