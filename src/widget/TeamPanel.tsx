import { useLayoutEffect, useRef } from "react";
import { LiveNumber } from "../LiveMotion";
import { benchPoints, captainInfo } from "../services/liveScoring";
import { translations } from "../i18n";
import Pitch from "./Pitch";
import type { Language, ManagerRow } from "../types";

/**
 * One unfolded team: the figures the table only hints at, the autosubs switch the main
 * table has, and the pitch. Toggling autosubs does not teleport shirts: every player card
 * keeps its identity and is animated from its old position to its new one (FLIP), so the
 * bench-to-pitch movement reads as movement.
 */

const compactValue = (value: number) => `£${value.toFixed(1)}m`;

export default function TeamPanel({ manager, language, autosubs, onAutosubs, onPlayer }: {
  manager: ManagerRow;
  language: Language;
  autosubs: boolean;
  onAutosubs: (value: boolean) => void;
  onPlayer: (id: number, managerId?: number) => void;
}) {
  const t = translations(language);
  const captain = captainInfo(manager, autosubs);
  const valueDelta = manager.teamValue - manager.previousTeamValue;
  const formAverage = manager.form.length ? manager.form.reduce((sum, points) => sum + points, 0) / manager.form.length : null;
  const chips = manager.availableChips ?? [];
  const used = new Set(manager.usedChips ?? []);

  // FLIP: remember where every player card was, and when the autosubs setting moves them,
  // play the difference back as a transform so the swap reads as a journey.
  const fieldRef = useRef<HTMLDivElement>(null);
  const rects = useRef<Map<number, DOMRect>>(new Map());
  const previousAutosubs = useRef(autosubs);
  useLayoutEffect(() => {
    const moved = previousAutosubs.current !== autosubs;
    previousAutosubs.current = autosubs;
    const root = fieldRef.current;
    const nodes = root ? Array.from(root.querySelectorAll<HTMLElement>("[data-player-id]")) : [];
    const next = new Map<number, DOMRect>();
    nodes.forEach((node) => next.set(Number(node.dataset.playerId), node.getBoundingClientRect()));
    const before = rects.current;
    rects.current = next;
    if (!moved || before.size === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    nodes.forEach((node) => {
      const from = before.get(Number(node.dataset.playerId));
      const to = next.get(Number(node.dataset.playerId));
      if (!from || !to) return;
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      node.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0px, 0px)" }],
        { duration: 800, easing: "cubic-bezier(.3,.7,.2,1)" },
      );
    });
  });

  return (
    <div className="fw-panel">
      <div className="fw-stats">
        <div className="fw-stat"><i>{t.gwPoints}</i><strong><LiveNumber value={manager.gameweekPoints} /></strong></div>
        <div className="fw-stat"><i>{t.total}</i><strong><LiveNumber value={manager.totalPoints + manager.provisionalBonus - manager.hit} /></strong></div>
        <div className="fw-stat"><i>{t.captain}</i><strong title={captain.name}>{captain.name}<em>{captain.points}</em></strong></div>
        <div className="fw-stat"><i>{t.benchPoints}</i><strong>{benchPoints(manager, autosubs)}</strong></div>
        <div className="fw-stat"><i>{t.teamValue}</i><strong>{compactValue(manager.teamValue)}<em className={valueDelta >= 0 ? "up" : "down"}>{valueDelta >= 0 ? "+" : "−"}{Math.abs(valueDelta).toFixed(1)}</em></strong></div>
        <div className="fw-stat"><i>{t.form}</i><strong>{formAverage === null ? "—" : Math.round(formAverage)}<em className="fw-form-dots">{manager.form.slice(-5).map((points, i) => <b key={i} className={points >= 60 ? "hot" : points >= 40 ? "warm" : ""} />)}</em></strong></div>
      </div>

      <div className="fw-panel-bar">
        <div className="fw-panel-meta">
          {manager.transfers.map((transfer, index) => (
            <span key={index}><b className="out">{transfer.out}</b>→<b className="in">{transfer.in}</b></span>
          ))}
          {manager.hit > 0 && <em className="hit">−{manager.hit}</em>}
          {chips.map((chip) => <span key={chip} className={`fw-chip ${used.has(chip) ? "used" : ""}`}>{chip}</span>)}
        </div>
        <label className="fw-autosub">
          <span>{t.autosubs}</span>
          <button type="button" role="switch" aria-checked={autosubs} className={`fw-switch ${autosubs ? "on" : ""}`} onClick={() => onAutosubs(!autosubs)}><i /></button>
        </label>
      </div>

      <div ref={fieldRef}>
        <Pitch manager={manager} autosubs={autosubs} language={language} onPlayer={onPlayer} />
      </div>
    </div>
  );
}