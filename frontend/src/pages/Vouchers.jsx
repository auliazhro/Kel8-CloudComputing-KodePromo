import { useEffect, useMemo, useState } from "react";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { campaignApi, getErrorMessage, voucherApi } from "../lib/api.js";
import { formatCurrency, formatDate, toApiDateTime, toDateTimeInput, voucherState } from "../lib/format.js";
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageTitle, SearchInput, StatusBadge } from "../components/ui.jsx";

const blankVoucher = { campaign_id: "", code: "", discount_type: "percentage", discount_value: "", minimum_purchase: "0", maximum_discount: "", quota: "1", valid_from: "", valid_until: "", is_active: true };

function VoucherForm({ initial, campaigns, onSave, onCancel, saving }) {
  const [form, setForm] = useState({ ...blankVoucher, ...initial });
  const [formError, setFormError] = useState("");
  const change = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === "checkbox" ? checked : value }));
  };
  const submit = async (event) => {
    event.preventDefault();
    setFormError("");
    if (new Date(form.valid_from) >= new Date(form.valid_until)) {
      setFormError("Tanggal mulai harus lebih awal dari tanggal berakhir.");
      return;
    }
    const payload = {
      campaign_id: Number(form.campaign_id),
      code: form.code.trim(),
      discount_type: form.discount_type,
      discount_value: form.discount_value,
      minimum_purchase: form.minimum_purchase || "0",
      maximum_discount: form.maximum_discount || null,
      quota: Number(form.quota),
      valid_from: toApiDateTime(form.valid_from),
      valid_until: toApiDateTime(form.valid_until),
      is_active: form.is_active,
    };
    await onSave(payload, setFormError);
  };
  return (
    <form className="form-body" onSubmit={submit}>
      <Field label="Campaign">
        <select name="campaign_id" value={form.campaign_id} onChange={change} required>
          <option value="">Select a campaign</option>
          {campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
        </select>
      </Field>
      <div className="form-grid">
        <Field label="Voucher code"><input name="code" value={form.code} onChange={change} maxLength="50" required placeholder="HEMAT25" /></Field>
        <Field label="Discount type"><select name="discount_type" value={form.discount_type} onChange={change}><option value="percentage">Percentage</option></select></Field>
      </div>
      <div className="form-grid form-grid-three">
        <Field label="Discount value (%)"><input type="number" name="discount_value" value={form.discount_value} onChange={change} min="0.01" step="0.01" required /></Field>
        <Field label="Minimum purchase (IDR)"><input type="number" name="minimum_purchase" value={form.minimum_purchase} onChange={change} min="0" step="0.01" /></Field>
        <Field label="Max discount (IDR)"><input type="number" name="maximum_discount" value={form.maximum_discount ?? ""} onChange={change} min="0.01" step="0.01" placeholder="No limit" /></Field>
      </div>
      <div className="form-grid">
        <Field label="Quota"><input type="number" name="quota" value={form.quota} onChange={change} min="0" step="1" required /></Field>
        <Field label="Valid from"><input type="datetime-local" name="valid_from" value={form.valid_from} onChange={change} required /></Field>
        <Field label="Valid until"><input type="datetime-local" name="valid_until" value={form.valid_until} onChange={change} required /></Field>
      </div>
      <label className="toggle-field"><input type="checkbox" name="is_active" checked={Boolean(form.is_active)} onChange={change} /><span className="toggle-copy"><strong>Voucher active</strong><small>Redemption is still subject to campaign, date, and quota rules.</small></span></label>
      {formError && <p className="form-error">{formError}</p>}
      <div className="modal-actions"><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save voucher"}</Button></div>
    </form>
  );
}

function VoucherDetails({ voucher, campaign }) {
  return <div className="details-body">
    <div className="detail-hero"><span className="detail-number">VOUCHER / {String(voucher.id).padStart(3, "0")}</span><h3 className="detail-code">{voucher.code}</h3><StatusBadge value={voucherState(voucher)} /></div>
    <div className="detail-list">
      <div className="detail-row"><span>Campaign</span><strong>{campaign?.name || `Campaign #${voucher.campaign_id}`}</strong></div>
      <div className="detail-row"><span>Discount</span><strong>{voucher.discount_value}% · up to {voucher.maximum_discount ? formatCurrency(voucher.maximum_discount) : "no cap"}</strong></div>
      <div className="detail-row"><span>Minimum purchase</span><strong>{formatCurrency(voucher.minimum_purchase)}</strong></div>
      <div className="detail-row"><span>Quota used</span><strong>{voucher.used_quota} / {voucher.quota}</strong></div>
      <div className="detail-row"><span>Valid period</span><strong>{formatDate(voucher.valid_from)} — {formatDate(voucher.valid_until)}</strong></div>
    </div>
  </div>;
}

export default function Vouchers({ notify }) {
  const [vouchers, setVouchers] = useState([]);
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
    try {
      const [voucherResponse, campaignResponse] = await Promise.all([voucherApi.list(), campaignApi.list()]);
      setVouchers(voucherResponse.data); setCampaigns(campaignResponse.data);
    } catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const campaignMap = useMemo(() => new Map(campaigns.map((campaign) => [campaign.id, campaign])), [campaigns]);
  const filtered = useMemo(() => vouchers.filter((voucher) => {
    const state = voucherState(voucher);
    return voucher.code.toLowerCase().includes(search.toLowerCase()) && (filter === "all" || state === filter);
  }), [vouchers, search, filter]);

  const save = async (payload, setFormError) => {
    setSaving(true);
    try {
      if (modal.mode === "edit") await voucherApi.update(modal.item.id, payload);
      else await voucherApi.create({ ...payload, used_quota: 0 });
      notify(modal.mode === "edit" ? "Voucher updated." : "Voucher created.");
      setModal(null);
      await load();
    } catch (requestError) {
      const message = getErrorMessage(requestError);
      setFormError(message); notify(message, "error");
    } finally { setSaving(false); }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await voucherApi.remove(modal.item.id);
      notify("Voucher deleted."); setModal(null); await load();
    } catch (requestError) { notify(getErrorMessage(requestError), "error"); }
    finally { setDeleting(false); }
  };

  return (
    <div className="page-stack">
      <PageTitle eyebrow="MANAGEMENT / 03" title="Voucher library" description="Manage the codes that make every campaign a little more compelling."
        action={<Button onClick={() => campaigns.length ? setModal({ mode: "create" }) : notify("Create a campaign before adding a voucher.", "error")}><Plus size={16} /> New voucher</Button>} />
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div><p className="eyebrow">YOUR VOUCHERS</p><h2>{vouchers.length} total</h2></div>
          <div className="toolbar-controls">
            <SearchInput value={search} onChange={setSearch} placeholder="Search voucher code" />
            <select className="filter-select" value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter status">
              <option value="all">All status</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="scheduled">Scheduled</option><option value="expired">Expired</option><option value="fully redeemed">Fully Redeemed</option>
            </select>
          </div>
        </div>
        {loading ? <LoadingState label="Memuat voucher" /> : error ? <ErrorState message={error} onRetry={load} /> : filtered.length === 0 ?
          <EmptyState title={vouchers.length ? "No matching vouchers" : "Your offer library is ready"} description={vouchers.length ? "Try another code or status filter." : campaigns.length ? "Create your first voucher and connect it to a campaign." : "Create a campaign first, then add a voucher."} action={!vouchers.length && campaigns.length > 0 && <Button onClick={() => setModal({ mode: "create" })}><Plus size={15} /> Create voucher</Button>} /> :
          <div className="table-scroll"><table className="data-table voucher-table">
            <thead><tr><th>Voucher</th><th>Discount</th><th>Quota</th><th>Valid period</th><th>Status</th><th className="actions-heading">Actions</th></tr></thead>
            <tbody>{filtered.map((voucher) => {
              const campaign = campaignMap.get(voucher.campaign_id);
              const status = voucherState(voucher);
              return <tr key={voucher.id}>
                <td><button className="table-primary voucher-code" onClick={() => setModal({ mode: "detail", item: voucher })}>{voucher.code}</button><span className="table-subtext">{campaign?.name || `Campaign #${voucher.campaign_id}`}</span></td>
                <td><strong>{voucher.discount_value}%</strong><span className="table-subtext">Max {voucher.maximum_discount ? formatCurrency(voucher.maximum_discount) : "—"}</span></td>
                <td><strong>{voucher.used_quota} / {voucher.quota}</strong><span className="table-subtext">{formatCurrency(voucher.minimum_purchase)} min.</span></td>
                <td><span>{formatDate(voucher.valid_from)}</span><span className="table-subtext">to {formatDate(voucher.valid_until)}</span></td>
                <td><StatusBadge value={status} /></td>
                <td><div className="row-actions">
                  <button className="icon-button" onClick={() => setModal({ mode: "detail", item: voucher })} aria-label="Lihat voucher"><Eye size={16} /></button>
                  <button className="icon-button" onClick={() => setModal({ mode: "edit", item: { ...voucher, campaign_id: String(voucher.campaign_id), valid_from: toDateTimeInput(voucher.valid_from), valid_until: toDateTimeInput(voucher.valid_until), discount_value: String(voucher.discount_value), minimum_purchase: String(voucher.minimum_purchase), maximum_discount: voucher.maximum_discount == null ? "" : String(voucher.maximum_discount), quota: String(voucher.quota) } })} aria-label="Edit voucher"><Pencil size={16} /></button>
                  <button className="icon-button danger-icon" onClick={() => setModal({ mode: "delete", item: voucher })} aria-label="Hapus voucher"><Trash2 size={16} /></button>
                </div></td>
              </tr>;
            })}</tbody>
          </table></div>}
      </section>
      {modal?.mode === "create" && <Modal title="Create voucher" subtitle="Choose a campaign, then define the offer and its limits." onClose={() => setModal(null)} wide><VoucherForm campaigns={campaigns} onSave={save} onCancel={() => setModal(null)} saving={saving} /></Modal>}
      {modal?.mode === "edit" && <Modal title="Edit voucher" subtitle="Update voucher details without changing its redemption history." onClose={() => setModal(null)} wide><VoucherForm initial={modal.item} campaigns={campaigns} onSave={save} onCancel={() => setModal(null)} saving={saving} /></Modal>}
      {modal?.mode === "detail" && <Modal title="Voucher details" onClose={() => setModal(null)}><VoucherDetails voucher={modal.item} campaign={campaignMap.get(modal.item.campaign_id)} /></Modal>}
      {modal?.mode === "delete" && <Modal title="Delete voucher?" subtitle="Voucher deletion is blocked when redemption history exists." onClose={() => setModal(null)}>
        <div className="confirm-body"><p>Delete <strong>{modal.item.code}</strong>? This action cannot be undone.</p><div className="modal-actions"><Button variant="secondary" onClick={() => setModal(null)}>Keep voucher</Button><Button variant="danger" onClick={remove} disabled={deleting}>{deleting ? "Deleting…" : "Delete voucher"}</Button></div></div>
      </Modal>}
    </div>
  );
}
