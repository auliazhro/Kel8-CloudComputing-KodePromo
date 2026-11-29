import { useEffect, useState } from "react";
import { ArrowUpRight, ArrowUpRight as ArrowIcon, BadgePercent, CalendarDays, Plus, RefreshCw, TicketCheck, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { campaignApi, getErrorMessage, voucherApi } from "../lib/api.js";
import { campaignState, formatCurrency, formatDate, formatPercentage, voucherState } from "../lib/format.js";
import { Button, EmptyState, ErrorState, LoadingState, PageTitle, StatusBadge } from "../components/ui.jsx";

function StatCard({ label, value, note, icon: Icon, accent }) {
  return (
    <article className={`stat-card ${accent ? "stat-accent" : ""}`}>
      <div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={17} /></span></div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-note">{note}</span>
    </article>
  );
}

const formatCount = new Intl.NumberFormat("id-ID").format;

function CampaignAnalytics({ campaigns, vouchers, reports }) {
  const quotas = new Map();
  for (const voucher of vouchers) {
    const quota = quotas.get(voucher.campaign_id) ?? { used: 0, total: 0 };
    quota.used += voucher.used_quota;
    quota.total += voucher.quota;
    quotas.set(voucher.campaign_id, quota);
  }

  const rows = campaigns.map((campaign) => ({
    ...campaign,
    redemptionCount: reports.get(campaign.id).redemption_count,
    quota: quotas.get(campaign.id) ?? { used: 0, total: 0 },
  })).sort((a, b) => b.redemptionCount - a.redemptionCount || a.id - b.id);
  const highest = rows[0]?.redemptionCount ?? 0;
  const leaders = rows.filter((row) => highest > 0 && row.redemptionCount === highest);

  return (
    <section className="panel data-panel" aria-labelledby="campaign-analytics-title">
      <div className="section-heading">
        <div><h2 id="campaign-analytics-title">Campaign analytics</h2></div>
      </div>
      {rows.length === 0 ? <EmptyState title="No campaigns to compare" description="Campaign usage will appear here once a campaign is created." /> : <>
        <p className="analytics-summary">
          {leaders.length > 0 ? <>
            Most redemptions <strong>{leaders.map((row) => row.name).join(", ")}</strong> · {formatCount(highest)}{leaders.length > 1 ? " each" : ""}
          </> : "No redemptions yet."}
        </p>
        <ul className="analytics-list" aria-label="Redemptions and quota by campaign">
          {rows.map(({ id, name, redemptionCount, quota }) => {
            const usage = quota.total > 0 ? 100 * quota.used / quota.total : null;
            return (
              <li className="analytics-row" key={id}>
                <div className="analytics-metric">
                  <div className="analytics-label"><strong>{name}</strong><span>{formatCount(redemptionCount)} redemptions</span></div>
                  <div className="analytics-track" aria-hidden="true"><span style={{ width: `${highest ? 100 * redemptionCount / highest : 0}%` }} /></div>
                </div>
                <div className="analytics-metric">
                  <div className="analytics-label"><span>Quota used</span><strong>{usage === null ? "No quota" : `${formatPercentage(usage)} (${formatCount(quota.used)} / ${formatCount(quota.total)})`}</strong></div>
                  <div className="analytics-track analytics-quota" aria-hidden="true"><span style={{ width: `${usage ?? 0}%` }} /></div>
                </div>
              </li>
            );
          })}
        </ul>
      </>}
    </section>
  );
}

export default function Dashboard({ apiStatus }) {
  const [data, setData] = useState({ campaigns: [], vouchers: [], reports: new Map() });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const reload = () => {
    setLoading(true);
    setError("");
    setRefresh((value) => value + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let nextLoad;
    async function load() {
      try {
        const [{ data: campaigns }, { data: vouchers }] = await Promise.all([
          campaignApi.list({ signal }), voucherApi.list({ signal }),
        ]);
        if (signal.aborted) return;
        const entries = await Promise.all(campaigns.map(async ({ id, name }) => {
          try {
            const { data: report } = await campaignApi.report(id, signal);
            return [id, report];
          } catch (requestError) {
            throw new Error(`Gagal memuat laporan ${name}. ${getErrorMessage(requestError)}`);
          }
        }));
        if (!signal.aborted) {
          setData({ campaigns, vouchers, reports: new Map(entries) });
          setNow(new Date());
          setError("");
        }
      } catch (requestError) {
        if (!signal.aborted) {
          setError(requestError.response || requestError.isAxiosError ? getErrorMessage(requestError) : requestError.message);
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          nextLoad = window.setTimeout(load, 30000);
        }
      }
    }
    load();
    return () => {
      window.clearTimeout(nextLoad);
      controller.abort();
    };
  }, [refresh]);

  let totalRedemptions = 0;
  let totalDiscountCents = 0;
  for (const report of data.reports.values()) {
    totalRedemptions += report.redemption_count;
    totalDiscountCents += Math.round(Number(report.total_discount) * 100);
  }

  const campaignCounts = { active: 0, draft: 0, scheduled: 0, expired: 0, inactive: 0 };
  for (const campaign of data.campaigns) {
    const state = campaignState(campaign, now);
    if (Object.hasOwn(campaignCounts, state)) campaignCounts[state]++;
  }
  const campaigns = [...data.campaigns].sort((a, b) => b.id - a.id).slice(0, 4);
  const vouchers = [...data.vouchers].sort((a, b) => b.id - a.id).slice(0, 4);
  const campaignMap = new Map(data.campaigns.map((campaign) => [campaign.id, campaign]));

  return (
    <div className="page-stack dashboard-page">
      <PageTitle eyebrow="OVERVIEW / 01" title="Good things are in motion." description="A clear view of your campaigns, offers, and the health of your workspace."
        action={<Button variant="secondary" onClick={reload} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""} /> Refresh</Button>} />
      {loading ? <LoadingState label="Mengambil data campaign, voucher, dan laporan" /> : error ? <ErrorState message={error} onRetry={reload} /> : <>
        <section className="stat-grid" aria-label="Statistik workspace">
          <StatCard label="Total campaign" value={formatCount(data.campaigns.length)} note="Seluruh campaign terdaftar" icon={CalendarDays} />
          <StatCard label="Total voucher" value={formatCount(data.vouchers.length)} note="Kode promo tersedia di sistem" icon={BadgePercent} />
          <StatCard label="Total redemption" value={formatCount(totalRedemptions)} note="Penggunaan tercatat di seluruh campaign" icon={TicketCheck} />
          <StatCard label="Total discount given (IDR)" value={formatCurrency(totalDiscountCents / 100)} note="Diskon dari redemption tercatat" icon={Wallet} accent />
        </section>

        <section className="overview-grid">
          <article className="panel status-overview">
            <div className="section-heading">
              <div><p className="eyebrow">CAMPAIGN PULSE</p><h2>Status overview</h2></div>
              <Link className="text-link" to="/campaigns">All campaigns <ArrowIcon size={15} /></Link>
            </div>
            <div className="campaign-pulse">
              <div className="pulse-total"><strong>{data.campaigns.length}</strong><span>campaigns</span></div>
              <div className="pulse-list">
                {[
                  ["Active now", campaignCounts.active, "pulse-green"],
                  ["Draft", campaignCounts.draft, "pulse-neutral"],
                  ["Scheduled", campaignCounts.scheduled, "pulse-blush"],
                  ["Expired", campaignCounts.expired, "pulse-muted"],
                  ["Inactive", campaignCounts.inactive, "pulse-neutral"],
                ].map(([label, count, className]) => (
                  <div className="pulse-item" key={label}><span className={`pulse-dot ${className}`} /><span>{label}</span><strong>{count}</strong></div>
                ))}
              </div>
            </div>
            <div className={`api-inline ${apiStatus.connected ? "api-inline-good" : "api-inline-bad"}`}>
              <span className="connection-dot" />
              <div><strong>{apiStatus.connected ? "Backend is responding" : "Backend is unreachable"}</strong><span>{apiStatus.connected ? "Data shown here is served by your KodePromo API." : "Check that the FastAPI service is running."}</span></div>
              <Link to="/api-status" aria-label="Lihat status API"><ArrowUpRight size={17} /></Link>
            </div>
          </article>
          <article className="panel editorial-panel">
            <div className="editorial-top"><span className="editorial-index">FIELD NOTE&nbsp;&nbsp; 01</span><span className="editorial-rule" /></div>
            <div className="editorial-copy">
              <span className="editorial-kicker">MAKE IT COUNT</span>
              <h2>Every offer<br />has a <em>story.</em></h2>
              <p>Build thoughtful campaigns, then bring them to life with the right voucher.</p>
            </div>
            <Link to="/campaigns" className="editorial-link">Go to campaigns <ArrowUpRight size={17} /></Link>
            <span className="editorial-shape" aria-hidden="true" />
          </article>
        </section>

        <section className="tables-grid">
          <article className="panel data-panel">
            <div className="section-heading">
              <div><p className="eyebrow">LATEST ACTIVITY</p><h2>Recent campaigns</h2></div>
              <Link className="text-link" to="/campaigns">View all <ArrowIcon size={15} /></Link>
            </div>
            {campaigns.length === 0 ? <EmptyState title="No campaigns yet" description="Create your first campaign to get started." action={<Link className="button button-primary" to="/campaigns"><Plus size={15} /> Add campaign</Link>} /> :
              <div className="compact-list">{campaigns.map((campaign) => (
                <div className="compact-row" key={campaign.id}>
                  <span className="compact-icon"><CalendarDays size={16} /></span>
                  <div className="compact-main"><strong>{campaign.name}</strong><span>{formatDate(campaign.start_date)} — {formatDate(campaign.end_date)}</span></div>
                  <StatusBadge value={campaignState(campaign, now)} label={campaignState(campaign, now)} />
                </div>
              ))}</div>}
          </article>
          <article className="panel data-panel">
            <div className="section-heading">
              <div><p className="eyebrow">OFFER LIBRARY</p><h2>Recent vouchers</h2></div>
              <Link className="text-link" to="/vouchers">View all <ArrowIcon size={15} /></Link>
            </div>
            {vouchers.length === 0 ? <EmptyState title="No vouchers yet" description="Create a voucher to add it to your offer library." action={<Link className="button button-primary" to="/vouchers"><Plus size={15} /> Add voucher</Link>} /> :
              <div className="compact-list">{vouchers.map((voucher) => (
                <div className="compact-row" key={voucher.id}>
                  <span className="compact-icon voucher-icon"><BadgePercent size={16} /></span>
                  <div className="compact-main"><strong className="voucher-code">{voucher.code}</strong><span>{campaignMap.get(voucher.campaign_id)?.name || `Campaign #${voucher.campaign_id}`} · {formatPercentage(voucher.discount_value)}</span></div>
                  <StatusBadge value={voucherState(voucher, now)} />
                </div>
              ))}</div>}
          </article>
        </section>
        <CampaignAnalytics campaigns={data.campaigns} vouchers={data.vouchers} reports={data.reports} />
      </>}
    </div>
  );
}
