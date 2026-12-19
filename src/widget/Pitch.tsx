import type { CSSProperties } from "react";
import { provisionalAutosubSquad } from "../services/fplRules";
import { translations } from "../i18n";
import type { Language, ManagerRow, SquadPlayer } from "../types";

/**
 * The formation pitch: eleven starters in their shape on a marked green, four substitutes
 * on the bench in FPL order. Projected substitutions move shirts and raise a small arrow;
 * the cards carry their identity so the panel can animate them between the two areas.
 */

const ROW_ORDER: SquadPlayer["position"][] = ["GK", "DEF", "MID", "FWD"];

function Shirt({ player }: { player: SquadPlayer }) {
  const kitSet = player.position === "GK" ? "optimized-gk" : "optimized";
  return <img className="fw-shirt" src={`${import.meta.env.BASE_URL}kits/${kitSet}/${player.club.toLowerCase()}.webp?v=20260823-gk3`} alt="" />;
}

export default function Pitch({ manager, autosubs, language, onPlayer }: {
  manager: ManagerRow;
  autosubs: boolean;
  language: Language;
  onPlayer: (id: number, managerId?: number) => void;
}) {
  const t = translations(language);
  const effective = provisionalAutosubSquad(manager.squad, autosubs);
  const starters = effective.filter((player) => player.starter);
  const bench = effective.filter((player) => !player.starter);
  const originalStarters = new Set(manager.squad.filter((player) => player.starter).map((player) => player.id));

  const cell = (player: SquadPlayer, index: number) => {
    // Arrows only where the projection actually moved a shirt: in for a promoted bench
    // player, out for a starter the projection removed.
    const promoted = autosubs && player.starter && !originalStarters.has(player.id);
    const demoted = autosubs && originalStarters.has(player.id) && !player.starter;
    return (
      <button key={player.id} type="button" data-player-id={player.id} className="fw-player"
        style={{ "--fw-index": index } as CSSProperties}
        onClick={() => onPlayer(player.id, manager.id)}
        title={`${player.name} · ${player.club} · ${player.points}${player.bonus ? ` +${player.bonus}` : ""} · ${player.ownership}%`}>
        <span className="fw-player-visual">
          <Shirt player={player} />
          <i className={`fw-state ${player.state}`} aria-hidden="true" />
          {player.captain && <em className="fw-band captain">C</em>}
          {player.viceCaptain && <em className="fw-band vice">V</em>}
          {promoted && <em className="fw-swap in">▲</em>}
          {demoted && <em className="fw-swap out">▼</em>}
        </span>
        <span className="fw-player-name">{player.name}</span>
        <span className={`fw-player-points ${player.state}`}>{player.points}</span>
        <span className="fw-player-own">{player.ownership}%</span>
      </button>
    );
  };

  let index = 0;
  return (
    <div className="fw-pitch" aria-label={t.squad}>
      <div className="fw-pitch-markings" aria-hidden="true">
        <span className="fw-mark-half" />
        <span className="fw-mark-circle" />
        <span className="fw-mark-spot fw-spot-top" />
        <span className="fw-mark-spot fw-spot-bottom" />
        <span className="fw-mark-box fw-box-top" />
        <span className="fw-mark-box fw-box-bottom" />
        <span className="fw-mark-goal fw-goal-top" />
        <span className="fw-mark-goal fw-goal-bottom" />
      </div>
      <div className="fw-pitch-rows">
        {ROW_ORDER.map((position) => {
          const row = starters.filter((player) => player.position === position);
          if (!row.length) return null;
          return <div key={position} className="fw-pitch-row">{row.map((player) => cell(player, index++))}</div>;
        })}
      </div>
      <div className="fw-bench">
        <span className="fw-bench-label">{t.bench}</span>
        <div className="fw-bench-cards">{bench.map((player) => cell(player, index++))}</div>
      </div>
    </div>
  );
}