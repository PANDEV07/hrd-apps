"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  Calculator,
  CheckCircle2,
  Download,
  Eye,
  Pencil,
  Send,
  X,
} from "lucide-react";
import type { CompanySettings, PayrollRecord, PayrollStatus } from "@/lib/types";
import { formatMonthLabelID, formatRupiah } from "@/lib/types";
import { getJakartaDateString } from "@/lib/time";
import { downloadPayslipPdf } from "@/lib/payslipPdf";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/clientCache";
import { PayrollStatusBadge } from "./StatusBadge";
import { PayslipModal } from "./PayslipModal";

interface HrdPayrollTabProps {
  settings: CompanySettings | null;
  onFeedback: (fb: { type: "success" | "error"; text: string }) => void;
}

export function HrdPayrollTab({ settings, onFeedback }: HrdPayrollTabProps) {
  const [month, setMonth] = useState(() => getJakartaDateString().slice(0, 7));
  const initialUrl = `/api/payrolls?scope=all&month=${encodeURIComponent(month)}`;
  const initialCached = getCached<{ payrolls?: PayrollRecord[] }>(initialUrl);
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>(
    () => initialCached?.payrolls || []
  );
  const [loading, setLoading] = useState(() => !initialCached);
  const [generating, setGenerating] = useState(false);

  const [editing, setEditing] = useState<PayrollRecord | null>(null);
  const [editForm, setEditForm] = useState({
    base_salary: 0,
    allowance: 0,
    overtime_pay: 0,
    bonus: 0,
    late_deduction: 0,
    bpjs_deduction: 0,
    other_deduction: 0,
    status: "draft" as PayrollStatus,
    note: "",
  });

  const [previewSlip, setPreviewSlip] = useState<PayrollRecord | null>(null);

  const loadPayrolls = useCallback(async (selectedMonth: string, force = false) => {
    const url = `/api/payrolls?scope=all&month=${encodeURIComponent(selectedMonth)}`;
    const cached = !force ? getCached<{ payrolls?: PayrollRecord[] }>(url) : null;
    if (cached?.payrolls) {
      setPayrolls(cached.payrolls);
      setLoading(false);
    } else if (!force) {
      setLoading(true);
    }
    try {
      const data = await fetchWithCache<{ payrolls?: PayrollRecord[] }>(url, {
        force,
      });
      if (data?.payrolls) {
        setPayrolls(data.payrolls);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayrolls(month);
  }, [month, loadPayrolls]);

  async function handleGeneratePayroll() {
    setGenerating(true);
    try {
      const res = await fetch("/api/payrolls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period_month: month }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text: data.error || "Failed to generate payroll.",
        });
        return;
      }
      onFeedback({ type: "success", text: data.message });
      invalidateCache("/api/payrolls");
      await loadPayrolls(month, true);
    } finally {
      setGenerating(false);
    }
  }

  async function handlePublishAll() {
    const res = await fetch("/api/payrolls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "publish_all", period_month: month }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback({
        type: "error",
        text: data.error || "Failed to publish payslips.",
      });
      return;
    }
    onFeedback({ type: "success", text: data.message });
    invalidateCache("/api/payrolls");
    await loadPayrolls(month, true);
  }

  function openEditModal(p: PayrollRecord) {
    setEditing(p);
    setEditForm({
      base_salary: p.base_salary,
      allowance: p.allowance,
      overtime_pay: p.overtime_pay,
      bonus: p.bonus,
      late_deduction: p.late_deduction,
      bpjs_deduction: p.bpjs_deduction,
      other_deduction: p.other_deduction,
      status: p.status,
      note: p.note || "",
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch(`/api/payrolls/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editForm),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback({
        type: "error",
        text: data.error || "Failed to update payroll.",
      });
      return;
    }
    onFeedback({ type: "success", text: data.message });
    setEditing(null);
    invalidateCache("/api/payrolls");
    await loadPayrolls(month, true);
  }

  async function handleQuickStatus(id: number, status: PayrollStatus) {
    const res = await fetch(`/api/payrolls/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (res.ok) {
      onFeedback({ type: "success", text: data.message });
      invalidateCache("/api/payrolls");
      await loadPayrolls(month, true);
    }
  }

  const totalNetPayroll = payrolls.reduce(
    (sum, p) => sum + Number(p.net_salary || 0),
    0
  );
  const draftCount = payrolls.filter((p) => p.status === "draft").length;
  const paidCount = payrolls.filter((p) => p.status === "paid").length;

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <p className="text-xs font-semibold text-slate-500">
            Total Payroll ({formatMonthLabelID(month)})
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">
            {formatRupiah(totalNetPayroll)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {payrolls.length} employee(s) recorded
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <p className="text-xs font-semibold text-slate-500">
            Pending Publication
          </p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">
            {draftCount}{" "}
            <span className="text-xs font-semibold text-slate-400">drafts</span>
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Publish drafts so employees can view their payslips
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <p className="text-xs font-semibold text-slate-500">Paid</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">
            {paidCount}{" "}
            <span className="text-xs font-semibold text-slate-400">
              / {payrolls.length}
            </span>
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Completed disbursements for this period
          </p>
        </div>
      </div>

      {/* Main Payroll Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Monthly Payroll &amp; Payslips
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically pulls attendance, lateness, and approved overtime
              hours.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
            />
            <button
              type="button"
              disabled={generating}
              onClick={handleGeneratePayroll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-bold cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5" />
              {generating ? "Calculating..." : "Auto-Generate"}
            </button>
            {draftCount > 0 && (
              <button
                type="button"
                onClick={handlePublishAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Publish All ({draftCount})
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <th className="py-3 px-5">Employee</th>
                <th className="py-3 px-3">Attendance</th>
                <th className="py-3 px-3">Base + Allow.</th>
                <th className="py-3 px-3">OT &amp; Bonus</th>
                <th className="py-3 px-3">Deductions</th>
                <th className="py-3 px-3">Net Pay</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Loading payroll records...
                  </td>
                </tr>
              ) : payrolls.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <Banknote className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-700">
                      No payroll generated for {formatMonthLabelID(month)}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Click <strong>Auto-Generate</strong> above to calculate
                      draft payroll for all active employees.
                    </p>
                  </td>
                </tr>
              ) : (
                payrolls.map((p) => {
                  const totalDed =
                    Number(p.late_deduction) +
                    Number(p.bpjs_deduction) +
                    Number(p.other_deduction);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-slate-900 text-xs">
                          {p.employee_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {p.employee_code} • {p.department}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        <p>{p.present_days} day(s)</p>
                        <p className="text-[11px] text-slate-400">
                          Late {p.late_count}x • OT {p.overtime_hours}h
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {formatRupiah(Number(p.base_salary) + Number(p.allowance))}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                        +{formatRupiah(Number(p.overtime_pay) + Number(p.bonus))}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-semibold text-rose-600 whitespace-nowrap">
                        -{formatRupiah(totalDed)}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-extrabold text-slate-900 whitespace-nowrap">
                        {formatRupiah(p.net_salary)}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <PayrollStatusBadge status={p.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title="Edit Salary Components"
                            onClick={() => openEditModal(p)}
                            className="p-1.5 rounded-lg text-indigo-600 bg-indigo-50 hover:bg-indigo-100 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {p.status === "draft" && (
                            <button
                              type="button"
                              title="Publish Payslip"
                              onClick={() =>
                                handleQuickStatus(p.id, "published")
                              }
                              className="p-1.5 rounded-lg text-sky-700 bg-sky-50 hover:bg-sky-100 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {p.status === "published" && (
                            <button
                              type="button"
                              title="Mark as Paid"
                              onClick={() => handleQuickStatus(p.id, "paid")}
                              className="p-1.5 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="View Payslip"
                            onClick={() => setPreviewSlip(p)}
                            className="p-1.5 rounded-lg text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Download PDF Payslip"
                            onClick={() => downloadPayslipPdf(p, settings)}
                            className="p-1.5 rounded-lg text-indigo-700 bg-indigo-50 hover:bg-indigo-100 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Payroll Component Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">
                  Edit Salary Components — {editing.employee_name}
                </h4>
                <p className="text-xs text-slate-500">
                  Period: {formatMonthLabelID(editing.period_month)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveEdit}
              className="p-6 overflow-y-auto space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Base Salary (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.base_salary}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        base_salary: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Fixed Allowance (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.allowance}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        allowance: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Overtime Pay (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.overtime_pay}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        overtime_pay: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Bonus / Incentive (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.bonus}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        bonus: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Late Deduction (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.late_deduction}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        late_deduction: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    BPJS Deduction (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.bpjs_deduction}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        bpjs_deduction: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Other Deductions (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.other_deduction}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        other_deduction: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Payslip Status
                  </label>
                  <select
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        status: e.target.value as PayrollStatus,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="draft">Draft (Unpublished)</option>
                    <option value="published">Published</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Payslip Note (Optional)
                </label>
                <input
                  value={editForm.note}
                  onChange={(e) =>
                    setEditForm({ ...editForm, note: e.target.value })
                  }
                  placeholder="e.g. Bank transfer via BCA on the 28th"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="rounded-xl bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
                <span className="font-semibold text-slate-300">
                  Estimated Take Home Pay
                </span>
                <span className="text-base font-extrabold">
                  {formatRupiah(
                    Math.max(
                      0,
                      editForm.base_salary +
                        editForm.allowance +
                        editForm.overtime_pay +
                        editForm.bonus -
                        editForm.late_deduction -
                        editForm.bpjs_deduction -
                        editForm.other_deduction
                    )
                  )}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewSlip && (
        <PayslipModal
          payroll={previewSlip}
          settings={settings}
          onClose={() => setPreviewSlip(null)}
        />
      )}
    </div>
  );
}
