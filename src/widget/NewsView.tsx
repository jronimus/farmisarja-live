import { useState } from "react";
import { translations } from "../i18n";
import type { DashboardData, Language } from "../types";

/**
 * Availability notes as cards: the player and the club's position on him first, the news in
 * its own wrapping line, and the league's exposure to him as small chips. Nothing is
 * truncated into unreadability; the card grows with its content.
 */
export default function NewsView({ data, language, onPlayer }: {
  data: DashboardData; language: Language; onPlayer: (id: number) => void;
}) {
  const t = translations(language);
  const [scope, setScope] = useState<"all" | "ours">("all");
  const news = (data.playerNews ?? []).filter((entry) => scope === "all" || entry.owners.length > 0);

  return (
    <div>
      <div className="fw-tools">
        <button type="button" className={`fw-chipbtn ${scope === "all" ? "active" : ""}`} onClick={() => setScope("all")}>{t.newsAll}</button>
        <button type="button" className={`fw-chipbtn ${scope === "ours" ? "active" : ""}`} onClick={() => setScope("ours")}>{t.newsOurs}</button>
      </div>
      <div className="fw-list">
        {news.map((entry) => (
          <article key={entry.id} className="fw-item" style={{ flexDirection: "column", alignItems: "stretch" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button type="button" className="fw-item-main" style={{ background: "none", border: 0, padding: 0, color: "inherit", font: "inherit", cursor: "pointer", textAlign: "left" }} onClick={() => onPlayer(entry.id)}>
                <b>{entry.name}</b>
                <em>{entry.club} · {entry.position} · £{entry.cost.toFixed(1)}m</em>
              </button>
              {entry.chance !== null && <span className={`fw-badge ${entry.chance <= 50 ? "major" : "doubt"}`}>{entry.chance}%</span>}
              {entry.newsAt && <em className="fw-note">{new Intl.DateTimeFormat(language === "fi" ? "fi-FI" : "en-GB", { day: "numeric", month: "numeric" }).format(new Date(entry.newsAt))}</em>}
            </div>
            <p className="fw-note" style={{ margin: "6px 0 0" }}>{entry.news}</p>
            {entry.owners.length > 0 && (
              <div className="fw-meta" style={{ marginTop: 6 }}>
                {entry.owners.slice(0, 6).map((owner) => (
                  <span key={owner.managerId} className={`fw-chip ${owner.starter ? "" : "used"}`}>{owner.teamName}</span>
                ))}
                {entry.owners.length > 6 && <span className="fw-note">+{entry.owners.length - 6}</span>}
              </div>
            )}
          </article>
        ))}
        {!news.length && <p className="fw-empty">{t.noPlayersMatch}</p>}
      </div>
    </div>
  );
}