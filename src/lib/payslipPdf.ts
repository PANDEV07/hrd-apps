import type { CompanySettings, PayrollRecord } from "./types";
import {
  formatMonthLabelID,
  formatRupiah,
  PAYROLL_STATUS_LABELS,
} from "./types";
import { formatDateID } from "./time";

function escapePdfText(text: string): string {
  // Replace non-ASCII characters (like non-breaking space from Intl.NumberFormat) cleanly
  return text
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E]/g, "-")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/**
 * Generates a clean, valid single-page A4 PDF (595 x 842 pt) for an employee payslip
 * using built-in Helvetica / Helvetica-Bold PDF Type1 fonts (zero external dependencies).
 */
export function generatePayslipPdfBlob(
  payroll: PayrollRecord,
  settings: CompanySettings | null
): Blob {
  const companyName = settings?.company_name || "NusantaraHR";
  const officeName = settings?.office_name || "Head Office";
  const periodLabel = formatMonthLabelID(payroll.period_month);
  const statusLabel = PAYROLL_STATUS_LABELS[payroll.status] || payroll.status;
  const issuedDate = formatDateID(payroll.published_at || payroll.created_at);

  const totalEarnings =
    Number(payroll.base_salary) +
    Number(payroll.allowance) +
    Number(payroll.overtime_pay) +
    Number(payroll.bonus);

  const totalDeductions =
    Number(payroll.late_deduction) +
    Number(payroll.bpjs_deduction) +
    Number(payroll.other_deduction);

  const ops: string[] = [];

  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number
  ) => {
    ops.push(
      `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${x} ${y} ${w} ${h} re f`
    );
  };

  const drawStrokeLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width = 0.8,
    r = 0.85,
    g = 0.88,
    b = 0.92
  ) => {
    ops.push(
      `${width} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${x1} ${y1} m ${x2} ${y2} l S`
    );
  };

  const drawText = (
    text: string,
    x: number,
    y: number,
    size: number,
    bold = false,
    r = 0.06,
    g = 0.09,
    b = 0.16
  ) => {
    const font = bold ? "/F2" : "/F1";
    ops.push(
      `BT ${font} ${size} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg 1 0 0 1 ${x} ${y} Tm (${escapePdfText(text)}) Tj ET`
    );
  };

  // Approximate right-aligned text helper for Helvetica
  const drawTextRight = (
    text: string,
    rightX: number,
    y: number,
    size: number,
    bold = false,
    r = 0.06,
    g = 0.09,
    b = 0.16
  ) => {
    const clean = text.replace(/\u00A0/g, " ");
    const avgCharWidth = size * (bold ? 0.54 : 0.51);
    const estWidth = clean.length * avgCharWidth;
    drawText(clean, Math.max(45, Math.round(rightX - estWidth)), y, size, bold, r, g, b);
  };

  // Top Header Banner (Indigo)
  drawRect(0, 742, 595, 100, 0.31, 0.275, 0.898);
  drawText(companyName, 45, 800, 20, true, 1, 1, 1);
  drawText(`${officeName} - Official Employee Payslip`, 45, 780, 10, false, 0.85, 0.88, 1);
  drawTextRight("PAYSLIP", 550, 804, 14, true, 1, 1, 1);
  drawTextRight(`Period: ${periodLabel}`, 550, 786, 10, false, 0.9, 0.92, 1);
  drawTextRight(`Status: ${statusLabel}`, 550, 770, 9.5, true, 0.8, 0.97, 0.85);

  // Employee Info Box
  drawRect(45, 646, 505, 76, 0.97, 0.98, 0.99);
  drawStrokeLine(45, 646, 550, 646, 1);
  drawStrokeLine(45, 722, 550, 722, 1);

  drawText("EMPLOYEE NAME", 60, 704, 8, true, 0.45, 0.5, 0.58);
  drawText(payroll.employee_name || "-", 60, 688, 11, true);
  drawText("EMPLOYEE ID", 225, 704, 8, true, 0.45, 0.5, 0.58);
  drawText(payroll.employee_code || "-", 225, 688, 11, true);
  drawText("ROLE & DEPARTMENT", 355, 704, 8, true, 0.45, 0.5, 0.58);
  drawText(
    `${payroll.position || "-"} (${payroll.department || "-"})`,
    355,
    688,
    10,
    true
  );

  drawText("ATTENDANCE", 60, 668, 8, true, 0.45, 0.5, 0.58);
  drawText(`${payroll.present_days} day(s) present`, 60, 655, 9.5, false);
  drawText("OVERTIME", 225, 668, 8, true, 0.45, 0.5, 0.58);
  drawText(`${payroll.overtime_hours} hour(s)`, 225, 655, 9.5, false);
  drawText("LATE ARRIVALS", 355, 668, 8, true, 0.45, 0.5, 0.58);
  drawText(`${payroll.late_count} time(s)`, 355, 655, 9.5, false);

  // Section 1: EARNINGS
  let y = 612;
  drawText("EARNINGS", 45, y, 11, true, 0.02, 0.52, 0.36);
  drawStrokeLine(45, y - 6, 550, y - 6, 1.2, 0.06, 0.65, 0.45);
  y -= 26;

  const earningsRows: Array<[string, string]> = [
    ["Base Salary", formatRupiah(payroll.base_salary)],
    ["Fixed Allowance", formatRupiah(payroll.allowance)],
    [
      `Overtime Pay (${payroll.overtime_hours} hrs)`,
      formatRupiah(payroll.overtime_pay),
    ],
    ["Bonus / Incentive", formatRupiah(payroll.bonus)],
  ];

  for (const [label, val] of earningsRows) {
    drawText(label, 52, y, 10, false, 0.25, 0.3, 0.38);
    drawTextRight(val, 545, y, 10, false, 0.06, 0.09, 0.16);
    drawStrokeLine(45, y - 8, 550, y - 8, 0.4, 0.92, 0.94, 0.96);
    y -= 24;
  }

  drawText("Total Earnings", 52, y, 10.5, true, 0.02, 0.52, 0.36);
  drawTextRight(formatRupiah(totalEarnings), 545, y, 10.5, true, 0.02, 0.52, 0.36);

  // Section 2: DEDUCTIONS
  y -= 38;
  drawText("DEDUCTIONS", 45, y, 11, true, 0.78, 0.12, 0.26);
  drawStrokeLine(45, y - 6, 550, y - 6, 1.2, 0.88, 0.25, 0.36);
  y -= 26;

  const deductionRows: Array<[string, string]> = [
    [
      `Late Penalty (${payroll.late_count}x)`,
      formatRupiah(payroll.late_deduction),
    ],
    ["BPJS Contribution (3%)", formatRupiah(payroll.bpjs_deduction)],
    ["Other Deductions", formatRupiah(payroll.other_deduction)],
  ];

  for (const [label, val] of deductionRows) {
    drawText(label, 52, y, 10, false, 0.25, 0.3, 0.38);
    drawTextRight(val, 545, y, 10, false, 0.06, 0.09, 0.16);
    drawStrokeLine(45, y - 8, 550, y - 8, 0.4, 0.92, 0.94, 0.96);
    y -= 24;
  }

  drawText("Total Deductions", 52, y, 10.5, true, 0.78, 0.12, 0.26);
  drawTextRight(
    formatRupiah(totalDeductions),
    545,
    y,
    10.5,
    true,
    0.78,
    0.12,
    0.26
  );

  // Net Take Home Pay Banner
  y -= 78;
  drawRect(45, y, 505, 56, 0.06, 0.09, 0.16);
  drawText("NET TAKE HOME PAY", 62, y + 32, 9.5, true, 0.75, 0.8, 0.88);
  if (payroll.note) {
    drawText(`Note: ${payroll.note.slice(0, 60)}`, 62, y + 14, 8.5, false, 0.7, 0.75, 0.84);
  } else {
    drawText(`Issued on ${issuedDate}`, 62, y + 14, 8.5, false, 0.7, 0.75, 0.84);
  }
  drawTextRight(
    formatRupiah(payroll.net_salary),
    535,
    y + 20,
    18,
    true,
    1,
    1,
    1
  );

  // Footer disclaimer
  drawStrokeLine(45, 76, 550, 76, 0.6);
  drawText(
    "This payslip is electronically generated by NusantaraHR and is valid without a physical signature.",
    45,
    58,
    8.5,
    false,
    0.45,
    0.5,
    0.58
  );
  drawTextRight(`Issued: ${issuedDate}`, 550, 58, 8.5, false, 0.45, 0.5, 0.58);

  const streamContent = ops.join("\n");
  const encoder = new TextEncoder();
  const streamByteLength = encoder.encode(streamContent).length;

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamByteLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = "%PDF-1.4\n";
  const offsets: number[] = [];
  let cursor = encoder.encode(header).length;
  let body = header;

  for (const obj of objects) {
    offsets.push(cursor);
    body += obj;
    cursor += encoder.encode(obj).length;
  }

  const xrefOffset = cursor;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    xref += `${String(off).padStart(10, "0")} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([body + xref + trailer], { type: "application/pdf" });
}

export function downloadPayslipPdf(
  payroll: PayrollRecord,
  settings: CompanySettings | null
) {
  const blob = generatePayslipPdfBlob(payroll, settings);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeCode = (payroll.employee_code || "EMP").replace(/[^A-Za-z0-9_-]/g, "");
  a.href = url;
  a.download = `Payslip-${safeCode}-${payroll.period_month}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
