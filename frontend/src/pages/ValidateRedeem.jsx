import { useState } from "react";
import { ArrowDown, ArrowRight, BadgeCheck, CircleCheck, RotateCw, ShieldCheck } from "lucide-react";
import { campaignApi, getErrorMessage, voucherApi } from "../lib/api.js";
import { formatCurrency, formatDate } from "../lib/format.js";
import { Button, Field, PageTitle, StatusBadge } from "../components/ui.jsx";

const emptyForm = { code: "", user_id: "", order_id: "", order_amount: "" };

export default function ValidateRedeem({ notify }) {
  const [form, setForm] = useState(emptyForm);
  const [validation, setValidation] = useState(null);
  const [redemption, setRedemption] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [voucher, setVoucher] = useState(null);
  const [detailWarning, setDetailWarning] = useState("");

  const change = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const validate = async (event) => {
    event.preventDefault();
    setLoading(true); setError(""); setDetailWarning(""); setValidation(null); setRedemption(null); setVoucher(null);
    try {
      const { data } = await voucherApi.validate({ code: form.code.trim(), order_amount: form.order_amount });
      setValidation(data);
      try {
        const { data: vouchers } = await voucherApi.list();
        const found = vouchers.find((item) => item.code === data.code);
        if (found) {
          try {
            const { data: campaigns } = await campaignApi.list();
            setVoucher({ ...found, campaign_name: campaigns.find((campaign) => campaign.id === found.campaign_id)?.name });
          } catch {
            setVoucher(found);
            setDetailWarning("Validation succeeded; campaign name could not be loaded.");
          }
        }
      } catch {
        setDetailWarning("Validation succeeded; additional voucher metadata could not be loaded.");
      }
      notify("Voucher validation succeeded.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setValidation(null);
      notify(getErrorMessage(requestError), "error");
    } finally { setLoading(false); }
  };

  const redeem = async () => {
    const orderId = form.order_id.trim();
    const userId = form.user_id.trim();
    if (!validation || !orderId || !userId || loading) return;

    setLoading(true); setError("");
    try {
      const { data } = await voucherApi.redeem({
        code: form.code.trim(),
        user_id: userId,
        order_id: orderId,
        order_amount: form.order_amount,
      });
      setRedemption(data);
      setValidation(null);
      notify("Redemption saved by the backend.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      notify(getErrorMessage(requestError), "error");
    } finally { setLoading(false); }
  };

  const orderAmount = Number(validation?.order_amount);
  const discountAmount = Number(validation?.discount_amount);
  const finalAmount = orderAmount - discountAmount;

  return (
    <div className="page-stack">
      <PageTitle eyebrow="VOUCHER OPERATIONS / 04" title="Validate & redeem" description="Check an offer against live campaign rules before recording its redemption." />
      <div className="redeem-layout">
        <section className="panel redeem-form-panel">
          <div className="section-heading"><div><p className="eyebrow">NEW CHECK</p><h2>Offer details</h2></div><span className="form-step">01 / 02</span></div>
          <form className="redeem-form" onSubmit={validate}>
            <Field label="Voucher code"><input name="code" value={form.code} onChange={change} required maxLength="50" placeholder="Enter your voucher code" autoComplete="off" /></Field>
            <Field label="User ID"><input name="user_id" value={form.user_id} onChange={change} required maxLength="100" placeholder="Customer identifier" autoComplete="off" /></Field>
            <Field label="Order ID" hint="Required to redeem the voucher.">
              <input name="order_id" value={form.order_id} onChange={change} required={Boolean(validation)} maxLength="100" placeholder="Order identifier" autoComplete="off" />
            </Field>
            <Field label="Order amount" hint="Use the full order amount before discount.">
              <div className="currency-input"><span>Rp</span><input type="number" name="order_amount" value={form.order_amount} onChange={change} required min="0" step="0.01" placeholder="0" /></div>
            </Field>
            {error && <div className="inline-error" role="alert"><span>!</span><p>{error}</p></div>}
            {detailWarning && <div className="inline-info" role="status">{detailWarning}</div>}
            <div className="redeem-actions">
              <Button type="submit" disabled={loading}>{loading ? <><span className="button-spinner" /> Checking…</> : <><ShieldCheck size={16} /> Validate voucher</>}</Button>
              <span>Validation checks voucher, campaign, dates, and quota.</span>
            </div>
          </form>
          <div className="security-note"><span className="security-icon"><ShieldCheck size={17} /></span><p><strong>Live rules, no guesswork.</strong><span>Every check runs against the existing KodePromo API.</span></p></div>
        </section>

        <section className={`panel result-panel ${validation ? "result-ready" : ""} ${redemption ? "result-complete" : ""}`}>
          <div className="section-heading"><div><p className="eyebrow">LIVE RESPONSE</p><h2>{redemption ? "Redemption recorded" : validation ? "Voucher is valid" : "Your result"}</h2></div>
            {(validation || redemption) && <StatusBadge value={redemption ? "success" : "active"} label={redemption ? "Redeemed" : "Valid"} />}
          </div>
          {!validation && !redemption ? <div className="result-placeholder">
            <span className="result-emblem"><BadgeCheck size={26} /></span><h3>Ready when you are.</h3><p>Enter the offer details and validate to see the real response from your API.</p>
            <div className="result-flow"><span>Code</span><ArrowRight size={14} /><span>Rules</span><ArrowRight size={14} /><span>Result</span></div>
          </div> : redemption ? <div className="redemption-result">
            <div className="success-banner"><span><CircleCheck size={19} /></span><div><strong>Redemption saved</strong><small>Transaction recorded by the backend.</small></div></div>
            <div className="result-details">
              <div className="result-detail"><span>Redemption ID</span><strong>#{redemption.id}</strong></div>
              <div className="result-detail"><span>Voucher</span><strong>{form.code}</strong></div>
              <div className="result-detail"><span>User ID</span><strong>{redemption.user_id}</strong></div>
              <div className="result-detail"><span>Order ID</span><strong style={{ overflowWrap: "anywhere" }}>{redemption.order_id}</strong></div>
              <div className="result-detail"><span>Order amount</span><strong>{formatCurrency(redemption.order_amount)}</strong></div>
              <div className="result-detail"><span>Discount</span><strong className="discount-value">− {formatCurrency(redemption.discount_amount)}</strong></div>
              <div className="result-detail"><span>Recorded at</span><strong>{formatDate(redemption.redeemed_at, { hour: "2-digit", minute: "2-digit" })}</strong></div>
            </div>
            <Button variant="secondary" className="full-button" onClick={() => { setForm(emptyForm); setRedemption(null); setValidation(null); setVoucher(null); setError(""); }}><RotateCw size={15} /> Start another redemption</Button>
          </div> : <div className="validation-result">
            <div className="success-banner"><span><CircleCheck size={19} /></span><div><strong>Validation successful</strong><small>{validation.message}</small></div></div>
            <div className="validated-voucher">
              <div><span className="detail-number">VOUCHER CODE</span><strong>{validation.code}</strong></div>
              {voucher && <span>{voucher.discount_value}% OFF</span>}
            </div>
            <div className="price-breakdown">
              <div><span>Order amount</span><strong>{formatCurrency(validation.order_amount)}</strong></div>
              <div><span>Discount</span><strong className="discount-value">− {formatCurrency(validation.discount_amount)}</strong></div>
              <div className="breakdown-total"><span>Estimated total after discount <small>Calculated from validation response</small></span><strong>{formatCurrency(finalAmount)}</strong></div>
            </div>
            {voucher && <div className="validation-context">
              <span>Campaign</span><strong>{voucher.campaign_name || (voucher.campaign_id ? `Campaign #${voucher.campaign_id}` : "—")}</strong>
              <span>Valid until</span><strong>{formatDate(voucher.valid_until)}</strong>
              <span>Minimum purchase</span><strong>{formatCurrency(voucher.minimum_purchase)}</strong>
              <span>Quota remaining</span><strong>{Math.max(0, voucher.quota - voucher.used_quota)} / {voucher.quota}</strong>
            </div>}
            <Button className="full-button" onClick={redeem} disabled={loading || !form.user_id.trim() || !form.order_id.trim()}>{loading ? <><span className="button-spinner" /> Saving…</> : <><CircleCheck size={16} /> Redeem voucher <ArrowRight size={15} /></>}</Button>
            <p className="result-footnote"><ArrowDown size={13} /> Redemption is committed only after the backend confirms it.</p>
          </div>}
        </section>
      </div>
    </div>
  );
}
