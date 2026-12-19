import { ArrowDown, ArrowUp } from "lucide-react";
import { useContext, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { LiveMotionContext, LiveNumber, useLiveRowMotion } from "../LiveMotion";
import { captainInfo, rankedByProjectedTotals } from "../services/liveScoring";
import { translations } from "../i18n";
import TeamPanel from "./TeamPanel";
import type { Language, ManagerRow } from "../types";

/**
 * The league table: the widget's home view. Selecting a row unfolds that team's lineup
 * directly beneath it — the table stays put and the width never changes. Rows are ordered
 * by the league's own ranking of the projected totals, never by the order data arrived in.
 */

const compactRank = (value: number) => value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}m` : value >= 1_000 ? `${Math.round(value / 1_000)}k` : String(value);

export default function Standings({ managers, language, deltas, autosubs, onAutosubs, openId, onToggle, onPlayer }: {
  managers: ManagerRow[];
  language: Language;
  deltas: Record<number, number>;
  autosubs: boolean;
  onAutosubs: (value: boolean) => void;
  openId: number | null;
  onToggle: (id: number | null) => void;
  onPlayer: (id: number, managerId?: number) => void;
}) {
  const t = translations(language);
  const ranked = rankedByProjectedTotals(managers);
  // Rows travel to their new rank when a live update moves them, the same way the
  // lineup cards travel on a substitution: measure first, then animate the difference.
  const frame = useContext(LiveMotionContext);
  const rowsRef = useLiveRowMotion(frame, ranked.map((manager) => manager.id));
  const fi = language === "fi";
  const leader = ranked[0];
  const bestGw = ranked.reduce((best, manager) => (manager.gameweekPoints > best.gameweekPoints ? manager : best), ranked[0]);
  const topTransfers = ranked.reduce((best, manager) => (manager.seasonTransfers > best.seasonTransfers ? manager : best), ranked[0]);
  // The open panel keeps its content mounted while it collapses, so the closing
  // animation shows the lineup shrinking rather than an empty box.
  const [mountedId, setMountedId] = useState<number | null>(openId);
  useEffect(() => { if (openId !== null) setMountedId(openId); }, [openId]);
  return (
    <section className="fw-table" aria-label={t.navTable} ref={rowsRef}>
      {ranked.map((manager, index) => {
        const rank = index + 1;
        const delta = deltas[manager.id];
        const captain = captainInfo(manager, autosubs);
        const open = openId === manager.id;
        return (
          <div className="fw-row-wrap" key={manager.id}>
            <button type="button" data-manager-id={manager.id} className={`fw-row manager-block ${rank <= 3 ? "fw-podium" : ""} ${open ? "is-open" : ""}`}
              style={{ "--fw-index": index } as CSSProperties} aria-expanded={open} onClick={() => onToggle(open ? null : manager.id)}>
              <span className="fw-rank">
                {rank}
                {delta !== undefined && (
                  <em className={`fw-delta ${delta > 0 ? "up" : "down"}`}>
                    {delta > 0 ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}{Math.abs(delta)}
                  </em>
                )}
              </span>
              <span className="fw-name">
                <b>{manager.teamName}</b>
                <em>{manager.managerName}</em>
              </span>
              <span className="fw-form" aria-hidden="true">
                {manager.form.slice(-5).map((points, i) => <i key={i} className={points >= 60 ? "hot" : points >= 40 ? "warm" : ""} />)}
              </span>
              <span className="fw-captain" title={`${t.captain}: ${captain.name}`}>{captain.name}</span>
              <span className="fw-gw"><LiveNumber value={manager.gameweekPoints} /></span>
              <span className="fw-total"><LiveNumber value={manager.totalPoints + manager.provisionalBonus - manager.hit} /></span>
              <span className="fw-or">OR {compactRank(manager.overallRank)}</span>
            </button>
            <div className={`fw-acc ${open ? "open" : ""}`}>
              <div className="fw-acc-inner">
                {open || mountedId === manager.id ? (
                  <TeamPanel manager={manager} language={language} autosubs={autosubs} onAutosubs={onAutosubs} onPlayer={onPlayer} />
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
      {leader && (
        <div className="fw-insights">
          <div className="fw-insight"><i>{fi ? "Kärki" : "Leader"}</i><b>{leader.teamName}</b><strong>{leader.totalPoints + leader.provisionalBonus - leader.hit}</strong></div>
          <div className="fw-insight"><i>{fi ? "Paras kierros" : "Best gameweek"}</i><b>{bestGw.teamName}</b><strong>{bestGw.gameweekPoints}</strong></div>
          <div className="fw-insight"><i>{fi ? "Transfersit kaudelta" : "Season transfers"}</i><b>{topTransfers.teamName}</b><strong>{topTransfers.seasonTransfers}</strong></div>
        </div>
      )}
    </section>
  );
}