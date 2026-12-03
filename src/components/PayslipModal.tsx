"use client";

import { Building2, Download, Printer, X } from "lucide-react";
import type { CompanySettings, PayrollRecord } from "@/lib/types";
import {
  formatMonthLabelID,
  formatRupiah,
  PAYROLL_STATUS_LABELS,
} from "@/lib/types";
import { formatDateID } from "@/lib/time";
import { downloadPayslipPdf } from "@/lib/payslipPdf";

interface PayslipModalProps {
  payroll: PayrollRecord;
  settings: CompanySettings | null;
  onClose: () => void;
}

export function PayslipModal({
  payroll,
  settings,
  onClose,
}: PayslipModalProps) {
  const totalEarnings =
    Number(payroll.base_salary) +
    Number(payroll.allowance) +
    Number(payroll.overtime_pay) +
    Number(payroll.bonus);

  const totalDeductions =
    Number(payroll.late_deduction) +
    Number(payroll.bpjs_deduction) +
    Number(payroll.other_deduction);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Action Header (hidden when printing) */}
        <div className="no-print px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50">
          <h4 className="font-bold text-slate-900 text-sm">
            Payslip — {formatMonthLabelID(payroll.period_month)}
          </h4>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadPayslipPdf(payroll, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Payslip Document */}
        <div
          id="printable-payslip"
          className="p-5 sm:p-8 overflow-y-auto bg-white text-slate-900 space-y-6"
        >
          {/* Letterhead */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-slate-900">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
                  {settings?.company_name || "NusantaraHR"}
                </h2>
                <p className="text-xs text-slate-500">
                  {settings?.office_name || "Head Office"} • Official Employee
                  Payslip
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                PAYSLIP
              </p>
              <p className="text-sm font-bold text-slate-900 mt-0.5">
                Period: {formatMonthLabelID(payroll.period_month)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Status: {PAYROLL_STATUS_LABELS[payroll.status]}
              </p>
            </div>
          </div>

          {/* Employee Metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200/80 text-xs">
            <div>
              <p className="text-slate-500">Employee Name</p>
              <p className="font-bold text-slate-900 mt-0.5">
                {payroll.employee_name}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Employee ID</p>
              <p className="font-bold text-slate-900 mt-0.5">
                {payroll.employee_code}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Role / Department</p>
              <p className="font-bold text-slate-900 mt-0.5">
                {payroll.position} ({payroll.department})
              </p>
            </div>
            <div>
              <p className="text-slate-500">Attendance / Overtime</p>
              <p className="font-bold text-slate-900 mt-0.5">
                {payroll.present_days} day(s) • {payroll.overtime_hours} OT hrs
              </p>
            </div>
          </div>

          {/* Earnings vs Deductions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 pb-2 border-b border-emerald-200">
                Earnings
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Base Salary</span>
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(payroll.base_salary)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Fixed Allowance</span>
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(payroll.allowance)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Overtime Pay ({payroll.overtime_hours} hrs)
                  </span>
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(payroll.overtime_pay)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Bonus / Incentive</span>
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(payroll.bonus)}
                  </span>
                </div>
                <div className="flex justify-between pt-2.5 border-t border-slate-200 font-bold text-emerald-700">
                  <span>Total Earnings</span>
                  <span>{formatRupiah(totalEarnings)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-rose-700 pb-2 border-b border-rose-200">
                Deductions
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Late Penalty ({payroll.late_count}x)
                  </span>
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(payroll.late_deduction)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">BPJS Contribution (3%)</span>
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(payroll.bpjs_deduction)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Other Deductions</span>
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(payroll.other_deduction)}
                  </span>
                </div>
                <div className="flex justify-between pt-2.5 border-t border-slate-200 font-bold text-rose-700">
                  <span>Total Deductions</span>
                  <span>{formatRupiah(totalDeductions)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Net Take Home Pay */}
          <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-300 font-semibold">
                Net Take Home Pay
              </p>
              {payroll.note && (
                <p className="text-xs text-slate-300 mt-1">
                  Note: {payroll.note}
                </p>
              )}
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {formatRupiah(payroll.net_salary)}
            </p>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between pt-2 text-[11px] text-slate-400">
            <p>
              This payslip is electronically generated by the HR system and
              requires no physical signature.
            </p>
            <p>
              Issued on:{" "}
              {formatDateID(payroll.published_at || payroll.created_at)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
