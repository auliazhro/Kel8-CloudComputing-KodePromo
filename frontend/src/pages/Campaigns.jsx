import { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Eye, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { campaignApi, getErrorMessage } from "../lib/api.js";
import { campaignState, formatDate, toApiDateTime, toDateTimeInput } from "../lib/format.js";
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageTitle, SearchInput, StatusBadge } from "../components/ui.jsx";

const blankCampaign = { name: "", description: "", start_date: "", end_date: "", status: "draft" };

function CampaignForm({ initial, onSave, onCancel, saving }) {
  const [form, setForm] = useState({ ...blankCampaign, ...initial });
  const [formError, setFormError] = useState("");
  const change = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    setFormError("");
    if (new Date(form.start_date) >= new Date(form.end_date)) {
      setFormError("Tanggal mulai harus lebih awal dari tanggal selesai.");
      return;
    }
    await onSave({ ...form, start_date: toApiDateTime(form.start_date), end_date: toApiDateTime(form.end_date) }, setFormError);
  };
  return (
    <form className="form-body" onSubmit={submit}>
      <Field label="Campaign name"><input name="name" value={form.name} onChange={change} maxLength="150" required placeholder="Contoh: Weekend Treats" /></Field>
      <Field label="Description"><textarea name="description" value={form.description || ""} onChange={change} rows="3" placeholder="Ceritakan singkat campaign ini." /></Field>
      <div className="form-grid">
        <Field label="Start date"><input type="datetime-local" name="start_date" value={form.start_date} onChange={change} required /></Field>
        <Field label="End date"><input type="datetime-local" name="end_date" value={form.end_date} onChange={change} required /></Field>
      </div>
      <Field label="Status">
        <select name="status" value={form.status} onChange={change}>
          {!["draft", "active", "paused"].includes(form.status) && <option value={form.status}>{form.status}</option>}
          <option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option>
        </select>
      </Field>
      {formError && <p className="form-error">{formError}</p>}
      <div className="modal-actions"><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save campaign"}</Button></div>
    </form>
  );
}

function CampaignDetails({ campaign }) {
  return <div className="details-body">
    <div className="detail-hero"><span className="detail-number">CAMPAIGN / {String(campaign.id).padStart(3, "0")}</span><h3>{campaign.name}</h3><StatusBadge value={campaignState(campaign)} /></div>
    <div className="detail-list">
      <div className="detail-row"><span>Description</span><strong>{campaign.description || "No description"}</strong></div>
      <div className="detail-row"><span>Start date</span><strong>{formatDate(campaign.start_date, { hour: "2-digit", minute: "2-digit" })}</strong></div>
      <div className="detail-row"><span>End date</span><strong>{formatDate(campaign.end_date, { hour: "2-digit", minute: "2-digit" })}</strong></div>
      <div className="detail-row"><span>Created</span><strong>{formatDate(campaign.created_at, { hour: "2-digit", minute: "2-digit" })}</strong></div>
    </div>
  </div>;
}

export default function Campaigns({ notify }) {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true); setError("");
    try { setCampaigns((await campaignApi.list()).data); }
    catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => campaigns.filter((campaign) => {
    const state = campaignState(campaign);
    return campaign.name.toLowerCase().includes(search.toLowerCase()) && (filter === "all" || state === filter);
  }), [campaigns, search, filter]);

  const save = async (payload, setFormError) => {
    setSaving(true);
    try {
      if (modal.mode === "edit") await campaignApi.update(modal.item.id, payload);
      else await campaignApi.create(payload);
      notify(modal.mode === "edit" ? "Campaign updated." : "Campaign created.");
      setModal(null);
      await load();
    } catch (requestError) {
      const message = getErrorMessage(requestError);
      setFormError(message);
      notify(message, "error");
    } finally { setSaving(false); }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await campaignApi.remove(modal.item.id);
      notify("Campaign deleted.");
      setModal(null);
      await load();
    } catch (requestError) {
      notify(getErrorMessage(requestError), "error");
    } finally { setDeleting(false); }
  };

  return (
    <div className="page-stack">
      <PageTitle eyebrow="MANAGEMENT / 02" title="Campaigns" description="Plan, schedule, and keep every promotion in motion."
        action={<Button onClick={() => setModal({ mode: "create" })}><Plus size={16} /> New campaign</Button>} />
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div><p className="eyebrow">YOUR CAMPAIGNS</p><h2>{campaigns.length} total</h2></div>
          <div className="toolbar-controls">
            <SearchInput value={search} onChange={setSearch} placeholder="Search campaigns" />
            <select className="filter-select" value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter status">
              <option value="all">All status</option><option value="active">Active</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="expired">Expired</option><option value="inactive">Inactive</option>
            </select>
          </div>
        </div>
        {loading ? <LoadingState label="Memuat campaign" /> : error ? <ErrorState message={error} onRetry={load} /> : filtered.length === 0 ?
          <EmptyState title={campaigns.length ? "No matching campaigns" : "A new campaign starts here"} description={campaigns.length ? "Try changing the search or status filter." : "Create your first campaign and bring an offer to life."} action={!campaigns.length && <Button onClick={() => setModal({ mode: "create" })}><Plus size={15} /> Create campaign</Button>} /> :
          <div className="table-scroll"><table className="data-table">
            <thead><tr><th>Campaign</th><th>Period</th><th>Status</th><th>Created</th><th className="actions-heading">Actions</th></tr></thead>
            <tbody>{filtered.map((campaign) => {
              const status = campaignState(campaign);
              return <tr key={campaign.id}>
                <td><button className="table-primary" onClick={() => setModal({ mode: "detail", item: campaign })}>{campaign.name}</button><span className="table-subtext">{campaign.description || `Campaign #${campaign.id}`}</span></td>
                <td><span>{formatDate(campaign.start_date)}</span><span className="table-subtext">to {formatDate(campaign.end_date)}</span></td>
                <td><StatusBadge value={status} /></td>
                <td>{formatDate(campaign.created_at)}</td>
                <td><div className="row-actions">
                  <button className="icon-button" onClick={() => setModal({ mode: "detail", item: campaign })} aria-label="Lihat campaign"><Eye size={16} /></button>
                  <button className="icon-button" onClick={() => setModal({ mode: "edit", item: { ...campaign, start_date: toDateTimeInput(campaign.start_date), end_date: toDateTimeInput(campaign.end_date) } })} aria-label="Edit campaign"><Pencil size={16} /></button>
                  <button className="icon-button danger-icon" onClick={() => setModal({ mode: "delete", item: campaign })} aria-label="Hapus campaign"><Trash2 size={16} /></button>
                </div></td>
              </tr>;
            })}</tbody>
          </table></div>}
      </section>
      {modal?.mode === "create" && <Modal title="Create campaign" subtitle="Set the details and timing for a new promotion." onClose={() => setModal(null)}><CampaignForm onSave={save} onCancel={() => setModal(null)} saving={saving} /></Modal>}
      {modal?.mode === "edit" && <Modal title="Edit campaign" subtitle="Changes are saved directly to your campaign record." onClose={() => setModal(null)}><CampaignForm initial={modal.item} onSave={save} onCancel={() => setModal(null)} saving={saving} /></Modal>}
      {modal?.mode === "detail" && <Modal title="Campaign details" onClose={() => setModal(null)}><CampaignDetails campaign={modal.item} /></Modal>}
      {modal?.mode === "delete" && <Modal title="Delete campaign?" subtitle="This action cannot be undone." onClose={() => setModal(null)}>
        <div className="confirm-body"><p>Delete <strong>{modal.item.name}</strong>? Campaigns with vouchers cannot be deleted by the API.</p><div className="modal-actions"><Button variant="secondary" onClick={() => setModal(null)}>Keep campaign</Button><Button variant="danger" onClick={remove} disabled={deleting}>{deleting ? "Deleting…" : "Delete campaign"}</Button></div></div>
      </Modal>}
    </div>
  );
}
