import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Clock3, Globe, ListOrdered, Newspaper, TriangleAlert, TrendingUp } from "lucide-react";
import { demoData } from "../demoData";
import { translations } from "../i18n";
import { LiveMotionContext, usePageVisible } from "../LiveMotion";
import { loadLiveDashboard } from "../services/liveDashboard";
import { gameweekHandsOverAt } from "../services/fplRules";
import { scoredManagers } from "../services/liveScoring";
import PlayerModal from "../PlayerModal";
import PlayerComparison from "../PlayerComparison";
import Ticker from "../Ticker";
import PricesView from "./PricesView";
import NewsView from "./NewsView";
import StatsView from "./StatsView";
import Standings from "./Standings";
import type { DashboardData, Language } from "../types";
import "./widget.css";

/**
 * The desktop widget shell: data, navigation, language and the shared live-projection
 * settings. Views live in their own files; the shell only owns state that must survive
 * a data refresh, so a live update never closes a team or a player detail.
 */

type Screen = "table" | "prices" | "news" | "stats";

export default function WidgetApp() {
  const params = new URLSearchParams(window.location.search);
  const demoMode = params.has("demo");
  const frameless = params.get("frameless") === "1";
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem("farmisarja-language") === "en" ? "en" : "fi");
  // The same default as the main table: projected substitutions on.
  const [autosubs, setAutosubs] = useState(true);
  const [screen, setScreen] = useState<Screen>("table");
  const [openId, setOpenId] = useState<number | null>(null);
  const [player, setPlayer] = useState<{ id: number; managerId?: number } | null>(null);
  const [compareIds, setCompareIds] = useState<number[] | null>(null);
  const [data, setData] = useState<DashboardData>(() => demoData);
  const [ready, setReady] = useState(demoMode);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [deltas, setDeltas] = useState<Record<number, number>>({});
  const failureCount = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const previousRanks = useRef<Map<number, number> | null>(null);
  const pageVisible = usePageVisible();
  const t = translations(language);

  useEffect(() => localStorage.setItem("farmisarja-language", language), [language]);
  // Escape closes the inner sheet first, then the player behind it.
  useEffect(() => {
    if (!player && !compareIds) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (compareIds) setCompareIds(null); else setPlayer(null);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [player, compareIds]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // The same polling rules as the main table: quick retries while the round is pending,
  // a calm minute once it settles, and an error only after roughly two minutes of failure.
  useEffect(() => {
    if (demoMode) return;
    let active = true;
    let timer: number | undefined;
    const fail = () => {
      failureCount.current += 1;
      if (failureCount.current >= 8) setFailed(true);
      timer = window.setTimeout(refresh, 15_000);
    };
    const refresh = async () => {
      try {
        const snapshot = await loadLiveDashboard();
        if (!active) return;
        if (snapshot) {
          failureCount.current = 0;
          setData(snapshot); setReady(true); setFailed(false);
          timer = window.setTimeout(refresh, snapshot.dataPending ? 15_000 : 60_000);
        } else {
          fail();
        }
      } catch (error) {
        if (active) fail();
      }
    };
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, [demoMode]);

  // One source of scoring for every surface: the widget shows the same projected totals,
  // ordering and armbands as the main table under the same autosubs setting.
  const managers = useMemo(
    () => scoredManagers(data.managers, autosubs, !data.rosterOnly && !data.dataPending),
    [data.managers, data.rosterOnly, data.dataPending, autosubs]);

  // Rank movement between live snapshots only: the first snapshot records the baseline and
  // a manual setting change is not a movement, so the scope key includes the settings.
  useEffect(() => {
    const ranks = new Map(managers.map((manager, index) => [manager.id, index + 1]));
    const previous = previousRanks.current;
    previousRanks.current = ranks;
    if (!previous || demoMode || failed || !ready) return;
    const next: Record<number, number> = {};
    ranks.forEach((rank, id) => {
      const before = previous.get(id);
      if (before && before !== rank) next[id] = before - rank;
    });
    if (Object.keys(next).length) {
      setDeltas(next);
      window.setTimeout(() => setDeltas({}), 6000);
    }
  }, [data.updatedAt, autosubs, demoMode, failed, ready, managers]);

  const fixtures = data.fixtures ?? [];
  const liveFixtures = fixtures.filter((fixture) => fixture.status === "live");
  const playedFixtures = fixtures.filter((fixture) => fixture.status === "provisional" || fixture.status === "final");
  const nextFixture = fixtures.find((fixture) => fixture.status === "upcoming");
  const lastKickoff = fixtures.reduce((latest, fixture) => fixture.kickoff > latest ? fixture.kickoff : latest, "");
  const handedOver = Boolean(data.pointsFinalized && data.nextEvent && lastKickoff && now >= gameweekHandsOverAt(lastKickoff));
  const shown = handedOver && data.nextEvent ? data.nextEvent : { gameweek: data.gameweek, deadline: data.deadline };
  const deadlineMs = Math.max(0, new Date(shown.deadline).getTime() - now);
  const gameweekLive = fixtures.length ? liveFixtures.length > 0 : data.managers.some((manager) => manager.live > 0);

  const motionFrame = {
    revision: data.updatedAt,
    scope: `widget:${shown.gameweek}:${language}:${autosubs}`,
    enabled: ready && !demoMode && !failed,
    visible: pageVisible,
    live: gameweekLive,
  };

  const toggleTeam = (id: number | null) => setOpenId(id);
  const openPlayer = (id: number, managerId?: number) => setPlayer({ id, managerId });

  const navItems: Array<{ screen: Screen; icon: typeof ListOrdered; label: string }> = [
    { screen: "table", icon: ListOrdered, label: t.navTable },
    { screen: "prices", icon: TrendingUp, label: t.navPrices },
    { screen: "news", icon: Newspaper, label: t.navNews },
    { screen: "stats", icon: BarChart3, label: t.navStats },
  ];

  if (!ready) {
    return <div ref={rootRef} className={`fw-root ${frameless ? "fw-frameless" : ""}`} aria-busy="true">
      <div className="fw-skeleton"><span /><span /><span /></div>
    </div>;
  }
  if (failed) {
    return <div ref={rootRef} className={`fw-root ${frameless ? "fw-frameless" : ""}`} role="alert">
      <TriangleAlert className="fw-error-icon" /><p>{t.widget.error}</p>
    </div>;
  }

  return (
    <LiveMotionContext.Provider value={motionFrame}>
      <div ref={rootRef} className={`fw-root ${frameless ? "fw-frameless" : ""}`} data-screen={screen} data-gameweek={shown.gameweek}>
        <header className="fw-head">
          <div className="fw-title">
            <img className="fw-logo" src={`${import.meta.env.BASE_URL}branding/fs-logo-v11.svg`} alt="" />
            <span className="fw-wordmark">Farmisarja</span>
            <span className="fw-gw">GW {shown.gameweek}</span>
          </div>
          <div className="fw-head-actions">
            <button type="button" className="fw-lang" onClick={() => setLanguage((value) => (value === "fi" ? "en" : "fi"))}
              aria-label={language === "fi" ? "Switch to English" : "Vaihda suomeksi"}>
              <Globe aria-hidden="true" />{language.toUpperCase()}
            </button>
          </div>
        </header>

        <div className="fw-status">
          {deadlineMs > 0
            ? <span className="fw-deadline"><Clock3 aria-hidden="true" /><i>{t.widget.deadline}</i><b>{countdownLabel(deadlineMs, language)}</b></span>
            : gameweekLive
              ? <span className="fw-live"><i className="fw-dot live" aria-hidden="true" />{liveFixtures.length ? fill(t.widget.liveMatches, { n: liveFixtures.length }) : t.live}</span>
              : nextFixture
                ? <span className="fw-deadline"><Clock3 aria-hidden="true" /><i>{t.widget.nextKickoff}</i><b>{countdownLabel(Math.max(0, new Date(nextFixture.kickoff).getTime() - now), language)}</b></span>
                : <span className={`fw-final ${data.pointsFinalized ? "is-final" : ""}`}>{data.pointsFinalized ? t.fixtureFinal : t.fixtureProvisional}</span>}
          {playedFixtures.length > 0 && <span className="fw-progress">{fill(t.widget.playedMatches, { n: playedFixtures.length, total: fixtures.length })}</span>}
        </div>

        <div className="fw-ticker">
          <Ticker data={data} language={language} autosubs={autosubs} demo={demoMode} onPlayer={(id) => openPlayer(id)} />
        </div>

        <div className="fw-view" key={screen}>
          {screen === "table" && (
            <Standings managers={managers} language={language} deltas={deltas} autosubs={autosubs} onAutosubs={setAutosubs}
              openId={openId} onToggle={toggleTeam} onPlayer={openPlayer} />
          )}
          {screen === "prices" && <PricesView data={data} language={language} now={now} onPlayer={(id) => openPlayer(id)} />}
          {screen === "news" && <NewsView data={data} language={language} onPlayer={(id) => openPlayer(id)} />}
          {screen === "stats" && <StatsView data={data} language={language} onPlayer={(id) => openPlayer(id)} />}
        </div>

        <nav className="fw-nav" aria-label={t.navTable}>
          {navItems.map((item) => (
            <button key={item.screen} type="button" className={`fw-nav-item ${screen === item.screen ? "active" : ""}`}
              onClick={() => setScreen(item.screen)}>
              <item.icon aria-hidden="true" /><span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="fw-foot">
          <a href={(() => { const query = new URLSearchParams(window.location.search); query.delete("widget"); const rest = query.toString(); return window.location.pathname + (rest ? `?${rest}` : ""); })()} target="_blank" rel="noreferrer">{t.widget.openApp}</a>
        </div>

        {(player || compareIds) && (
          <div className="fw-sheet">
            {compareIds
              ? <PlayerComparison embedded data={data} language={language} ids={compareIds} onIds={setCompareIds} onClose={() => setCompareIds(null)} />
              : player && <PlayerModal embedded selection={player} data={data} language={language} autosubs={autosubs}
                  onCompare={(id) => { setPlayer(null); setCompareIds([id]); }} onClose={() => setPlayer(null)} />}
          </div>
        )}
      </div>
    </LiveMotionContext.Provider>
  );
}

function countdownLabel(ms: number, language: Language) {
  if (ms >= 86_400_000) {
    const days = Math.floor(ms / 86_400_000);
    const hours = Math.floor((ms % 86_400_000) / 3_600_000);
    return language === "fi" ? `${days} pv ${hours} h` : `${days}d ${hours}h`;
  }
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor((ms % 3_600_000) / 60_000))}:${pad(Math.floor((ms % 60_000) / 1000))}`;
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}