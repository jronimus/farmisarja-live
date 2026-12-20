import {Share} from "./Share";
import {PlayerFace} from "./MatchCentre";
import { useEffect, useState } from "react";
import { articlesEndpoint } from "./services/articles";
import { valid, lists, ranked, type Solio, type Forecast } from "./solio";
import type { DashboardData } from "./types";
import "./solio.css";

let expires = 0,
  pending: Promise<Solio | null> | undefined;
export function useSolio(next?: DashboardData["nextEvent"]) {
  const [s, set] = useState<Solio | null>(null);
  useEffect(() => {
    if (!next || !articlesEndpoint) return;
    const url = articlesEndpoint.replace(/articles$/, "solio");
    let active = true;
    function refresh() {
      if (!pending || Date.now() > expires) {
        expires = Date.now() + 600000;
        pending = fetch(url)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
      }
      pending.then((v) => {
        if (active) set(v);
      });
    }
    refresh();
    const timer = setInterval(refresh, 600000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [next]);
  return next && s && valid(s, next.gameweek, next.deadline) ? s : null;
}
export function prediction(s: Solio | null, id?: number) {
  return s && id
    ? lists.flatMap((k) => s[k]).find((p) => p.id === id)?.prPoints
    : undefined;
}
const fmt = (x: number) => x.toFixed(2);
export function PlayerForecast({
  next,
  id,
  fi,
}: {
  next: DashboardData["nextEvent"];
  id: number;
  fi: boolean;
}) {
  const s = useSolio(next);
  if (!s || prediction(s, id) == null) return null;
  const p: Forecast = Object.assign(
    {},
    ...lists.flatMap((k) => s[k].filter((p) => p.id === id)),
  );
  return (
    <div className="solio">
      <b>
        Solio Analytics · GW{s.gameweek} · {fmt(p.prPoints)} xP
      </b>
      <div>
        {[
          p.prGoals != null && (fi ? "Maalit " : "Goals ") + fmt(p.prGoals),
          p.prAssists != null &&
            (fi ? "Syötöt " : "Assists ") + fmt(p.prAssists),
          p.prBonusPoints != null && "Bonus " + fmt(p.prBonusPoints),
          p.prDefConProb != null &&
            "DefCon " + Math.round(100 * p.prDefConProb) + "%",
        ]
          .filter(Boolean)
          .join(" · ")}
      </div>
    </div>
  );
}
export function Outlook({
  s,
  data,
  fi,
  onPlayer,
}: {
  s: Solio;
  data: DashboardData;
  fi: boolean;
  onPlayer: (id: number) => void;
}) {
  const [tab, select] = useState(()=>{
    const q=new URLSearchParams(globalThis.location?.search), n=Number(q.get("tab"));
    return !q.has("spot")&&Number.isInteger(n)&&n>=0&&n<=10?n:0;
  });
  const [more, expand] = useState(() => new URLSearchParams(globalThis.location?.search).get("more") === "1");
  const labels = fi
    ? [
        "Kapteenit",
        "Erottujat",
        "Nollapelit",
        "Hyökkäys",
        "Pisteet",
        "Maalit",
        "Syötöt",
        "Bonus",
        "DefCon",
        "Ostot",
        "Myynnit",
      ]
    : [
        "Captains",
        "Differentials",
        "Clean sheets",
        "Attack",
        "Points",
        "Goals",
        "Assists",
        "Bonus",
        "DefCon",
        "Transfers in",
        "Transfers out",
      ];
  const managers = data.managers;
  const complete =
    managers.length > 0 && managers.every((m) => m.squad.length === 15);
  const owners = (id?: number) =>
    managers
      .filter((m) => m.squad.some((p) => p.id === id))
      .map((m) => m.teamName);
  const teamBadges = (teams: string[]) => (
    <span className="price-owners">{!teams.length && tab===2 && "—"}{teams.map((team,i)=><b key={i}>{team}</b>)}</span>
  );
  const local = (p: Forecast) => ({
    ...p,
    local:
      complete && p.id
        ? (100 * owners(p.id).length) / managers.length
        : undefined,
  });
  const diff = ranked({
    ...s,
    topProjected: s.topProjected.map(local),
    topDifferentials: s.topDifferentials.map(local),
  });
  const rows = [
    s.topCaptains,
    diff,
    [],
    [],
    s.topProjected,
    s.topGoals,
    s.topAssists,
    s.topBonus,
    s.topDefCon,
    s.topTransfersIn,
    s.topTransfersOut,
  ][tab];
  const clubs =
    tab === 2 ? s.bestCleanSheets : tab === 3 ? s.bestAttackingFixtures : [];
  const fixtures = (a: Forecast["opponents"]) =>
    a
      ?.map(
        (f) =>
          f.opponent +
          " (" +
          (f.isHome ? (fi ? "K" : "H") : fi ? "V" : "A") +
          ")",
      )
      .join(", ");
  const metric = (p: Forecast) =>
    tab === 5
        ? fmt(p.prGoals!)
        : tab === 6
          ? fmt(p.prAssists!)
          : tab === 7
            ? fmt(p.prBonusPoints!)
            : tab === 8
              ? Math.round(p.prDefConProb! * 100) + "%"
              : tab >= 9
                ? p.transfers?.toLocaleString()
                : fmt(p.prPoints) + " xP";
  const face=(p:Forecast)=>{
    const player=data.players?.find(x=>x.id===p.id);
    return player?<PlayerFace key={player.id} {...player}/>:null;
  };
  return <>
    <div className="forecast-heroes">
      {[s.topCaptains[0],diff[0],s.topDefCon[0]].map((p,i)=>p&&<button key={i} disabled={!p.id} onClick={()=>p.id&&onPlayer(p.id)}>
        <small>{[fi?"Kapteenisuosikki":"Captain pick",fi?"Farmisarjan erottuja":"League differential","DefCon"][i]}</small>
        <b>{p.name}</b><span>{p.team} · {fixtures(p.opponents)}</span>
        <strong>{i===2?Math.round(p.prDefConProb!*100)+" %":fmt(p.prPoints)+" xP"}</strong>
        <small>{i<2&&local(p).local!=null?"Farmisarja "+local(p).local?.toFixed(1)+" %":i===2?(fi?"Todennäköisyys":"Probability"):""}</small>
        {face(p)}
      </button>)}
    </div>
    <section className="solio outlook">
      <div className="solio-head">
        <strong>
          {fi ? "Kierrosennusteet" : "Projections"} · GW{s.gameweek}
        </strong>
        <small>
          Solio Analytics ·{" "}
          {new Date(s.generatedAt).toLocaleString(fi ? "fi-FI" : "en-GB", {
            dateStyle: "short",
            timeStyle: "short",
          })}
        </small>
      </div>
      <div className="solio-tabs">
        <Share capture=".outlook" fi={fi} title={"Solio · GW "+s.gameweek+" · "+labels[tab]} path={"?tab="+tab+(more?"&more=1":"")+"#/ennakko"} />
        {labels.map((l, i) => (
          <button
            key={l}
            aria-pressed={tab === i}
            onClick={() => {
              select(i);
              expand(false);
            }}
          >
            {l}
          </button>
        ))}
      </div>
      <small>
        {tab === 1
          ? fi
            ? "Järjestys perustuu piste-ennusteeseen × (1 − omistusosuus). "
            : "Sorted by xP × (1 − ownership share). "
          : null}
        {fi ? "Farmisarjan omistukset" : "Farmisarja ownership"} · GW
        {data.gameweek}
      </small>
      {tab === 1 && !diff.length && (
        <p>{fi ? "Omistustiedot puuttuvat" : "Ownership unavailable"}</p>
      )}
      {rows.slice(0, more ? 30 : 5).map((p) => (
        <div className="solio-row" key={p.team + p.name}>
          <button disabled={!p.id} onClick={() => p.id && onPlayer(p.id)}>
            {face(p)}<span><b>{p.name}</b><br/><small>{p.team} · {fixtures(p.opponents)}</small></span>
          </button>
          <span>
            {tab >= 5 && fmt(p.prPoints) + " xP"}
            {p.ownership != null && (tab >= 5 ? " · FPL " : "FPL ") + p.ownership + "%"}
          </span>
          {local(p).local != null ? (
            <div className="forecast-owners">
              <span>Farmisarja {local(p).local!.toFixed(1)}%</span>
              {teamBadges(owners(p.id))}
            </div>
          ) : (
            <span />
          )}
          <strong>{metric(p)}</strong>
        </div>
      ))}
      {clubs.slice(0, more ? 10 : 5).map((t) => (
        <details key={t.team}>
          <summary>
            {t.team} · {fixtures(t.fixtures)}{" "}
            {tab === 2 ? (
              <>
                <meter max={1} value={t.csProb} /> {(100 * t.csProb).toFixed(1)}
                %
              </>
            ) : (
              <>
                {" "}
                · {fi ? "Tehdyt / päästetyt" : "For / against"}{" "}
                <b>
                  {fmt(t.prGoalsFor)} / {fmt(t.prGoalsAgainst)}
                </b>
              </>
            )}
          </summary>
          {tab === 2
            ? teamBadges(managers
                .filter((m) =>
                  m.squad.some(
                    (p) =>
                      p.club === t.code && ["GK", "DEF"].includes(p.position),
                  ),
                )
                .map((m) => m.teamName))
            : !s.topProjected.some((p) => p.team === t.code)
              ? "—"
              : s.topProjected
                  .filter((p) => p.team === t.code)
                  .map((p) => (
                    <button
                      key={p.name}
                      disabled={!p.id}
                      onClick={() => p.id && onPlayer(p.id)}
                    >
                      {p.name} · {fmt(p.prPoints)} xP
                    </button>
                  ))}
        </details>
      ))}
      {rows.length + clubs.length > 5 && (
        <button data-share-hide onClick={() => expand(!more)}>
          {more ? (fi ? "Vähemmän" : "Less") : fi ? "Näytä kaikki" : "Show all"}
        </button>
      )}
    </section></>;
}
