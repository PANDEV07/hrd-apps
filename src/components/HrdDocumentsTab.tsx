"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Pencil,
  Plus,
  Scale,
  Trash2,
  X,
} from "lucide-react";
import type { CompanyDocType, CompanyDocumentRecord } from "@/lib/types";
import { formatDateID, getJakartaDateString } from "@/lib/time";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/clientCache";

interface HrdDocumentsTabProps {
  canManage: boolean;
  onFeedback: (fb: { type: "success" | "error"; text: string }) => void;
}

const DEPARTMENT_PRESETS = [
  "All Departments",
  "Front Office",
  "Food & Beverage",
  "Housekeeping",
  "Human Resources",
  "Executive",
];

export function HrdDocumentsTab({
  canManage,
  onFeedback,
}: HrdDocumentsTabProps) {
  const url = "/api/documents?scope=all";
  const initialCached = getCached<{ documents?: CompanyDocumentRecord[] }>(url);
  const [docs, setDocs] = useState<CompanyDocumentRecord[]>(
    () => initialCached?.documents || []
  );
  const [loading, setLoading] = useState(() => !initialCached);

  const [showModal, setShowModal] = useState(false);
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

  function openCreate() {
    setEditingId(null);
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
    });
    setShowModal(true);
  }

  function openEdit(doc: CompanyDocumentRecord) {
    setEditingId(doc.id);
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
    });
    setShowModal(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const endpoint = editingId
        ? `/api/documents/${editingId}`
        : "/api/documents";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text: data.error || "Failed to save document.",
        });
        return;
      }
      onFeedback({ type: "success", text: data.message });
      setShowModal(false);
      invalidateCache("/api/documents");
      await loadDocs(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(doc: CompanyDocumentRecord) {
    const res = await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      onFeedback({
        type: "error",
        text: data.error || "Failed to delete document.",
      });
      return;
    }
    onFeedback({ type: "success", text: data.message });
    invalidateCache("/api/documents");
    await loadDocs(true);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            SOP &amp; Company Regulations (PP) Library
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {canManage
              ? "Create, update, or publish official SOPs and Company Regulations for all staff."
              : "View-only access. Only the HRD Manager can create, edit, or delete SOP & PP documents."}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add SOP / PP
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
              <th className="py-3 px-5">Code &amp; Type</th>
              <th className="py-3 px-4">Title</th>
              <th className="py-3 px-4">Department</th>
              <th className="py-3 px-4">Version / Date</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Loading SOP &amp; Company Regulations...
                </td>
              </tr>
            ) : docs.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  No documents added yet.
                </td>
              </tr>
            ) : (
              docs.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50/70 transition">
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          doc.doc_type === "PP"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-indigo-50 text-indigo-700"
                        }`}
                      >
                        {doc.doc_type === "PP" ? (
                          <Scale className="w-3 h-3" />
                        ) : (
                          <BookOpen className="w-3 h-3" />
                        )}
                        {doc.doc_type}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-800">
                        {doc.doc_code}
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 max-w-xs">
                    <p className="font-bold text-slate-900 text-xs truncate">
                      {doc.title}
                    </p>
                    <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                      {doc.summary}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                    {doc.department}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    <p className="font-bold">{doc.version}</p>
                    <p className="text-[11px] text-slate-400">
                      {formatDateID(doc.effective_date)}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        doc.is_published
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {doc.is_published ? "Published" : "Draft"}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    {canManage ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title="Edit Document"
                          onClick={() => openEdit(doc)}
                          className="p-1.5 rounded-lg text-indigo-600 bg-indigo-50 hover:bg-indigo-100 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete Document"
                          onClick={() => handleDelete(doc)}
                          className="p-1.5 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        HRD Manager only
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h4 className="font-bold text-slate-900 text-sm">
                {editingId ? "Edit SOP / Regulation" : "Add New SOP / Regulation"}
              </h4>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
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
                <div className="sm:col-span-1">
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
                  placeholder="e.g. Front Office VIP Guest Handling SOP"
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
                  placeholder="Brief 1-2 sentence overview of this SOP or regulation..."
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
                  placeholder="Write detailed rules, steps, or policy articles..."
                  value={form.content}
                  onChange={(e) =>
                    setForm({ ...form, content: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm leading-relaxed"
                />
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
                Publish immediately so all staff can read this document
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Document"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
