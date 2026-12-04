"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Building2,
  Calendar,
  FileText,
  Scale,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type {
  CompanyDocType,
  CompanyDocumentRecord,
  UserProfile,
} from "@/lib/types";
import { formatDateID } from "@/lib/time";
import { fetchWithCache, getCached } from "@/lib/clientCache";

interface PoliciesSectionProps {
  user: UserProfile;
}

export function PoliciesSection({ user }: PoliciesSectionProps) {
  const url = "/api/documents?scope=published";
  const initialCached = getCached<{ documents?: CompanyDocumentRecord[] }>(url);
  const [docs, setDocs] = useState<CompanyDocumentRecord[]>(
    () => initialCached?.documents || []
  );
  const [loading, setLoading] = useState(() => !initialCached);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | CompanyDocType>("all");
  const [deptFilter, setDeptFilter] = useState<string>("all");
  const [readingDoc, setReadingDoc] = useState<CompanyDocumentRecord | null>(
    null
  );

  const loadDocs = useCallback(async () => {
    const cached = getCached<{ documents?: CompanyDocumentRecord[] }>(url);
    if (cached?.documents) {
      setDocs(cached.documents);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const data = await fetchWithCache<{
        documents?: CompanyDocumentRecord[];
      }>(url);
      if (data?.documents) {
        setDocs(data.documents);
      }
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const d of docs) {
      if (d.department) set.add(d.department);
    }
    return Array.from(set).sort();
  }, [docs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((doc) => {
      if (typeFilter !== "all" && doc.doc_type !== typeFilter) return false;
      if (deptFilter === "__mine__") {
        if (
          doc.department !== user.department &&
          doc.department !== "All Departments"
        ) {
          return false;
        }
      } else if (deptFilter !== "all" && doc.department !== deptFilter) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.doc_code.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q) ||
        doc.department.toLowerCase().includes(q) ||
        doc.content.toLowerCase().includes(q)
      );
    });
  }, [docs, search, typeFilter, deptFilter, user.department]);

  const ppCount = docs.filter((d) => d.doc_type === "PP").length;
  const sopCount = docs.filter((d) => d.doc_type === "SOP").length;

  return (
    <div className="space-y-5">
      {/* Header Hero */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                Company Handbook &amp; Standards
              </p>
              <h2 className="text-lg sm:text-xl font-extrabold mt-0.5">
                SOP &amp; Company Regulations (PP)
              </h2>
              <p className="text-xs text-slate-300 mt-1 max-w-xl leading-relaxed">
                Read official Company Regulations (Peraturan Perusahaan) and
                department Standard Operating Procedures anytime.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 shrink-0">
            <div className="bg-white/10 border border-white/15 rounded-xl px-4 py-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider text-emerald-200 font-semibold">
                Regulations (PP)
              </p>
              <p className="text-xl font-extrabold mt-0.5">{ppCount}</p>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-xl px-4 py-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider text-sky-200 font-semibold">
                Dept SOPs
              </p>
              <p className="text-xl font-extrabold mt-0.5">{sopCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SOP or regulation title, code, or keyword..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
            {(
              [
                { value: "all", label: "All" },
                { value: "PP", label: "PP (Regulations)" },
                { value: "SOP", label: "SOP" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setTypeFilter(tab.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  typeFilter === tab.value
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Department Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDeptFilter("all")}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              deptFilter === "all"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            All Documents
          </button>
          <button
            type="button"
            onClick={() => setDeptFilter("__mine__")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              deptFilter === "__mine__"
                ? "bg-indigo-600 text-white"
                : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Relevant to Me ({user.department})
          </button>
          {departments.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setDeptFilter(dept)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                deptFilter === dept
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {dept}
            </button>
          ))}
        </div>
      </div>

      {/* Document Cards Grid */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-xs text-slate-400">
          Loading SOP &amp; Company Regulations...
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center">
          <FileText className="w-9 h-9 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-700">
            No matching documents found
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            Try clearing your search keyword or switching department filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDocs.map((doc) => {
            const isPP = doc.doc_type === "PP";
            return (
              <div
                key={doc.id}
                onClick={() => setReadingDoc(doc)}
                className="group bg-white rounded-2xl border border-slate-200/80 hover:border-indigo-300 shadow-xs p-5 flex flex-col justify-between gap-4 transition cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ring-1 ring-inset ${
                        isPP
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                          : "bg-indigo-50 text-indigo-700 ring-indigo-600/20"
                      }`}
                    >
                      {isPP ? (
                        <Scale className="w-3 h-3" />
                      ) : (
                        <BookOpen className="w-3 h-3" />
                      )}
                      {isPP ? "Company Regulation (PP)" : "SOP"}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-mono font-bold">
                      {doc.doc_code}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-semibold">
                      {doc.version}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-indigo-600 transition leading-snug">
                    {doc.title}
                  </h3>

                  <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                    {doc.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2.5 text-slate-500">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      {doc.department}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      Effective {formatDateID(doc.effective_date)}
                    </span>
                  </div>
                  <span className="font-bold text-indigo-600 shrink-0">
                    Read →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Document Reader Modal */}
      {readingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      readingDoc.doc_type === "PP"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-indigo-50 text-indigo-700"
                    }`}
                  >
                    {readingDoc.doc_type === "PP"
                      ? "Company Regulation (PP)"
                      : "Standard Operating Procedure (SOP)"}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-mono font-bold">
                    {readingDoc.doc_code} • {readingDoc.version}
                  </span>
                </div>
                <h4 className="font-extrabold text-slate-900 text-base leading-snug">
                  {readingDoc.title}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Scope: <strong>{readingDoc.department}</strong> • Effective:{" "}
                  <strong>{formatDateID(readingDoc.effective_date)}</strong>
                  {readingDoc.author_name
                    ? ` • Issued by ${readingDoc.author_name}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReadingDoc(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="rounded-xl bg-indigo-50/60 border border-indigo-200/70 px-4 py-3 text-xs text-indigo-900 leading-relaxed">
                <strong>Overview:</strong> {readingDoc.summary}
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-normal">
                {readingDoc.content}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/70">
              <button
                type="button"
                onClick={() => setReadingDoc(null)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Close Document
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
