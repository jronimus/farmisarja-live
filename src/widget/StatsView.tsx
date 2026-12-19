import { useMemo, useState } from "react";
import { translations } from "../i18n";
import type { DashboardData, Language, PlayerStat } from "../types";

/**
 * The season statistics in the widget's compact form: choose one metric, and the league's
 * catalogue ranks itself against it. Same figures the statistics page computes; the picker
 * and the bars replace the wide table so narrow widths stay readable.
 */

const METRICS: Array<[keyof PlayerStat, string, string]> = [
  ["totalPoints", "Pisteet", "Points"], ["form", "Vire", "Form"], ["pointsPerGame", "Pisteet / ottelu", "Points / game"],
  ["goals", "Maalit", "Goals"], ["assists", "Syötöt", "Assists"], ["cleanSheets", "Nollapelit", "Clean sheets"],
  ["minutes", "Minuutit", "Minutes"], ["expectedGoals", "xG", "xG"], ["expectedAssists", "xA", "xA"],
];

export default function StatsView({ data, language, onPlayer }: {
  data: DashboardData; language: Language; onPlayer: (id: number) => void;
}) {
  const t = translations(language);
  const fi = language === "fi";
  const [metric, setMetric] = useState<keyof PlayerStat>("totalPoints");
  const players = data.players ?? [];
  const info = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const rows = useMemo(() => {
    const stats = (data.playerStats ?? []).filter((stat) => stat[metric] !== undefined && stat[metric] !== null);
    return [...stats].sort((a, b) => Number(b[metric]) - Number(a[metric])).slice(0, 60);
  }, [data.playerStats, metric]);
  const max = rows.length ? Number(rows[0][metric]) || 1 : 1;

  return (
    <div>
      <div className="fw-tools">
        {METRICS.map(([key, fin, en]) => (
          <button key={key} type="button" className={`fw-chipbtn ${metric === key ? "active" : ""}`} onClick={() => setMetric(key)}>{fi ? fin : en}</button>
        ))}
      </div>
      <div className="fw-list">
        {rows.map((stat) => {
          const player = info.get(stat.id);
          return (
            <button key={stat.id} type="button" className="fw-item" onClick={() => onPlayer(stat.id)}>
              <span className="fw-item-main">
                <b>{player?.name ?? `#${stat.id}`}</b>
                <em>{player ? `${player.club} · ${player.position} · £${player.cost.toFixed(1)}m` : ""}</em>
              </span>
              <span className="fw-item-side">
                <b>{Number(stat[metric]).toFixed(Number.isInteger(Number(stat[metric])) ? 0 : 1)}</b>
                <span className="fw-meter"><i className="up" style={{ width: `${Math.max(2, (Number(stat[metric]) / max) * 100)}%` }} /></span>
              </span>
            </button>
          );
        })}
        {!rows.length && <p className="fw-empty">{t.noPlayersMatch}</p>}
      </div>
    </div>
  );
}