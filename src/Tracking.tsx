import { useEffect, useState } from "react";
import { articlesEndpoint } from "./services/articles";
import { Share } from "./Share";
type Round = {
  gw: number;
  deadline: string;
  generatedAt: string;
  savedAt: string;
  settledAt?: string;
  count: number;
  compared: number;
  mae: number | null;
  unmatched: number;
  rows: {
    id: number;
    name: string;
    club: string;
    position: string;
    xp: number;
    actual?: number;
    captain: boolean;
  }[];
};
export default function Tracking({
  fi,
  onPlayer,
}: {
  fi: boolean;
  onPlayer: (id: number) => void;
}) {
  const [rounds, set] = useState<Round[] | null>(null);
  const query = new URLSearchParams(globalThis.location?.search);
  const shared = query.get("section") === "tracking";
  const [selected, select] = useState<number | undefined>(
    shared ? Number(query.get("round")) : undefined,
  );
  const [filter, position] = useState("ALL");
  useEffect(() => {
    if (!articlesEndpoint) return;
    const endpoint = articlesEndpoint.replace(/articles$/, "solio/history");
    let active = true;
    const refresh = async () => {
      try {
        const r = await fetch(endpoint);
        if (r.ok) {
          const data = await r.json();
          if (active && Array.isArray(data)) set(data);
        }
      } catch {
        /* keep last known history */
      }
    };
    void refresh();
    const timer = setInterval(refresh, 300000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  const current =
    rounds?.find((r) => r.gw === selected) ??
    rounds?.find((r) => r.settledAt) ??
    rounds?.[0];
  if (!current || !rounds) return null;
  const rows = current.rows
    .filter(
      (r) =>
        filter === "ALL" ||
        (filter === "C" ? r.captain : r.position === filter),
    )
    .sort((a, b) => b.xp - a.xp);
  const scored = rows.filter((r) => r.actual != null);
  const avg = scored.length
    ? (
        scored.reduce((n, r) => n + Math.abs(r.xp - r.actual!), 0) /
        scored.length
      ).toFixed(2)
    : "—";
  const stamp = (s: string) =>
    new Date(s).toLocaleString(fi ? "fi-FI" : "en-GB", {
      dateStyle: "short",
      timeStyle: "short",
    });
  const title = fi
    ? "Solion ennusteiden seuranta"
    : "Solio projection tracking";
  return (
    <details
      className="fs-track"
      open={shared}
      ref={(el) => {
        if (shared && el && !el.dataset.visited) {
          el.dataset.visited = "1";
          el.scrollIntoView({ block: "start" });
        }
      }}
    >
      <summary>
        {title} · GW {current.gw} ·{" "}
        {current.settledAt
          ? (fi
              ? "Keskimääräinen absoluuttinen virhe "
              : "Mean absolute error ") + current.mae?.toFixed(2)
          : Date.now() < Date.parse(current.deadline)
            ? fi
              ? "Tallennettu ennen deadlinea"
              : "Saved before deadline"
            : fi
              ? "Odottaa vahvistusta"
              : "Awaiting confirmation"}
      </summary>
      <div className="fs-track-tools">
        <select
          value={current.gw}
          aria-label="GW"
          onChange={(e) => {
            select(Number(e.target.value));
            position("ALL");
          }}
        >
          {rounds.map((r) => (
            <option key={r.gw} value={r.gw}>
              GW {r.gw}
            </option>
          ))}
        </select>
        <select
          aria-label={fi ? "Rajaus" : "Filter"}
          value={filter}
          onChange={(e) => position(e.target.value)}
        >
          {["ALL", "C", ...new Set(current.rows.map((r) => r.position))].map(
            (k) => (
              <option key={k} value={k}>
                {k === "ALL"
                  ? fi
                    ? "Kaikki"
                    : "All"
                  : k === "C"
                    ? fi
                      ? "Kapteeniehdokkaat"
                      : "Captain picks"
                    : k}
              </option>
            ),
          )}
        </select>
        <Share
          capture=".fs-track"
          fi={fi}
          title={title + " · GW " + current.gw}
          path={"?section=tracking&round=" + current.gw + "#/ennakko"}
        />
      </div>
      <p>
        {fi ? "Ennuste" : "Projection"} {stamp(current.generatedAt)} ·{" "}
        {fi ? "Tallennettu" : "Saved"} {stamp(current.savedAt)} · {rows.length}{" "}
        {fi ? "pelaajaa" : "players"}
      </p>
      <p>
        {fi
          ? "Mukana vain Solion kärkilistoilta tunnistetut pelaajat. Toteuma on FPL:n vahvistama pistemäärä ilman kapteenikerrointa."
          : "Only matched Solio leaderboard players. Actual scores use confirmed FPL points without captain multipliers."}
      </p>
      {scored.length > 0 && (
        <b>
          {fi ? "Keskimääräinen absoluuttinen virhe" : "Mean absolute error"}{" "}
          {avg} pts · {scored.length}/{rows.length}
        </b>
      )}
      <div className="fs-track-list">
        <div>
          <b>{fi ? "Pelaaja" : "Player"}</b>
          <b>xP</b>
          <b>{fi ? "Toteuma" : "Actual"}</b>
          <b>±</b>
        </div>
        {rows.map((r) => (
          <button key={r.id} onClick={() => onPlayer(r.id)}>
            <b>
              {r.name} · {r.club}
            </b>
            <span>{r.xp.toFixed(2)}</span>
            <span>{r.actual ?? "—"}</span>
            <span>{r.actual != null ? (r.actual - r.xp).toFixed(2) : "—"}</span>
          </button>
        ))}
      </div>
    </details>
  );
}
