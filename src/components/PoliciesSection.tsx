"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Scale,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  CompanyDocType,
  CompanyDocumentRecord,
  UserProfile,
} from "@/lib/types";
import { formatDateID, getJakartaDateString } from "@/lib/time";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/clientCache";

interface PoliciesSectionProps {
  user: UserProfile;
}

const DEPARTMENT_PRESETS = [
  "All Departments",
  "Front Office",
  "Food & Beverage",
  "Housekeeping",
  "Human Resources",
  "Executive",
];

export function PoliciesSection({ user }: PoliciesSectionProps) {
  const isHrdManager =
    user.role === "hrd" && user.position.toLowerCase().includes("manager");

  const url = isHrdManager
    ? "/api/documents?scope=all"
    : "/api/documents?scope=published";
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
  const [loadingAttachment, setLoadingAttachment] = useState(false);

  // HRD Manager Edit / Create state
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    doc_code: "",
    doc_type: "SOP" as CompanyDocType,
    department: "All Departments",
    title: "",
    summary: "",
    content: "",
    version: "v1.0",
    effective_date: getJakartaDateString(),
    is_published: true,
    existing_attachment_name: null as string | null,
    attachment_name: null as string | null,
    attachment_data: null as string | null,
    remove_attachment: false,
  });

  const loadDocs = useCallback(
    async (force = false) => {
      const cached = !force
        ? getCached<{ documents?: CompanyDocumentRecord[] }>(url)
        : null;
      if (cached?.documents) {
        setDocs(cached.documents);
        setLoading(false);
      } else if (!force) {
        setLoading(true);
      }
      try {
        const data = await fetchWithCache<{
          documents?: CompanyDocumentRecord[];
        }>(url, { force });
        if (data?.documents) {
          setDocs(data.documents);
        }
      } finally {
        setLoading(false);
      }
    },
    [url]
  );

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  async function openReader(doc: CompanyDocumentRecord) {
    setReadingDoc(doc);
    if (!doc.has_attachment || doc.attachment_data) return;
    setLoadingAttachment(true);
    try {
      const res = await fetch(`/api/documents/${doc.id}`);
      if (res.ok) {
        const data = await res.json();
        setReadingDoc((prev) =>
          prev && prev.id === doc.id
            ? {
                ...prev,
                attachment_name: data.attachment_name ?? prev.attachment_name,
                attachment_data: data.attachment_data ?? null,
              }
            : prev
        );
      }
    } finally {
      setLoadingAttachment(false);
    }
  }

  function openCreateEditor() {
    setEditingId(null);
    setFeedback(null);
    setForm({
      doc_code: "",
      doc_type: "SOP",
      department: "All Departments",
      title: "",
      summary: "",
      content: "",
      version: "v1.0",
      effective_date: getJakartaDateString(),
      is_published: true,
      existing_attachment_name: null,
      attachment_name: null,
      attachment_data: null,
      remove_attachment: false,
    });
    setShowEditor(true);
  }

  function openEditEditor(doc: CompanyDocumentRecord) {
    setReadingDoc(null);
    setEditingId(doc.id);
    setFeedback(null);
    setForm({
      doc_code: doc.doc_code,
      doc_type: doc.doc_type,
      department: doc.department,
      title: doc.title,
      summary: doc.summary,
      content: doc.content,
      version: doc.version,
      effective_date: doc.effective_date,
      is_published: doc.is_published,
      existing_attachment_name: doc.has_attachment
        ? doc.attachment_name || "Attached Document"
        : null,
      attachment_name: null,
      attachment_data: null,
      remove_attachment: false,
    });
    setShowEditor(true);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "Maximum file size is 10 MB.",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        attachment_name: file.name,
        attachment_data: String(reader.result),
        remove_attachment: false,
      }));
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveDoc(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const endpoint = editingId
        ? `/api/documents/${editingId}`
        : "/api/documents";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doc_code: form.doc_code,
          doc_type: form.doc_type,
          department: form.department,
          title: form.title,
          summary: form.summary,
          content: form.content,
          version: form.version,
          effective_date: form.effective_date,
          is_published: form.is_published,
          attachment_name: form.attachment_name,
          attachment_data: form.attachment_data,
          remove_attachment: form.remove_attachment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Failed to save document.",
        });
        return;
      }
      setFeedback({ type: "success", text: data.message });
      setShowEditor(false);
      invalidateCache("/api/documents");
      await loadDocs(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDoc(doc: CompanyDocumentRecord) {
    setFeedback(null);
    const res = await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error || "Failed to delete document.",
      });
      return;
    }
    setFeedback({ type: "success", text: data.message });
    if (readingDoc?.id === doc.id) setReadingDoc(null);
    invalidateCache("/api/documents");
    await loadDocs(true);
  }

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
      {/* Editorial Handbook Masthead */}
      <div className="rounded-xl bg-[#132622] border border-[#223d37] p-5 sm:p-6 text-[#f4f1ea]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white/8 border border-white/12 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-[#c7a76c]" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a7bcb6]">
                Company Handbook &amp; Standards
              </p>
              <h2 className="font-display text-2xl font-medium mt-0.5 text-[#faf8f3]">
                SOP &amp; Company Regulations (PP)
              </h2>
              <p className="text-xs text-[#b9cbc5] mt-1 max-w-[58ch] leading-relaxed">
                {isHrdManager
                  ? "HRD Manager mode: read, create, edit, attach PDF files, and publish official SOPs and Company Regulations directly here."
                  : "Official Company Regulations (Peraturan Perusahaan) and department Standard Operating Procedures for all staff."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-white/5 border border-white/10 rounded-lg px-3.5 py-2 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#a7bcb6] font-semibold">
                  PP
                </p>
                <p className="font-mono text-lg font-semibold leading-tight tabular-nums text-[#faf8f3]">
                  {ppCount}
                </p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg px-3.5 py-2 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#a7bcb6] font-semibold">
                  SOP
                </p>
                <p className="font-mono text-lg font-semibold leading-tight tabular-nums text-[#faf8f3]">
                  {sopCount}
                </p>
              </div>
            </div>

            {isHrdManager && (
              <button
                type="button"
                onClick={openCreateEditor}
                className="bg-[#f4f1ea] text-[#132622] hover:bg-white font-semibold text-xs px-4 py-3 rounded-lg inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add SOP / PP
              </button>
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm flex items-start gap-2.5 border ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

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
                onClick={() => openReader(doc)}
                className="group bg-white rounded-2xl border border-slate-200/80 hover:border-indigo-300 shadow-xs p-5 flex flex-col justify-between gap-4 transition cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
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
                      {!doc.is_published && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
                          Draft
                        </span>
                      )}
                      {doc.has_attachment && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[10px] font-bold">
                          <Paperclip className="w-2.5 h-2.5" />
                          File
                        </span>
                      )}
                    </div>

                    {isHrdManager && (
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          title="Edit Document"
                          onClick={() => openEditEditor(doc)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          title="Delete Document"
                          onClick={() => handleDeleteDoc(doc)}
                          className="p-1.5 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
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

              {readingDoc.has_attachment && (
                <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-sky-900">
                    <Paperclip className="w-4 h-4 text-sky-600" />
                    Official Attachment:{" "}
                    <strong>{readingDoc.attachment_name || "Document"}</strong>
                  </span>
                  {readingDoc.attachment_data ? (
                    <a
                      href={readingDoc.attachment_data}
                      download={readingDoc.attachment_name || "document"}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download File
                    </a>
                  ) : loadingAttachment ? (
                    <span className="text-sky-700">Loading file...</span>
                  ) : null}
                </div>
              )}

              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-normal">
                {readingDoc.content}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
              {isHrdManager ? (
                <button
                  type="button"
                  onClick={() => openEditEditor(readingDoc)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Document
                </button>
              ) : (
                <span />
              )}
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

      {/* HRD Manager Create / Edit Document Modal */}
      {isHrdManager && showEditor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">
                  {editingId
                    ? "Edit SOP / Company Regulation"
                    : "Add New SOP / Company Regulation"}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Changes save directly to the company library for all staff.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveDoc}
              className="p-6 overflow-y-auto space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Document Code
                  </label>
                  <input
                    required
                    placeholder="e.g. SOP-FO-002"
                    value={form.doc_code}
                    onChange={(e) =>
                      setForm({ ...form, doc_code: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Document Type
                  </label>
                  <select
                    value={form.doc_type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        doc_type: e.target.value as CompanyDocType,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="SOP">SOP (Operating Procedure)</option>
                    <option value="PP">PP (Company Regulation)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Department Scope
                  </label>
                  <select
                    value={form.department}
                    onChange={(e) =>
                      setForm({ ...form, department: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    {DEPARTMENT_PRESETS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Version
                  </label>
                  <input
                    required
                    placeholder="v1.0"
                    value={form.version}
                    onChange={(e) =>
                      setForm({ ...form, version: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Effective Date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.effective_date}
                    onChange={(e) =>
                      setForm({ ...form, effective_date: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Document Title
                </label>
                <input
                  required
                  minLength={3}
                  maxLength={180}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Short Summary
                </label>
                <input
                  required
                  minLength={5}
                  value={form.summary}
                  onChange={(e) =>
                    setForm({ ...form, summary: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Full Document Content
                </label>
                <textarea
                  required
                  minLength={10}
                  rows={8}
                  value={form.content}
                  onChange={(e) =>
                    setForm({ ...form, content: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm leading-relaxed"
                />
              </div>

              {/* Optional Official File Attachment (PDF/Image up to 10 MB) */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Attach / Replace Official File (Optional PDF or Image, max 10 MB)
                </label>
                {form.attachment_name ? (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                    <span className="inline-flex items-center gap-2 font-semibold text-indigo-900 truncate">
                      <Paperclip className="w-3.5 h-3.5 shrink-0" />
                      {form.attachment_name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          attachment_name: null,
                          attachment_data: null,
                        })
                      }
                      className="text-rose-600 font-bold ml-3 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : form.existing_attachment_name && !form.remove_attachment ? (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-700 truncate">
                      <Paperclip className="w-3.5 h-3.5 shrink-0" />
                      Current file: {form.existing_attachment_name}
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <label className="text-indigo-600 font-bold cursor-pointer">
                        Replace
                        <input
                          type="file"
                          accept="application/pdf,image/*"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setForm({ ...form, remove_attachment: true })
                        }
                        className="text-rose-600 font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 p-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 cursor-pointer text-slate-600 font-semibold">
                    <Upload className="w-4 h-4 text-slate-400" />
                    Click to attach PDF or Image (max 10 MB)
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_published}
                  onChange={(e) =>
                    setForm({ ...form, is_published: e.target.checked })
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                Published (visible to all staff)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
