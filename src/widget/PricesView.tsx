import { useMemo, useState } from "react";
import { Lock, Search } from "lucide-react";
import { daysUntilChangeDay, outlookFor, outlookRank } from "../services/priceChanges";
import { translations } from "../i18n";
import type { DashboardData, Language } from "../types";

/**
 * The price predictions in the widget's own compact form: one line per player with the
 * progress meter, the night the rate lands on and the ownership beside it. Same official
 * numbers and same arithmetic as the full table, none of its columns.
 */

type Sort = "outlook" | "progress" | "ownership" | "cost";

export default function PricesView({ data, language, now, onPlayer }: {
  data: DashboardData; language: Language; now: number; onPlayer: (id: number) => void;
}) {
  const t = translations(language);
  const market = data.prices;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "risers" | "fallers" | "locked">("all");
  const [sort, setSort] = useState<Sort>("outlook");

  const dayLabel = (deadline: string) => {
    const days = daysUntilChangeDay(deadline, now, market?.deadlines ?? []);
    if (days <= 0) return t.outlookToday;
    if (days === 1) return t.outlookTomorrow;
    if (days === 2) return t.outlookTwoDays;
    return t.outlookInDays.replace("{n}", String(days));
  };

  const outlookText = (row: NonNullable<DashboardData["prices"]>["players"][number]) => {
    if (!market) return "";
    if (row.lockedUntil) return `${t.priceLocked} ${new Intl.DateTimeFormat(language === "fi" ? "fi-FI" : "en-GB", { day: "numeric", month: "numeric" }).format(new Date(row.lockedUntil))}`;
    const outlook = outlookFor(row, market.deadlines, now);
    if (!outlook) return t.unlikelyThisWeek;
    const base = `${outlook.direction === "rise" ? t.willRise : t.willFall} ${dayLabel(outlook.deadline)}`;
    if (!outlook.couldBe) return base;
    const hedge = outlook.couldBe.sooner ? t.couldBeSooner.replace("{day}", dayLabel(outlook.couldBe.deadline)) : t.couldBeLater.replace("{day}", dayLabel(outlook.couldBe.deadline));
    return `${base} · ${hedge}`;
  };

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = (market?.players ?? []).filter((row) => {
      if (term && !row.name.toLowerCase().includes(term)) return false;
      if (filter === "risers" && row.progress <= 0) return false;
      if (filter === "fallers" && row.progress >= 0) return false;
      if (filter === "locked" && !row.lockedUntil) return false;
      return true;
    });
    const value = (row: (typeof filtered)[number]) =>
      sort === "progress" ? row.progress : sort === "ownership" ? row.ownership : sort === "cost" ? row.cost : market ? outlookRank(row, market, now) : 0;
    return [...filtered].sort((a, b) => value(b) - value(a));
  }, [market, search, filter, sort, now]);

  if (!market) return <p className="fw-empty">{t.widget.loading}</p>;

  return (
    <div>
      <div className="fw-tools">
        <label className="fw-search"><Search aria-hidden="true" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.searchPlayer} aria-label={t.searchPlayer} /></label>
        {([["all", t.allPlayersFilter], ["risers", t.risers], ["fallers", t.fallers], ["locked", t.priceLocked]] as const).map(([key, label]) => (
          <button key={key} type="button" className={`fw-chipbtn ${filter === key ? "active" : ""}`} onClick={() => setFilter(key)}>{label}</button>
        ))}
        <select className="fw-select" value={sort} onChange={(event) => setSort(event.target.value as Sort)} aria-label={t.priceOutlook}>
          <option value="outlook">{t.priceOutlook}</option>
          <option value="progress">{t.priceProgress}</option>
          <option value="ownership">{t.ownership}</option>
          <option value="cost">{t.price}</option>
        </select>
      </div>
      <div className="fw-list">
        {rows.map((row) => (
          <button key={row.id} type="button" className="fw-item" onClick={() => onPlayer(row.id)}>
            <span className="fw-item-main">
              <b>{row.name}</b>
              <em>{row.club} · {row.position} · £{row.cost.toFixed(1)}m</em>
              <span className="fw-note">{outlookText(row)}</span>
            </span>
            <span className="fw-item-side">
              <b className={row.progress >= 0 ? "up" : "down"}>{row.progress > 0 ? "+" : ""}{row.progress.toFixed(1)}%</b>
              <span className="fw-meter"><i className={row.progress >= 0 ? "up" : "down"} style={{ width: `${Math.min(100, Math.abs(row.progress))}%` }} /></span>
              <em>{row.ownership.toFixed(1)}%</em>
            </span>
          </button>
        ))}
        {!rows.length && <p className="fw-empty">{t.noPlayersMatch}</p>}
      </div>
    </div>
  );
}