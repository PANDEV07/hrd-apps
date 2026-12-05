"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, Download, Eye, FileText, Wallet } from "lucide-react";
import type {
  CompanySettings,
  PayrollRecord,
  UserProfile,
} from "@/lib/types";
import { formatMonthLabelID, formatRupiah } from "@/lib/types";
import { downloadPayslipPdf } from "@/lib/payslipPdf";
import { fetchWithCache, getCached } from "@/lib/clientCache";
import { PayrollStatusBadge } from "./StatusBadge";
import { PayslipModal } from "./PayslipModal";

interface PayslipSectionProps {
  user: UserProfile;
  settings: CompanySettings | null;
}

export function PayslipSection({ user, settings }: PayslipSectionProps) {
  const cacheUrl = "/api/payrolls?scope=mine";
  const initialCached = getCached<{ payrolls?: PayrollRecord[] }>(cacheUrl);
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>(
    () => initialCached?.payrolls || []
  );
  const [loading, setLoading] = useState(() => !initialCached);
  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);

  const loadPayslips = useCallback(async () => {
    const cached = getCached<{ payrolls?: PayrollRecord[] }>(cacheUrl);
    if (cached?.payrolls) {
      setPayrolls(cached.payrolls);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const data = await fetchWithCache<{ payrolls?: PayrollRecord[] }>(cacheUrl);
      if (data?.payrolls) {
        setPayrolls(data.payrolls);
      }
    } finally {
      setLoading(false);
    }
  }, [cacheUrl]);

  useEffect(() => {
    loadPayslips();
  }, [loadPayslips]);

  return (
    <div className="space-y-6">
      {/* Salary Profile Summary */}
      <div className="rounded-xl bg-[#132622] border border-[#223d37] p-6 text-[#f4f1ea]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white/8 border border-white/12 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 text-[#c7a76c]" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a7bcb6]">
                Compensation Ledger
              </p>
              <h2 className="font-display text-2xl font-medium mt-0.5 text-[#faf8f3]">
                My Payslips
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-white/5 rounded-lg px-4 py-2.5 border border-white/10">
              <p className="text-[11px] text-[#a7bcb6]">Base Salary</p>
              <p className="font-mono font-semibold text-sm mt-0.5 tabular-nums text-[#faf8f3]">
                {formatRupiah(user.base_salary)}
              </p>
            </div>
            <div className="bg-white/5 rounded-lg px-4 py-2.5 border border-white/10">
              <p className="text-[11px] text-[#a7bcb6]">Fixed Allowance</p>
              <p className="font-mono font-semibold text-sm mt-0.5 tabular-nums text-[#faf8f3]">
                {formatRupiah(user.allowance)}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-white/5 rounded-lg px-4 py-2.5 border border-white/10">
              <p className="text-[11px] text-[#a7bcb6]">Overtime Rate</p>
              <p className="font-mono font-semibold text-sm mt-0.5 tabular-nums text-[#faf8f3]">
                {formatRupiah(user.overtime_rate_per_hour)}/hr
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Payslip List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">
            Monthly Payslip History
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Only payslips published by HR will appear here.
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">
            Loading payslips...
          </div>
        ) : payrolls.length === 0 ? (
          <div className="p-10 text-center">
            <Banknote className="w-10 h-10 text-slate-300 mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-slate-700">
              No published payslips yet
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Your monthly payslips will appear automatically once HR publishes
              payroll.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
            {payrolls.map((slip) => (
              <div
                key={slip.id}
                className="rounded-2xl border border-slate-200 hover:border-indigo-300 p-5 flex flex-col justify-between gap-4 transition bg-slate-50/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-600" />
                      <h4 className="font-bold text-slate-900 text-sm">
                        {formatMonthLabelID(slip.period_month)}
                      </h4>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Present {slip.present_days} day(s) • Overtime{" "}
                      {slip.overtime_hours} hrs • Late {slip.late_count}x
                    </p>
                  </div>
                  <PayrollStatusBadge status={slip.status} />
                </div>

                <div className="flex flex-wrap items-end justify-between gap-3 pt-3 border-t border-slate-200/70">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-400 uppercase">
                      Take Home Pay
                    </p>
                    <p className="text-xl font-extrabold text-slate-900">
                      {formatRupiah(slip.net_salary)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedSlip(slip)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadPayslipPdf(slip, settings)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedSlip && (
        <PayslipModal
          payroll={selectedSlip}
          settings={settings}
          onClose={() => setSelectedSlip(null)}
        />
      )}
    </div>
  );
}
