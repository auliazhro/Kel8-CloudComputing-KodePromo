import assert from "node:assert/strict";
import test from "node:test";
import { campaignState, voucherState } from "../src/lib/format.js";

const start = "2026-12-05T00:00:00+07:00";
const end = "2026-12-06T23:59:59+07:00";
const before = new Date(Date.parse(start) - 1);
const after = new Date(Date.parse(end) + 1);
const during = new Date(start);
const campaign = { status: "active", start_date: start, end_date: end };
const voucher = { is_active: true, valid_from: start, valid_until: end, quota: 2, used_quota: 0 };

test("campaign status follows time and manual controls", () => {
  assert.equal(campaignState(campaign, before), "scheduled");
  assert.equal(campaignState(campaign, during), "active");
  assert.equal(campaignState(campaign, new Date(end)), "active");
  assert.equal(campaignState(campaign, after), "expired");
  assert.equal(campaignState({ ...campaign, status: "paused" }, during), "inactive");
  assert.equal(campaignState({ ...campaign, status: "inactive" }, before), "inactive");
  assert.equal(campaignState({ ...campaign, status: "draft" }, during), "draft");
});

test("voucher status follows its own validity, activation and quota", () => {
  assert.equal(voucherState(voucher, before), "scheduled");
  assert.equal(voucherState(voucher, during), "active");
  assert.equal(voucherState({ ...voucher, used_quota: 1 }, during), "active");
  assert.equal(voucherState(voucher, new Date(end)), "active");
  assert.equal(voucherState(voucher, after), "expired");
  assert.equal(voucherState({ ...voucher, used_quota: 2 }, during), "fully redeemed");
  assert.equal(voucherState({ ...voucher, used_quota: 3 }, during), "fully redeemed");
  assert.equal(voucherState({ ...voucher, quota: 0 }, during), "fully redeemed");
  assert.equal(voucherState({ ...voucher, used_quota: 2 }, after), "expired");
  assert.equal(voucherState({ ...voucher, is_active: false, used_quota: 2 }, during), "inactive");
});
