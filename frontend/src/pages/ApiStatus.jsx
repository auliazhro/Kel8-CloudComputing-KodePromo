import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, CircleCheck, Clock3, Database, RefreshCw, Server } from "lucide-react";
import { api, getErrorMessage, healthApi } from "../lib/api.js";
import { formatDate } from "../lib/format.js";
import { Button, ErrorState, LoadingState, PageTitle, StatusBadge } from "../components/ui.jsx";

export default function ApiStatus({ apiStatus }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [latency, setLatency] = useState(null);

  const load = async () => {
    setLoading(true); setError("");
    const started = performance.now();
    try {
      const [health, info] = await Promise.all([healthApi.check(), healthApi.info()]);
      setDetails({ health: health.data, info: info.data });
      setLatency(Math.round(performance.now() - started));
    } catch (requestError) { setError(getErrorMessage(requestError)); setDetails(null); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  return <div className="page-stack">
    <PageTitle eyebrow="SYSTEM / 05" title="API status" description="A clear connection check for the FastAPI service and its database."
      action={<Button variant="secondary" onClick={load} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""} /> Check again</Button>} />
    {loading ? <LoadingState label="Checking API health and service details" /> : error ? <ErrorState message={error} onRetry={load} /> :
      <>
        <section className={`health-hero ${details?.health?.status === "healthy" ? "health-good" : "health-bad"}`}>
          <div className="health-mark">{details?.health?.status === "healthy" ? <CircleCheck size={27} /> : <Activity size={27} />}</div>
          <div className="health-copy"><p className="eyebrow">CURRENT STATUS</p><h2>{details?.health?.status === "healthy" ? "Everything is connected." : "Service needs attention."}</h2><p>{details?.health?.status === "healthy" ? "The API responded and the database connection check passed." : "The API responded, but health is not marked healthy."}</p></div>
          <StatusBadge value={details?.health?.status === "healthy" ? "success" : "error"} label={details?.health?.status || "Unknown"} />
        </section>
        <section className="system-grid">
          <article className="panel system-card"><span className="system-card-icon"><Server size={18} /></span><div><span>API service</span><strong>{details?.health?.service || details?.info?.message || "KodePromo API"}</strong><small>{api.defaults.baseURL}</small></div><StatusBadge value="success" label="Reachable" /></article>
          <article className="panel system-card"><span className="system-card-icon"><Database size={18} /></span><div><span>Database</span><strong>{details?.health?.database || "Unknown"}</strong><small>Reported by GET /health</small></div><StatusBadge value={details?.health?.database === "connected" ? "success" : "error"} label={details?.health?.database || "Unknown"} /></article>
          <article className="panel system-card"><span className="system-card-icon"><Clock3 size={18} /></span><div><span>Response time</span><strong>{latency} ms</strong><small>Health and service endpoints</small></div><ArrowUpRight className="system-arrow" size={18} /></article>
        </section>
        <section className="panel endpoint-panel">
          <div className="section-heading"><div><p className="eyebrow">DISCOVERED ROUTES</p><h2>Available API surface</h2></div><span className="endpoint-tag">FastAPI · v1</span></div>
          <div className="endpoint-list">
            {[
              ["GET", "/health", "Database health check"],
              ["GET · POST · PATCH · DELETE", "/campaigns/", "Campaign CRUD"],
              ["GET · POST · PATCH · DELETE", "/vouchers/", "Voucher CRUD"],
              ["POST", "/vouchers/validate", "Validate voucher against business rules"],
              ["POST", "/vouchers/redeem", "Persist redemption and update quota"],
            ].map(([method, path, description]) => <div className="endpoint-row" key={path}><code>{method}</code><strong>{path}</strong><span>{description}</span></div>)}
          </div>
          <p className="endpoint-note">The current backend does not expose a redemption history/list endpoint; the dashboard does not invent a redemption count.</p>
        </section>
        <p className="data-footnote"><Clock3 size={13} /> Last checked {apiStatus.checkedAt ? formatDate(apiStatus.checkedAt, { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "just now"} · {apiStatus.connected ? "Connection available" : "Connection unavailable"}</p>
      </>}
  </div>;
}
