"use client";

import { useState } from "react";
import { useCan, useCurrentUser } from "@/components/CurrentUserProvider";
import {
  Alert,
  Field,
  dangerButtonClass,
  formatDate,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { DOCUMENT_CATEGORIES, MAX_DOCUMENT_BYTES, MAX_DOCUMENT_MB } from "@/lib/document-categories";
import { useApiData } from "@/lib/use-api-data";

type DocumentRow = {
  _id: string;
  fileName: string;
  size: number;
  uploadedAt: string;
  category: string;
};

// The "Documents" tab of an employee profile. The server enforces who may see
// or change what; the checks here only decide which buttons to show.
export default function DocumentsPanel({ employeeId }: { employeeId: string }) {
  const can = useCan();
  const currentUser = useCurrentUser();
  const isOwn = currentUser.employeeId === employeeId;
  const canRead = can("document.read.all") || (can("document.read.self") && isOwn);
  const canUpload = can("document.manage") || (can("document.upload.self") && isOwn);
  const canDelete = can("document.manage");

  const { data, error: loadError, loading, reload } = useApiData<{ documents: DocumentRow[] }>(
    canRead ? `/api/employees/${employeeId}/documents` : null
  );

  const [category, setCategory] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (!canRead) {
    return (
      <p className="text-sm text-slate-500">
        Documents are only visible to HR and the employee themselves.
      </p>
    );
  }

  async function handleUpload(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!file || !category) return setError("Choose a document type and a file.");
    if (file.size > MAX_DOCUMENT_BYTES) return setError(`File must be ${MAX_DOCUMENT_MB} MB or smaller.`);

    const body = new FormData();
    body.append("file", file);
    body.append("category", category);

    try {
      setBusy(true);
      await apiFetch(`/api/employees/${employeeId}/documents`, { method: "POST", body });
      setNotice("Document uploaded.");
      setFile(null);
      setCategory("");
      setFileInputKey((k) => k + 1); // clears the file input
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload document.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(doc: DocumentRow) {
    if (!window.confirm(`Delete "${doc.fileName}"? This cannot be undone.`)) return;
    setError("");
    setNotice("");
    try {
      setBusy(true);
      await apiFetch(`/api/documents/${doc._id}`, { method: "DELETE" });
      setNotice("Document deleted.");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete document.");
    } finally {
      setBusy(false);
    }
  }

  const documents = data?.documents ?? [];
  const shownError = error || loadError;

  return (
    <div className="space-y-6">
      {notice && <Alert tone="success">{notice}</Alert>}
      {shownError && <Alert tone="error">{shownError}</Alert>}

      {canUpload && (
        <form onSubmit={handleUpload} className="grid grid-cols-1 md:grid-cols-[1fr_1.5fr_auto] gap-4 items-end">
          <Field label="Document type" htmlFor="doc-category" required>
            <select
              id="doc-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputClass}
            >
              <option value="">Select type</option>
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`File (PDF, JPG or PNG, max ${MAX_DOCUMENT_MB} MB)`} htmlFor="doc-file" required>
            <input
              key={fileInputKey}
              id="doc-file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className={inputClass}
            />
          </Field>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Working..." : "Upload"}
          </button>
        </form>
      )}

      {loading && documents.length === 0 ? (
        <p className="text-sm text-slate-500">Loading documents...</p>
      ) : documents.length === 0 ? (
        <p className="text-sm text-slate-500">No documents uploaded yet.</p>
      ) : (
        <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
          {documents.map((doc) => (
            <li key={doc._id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-medium text-slate-900 break-words">{doc.fileName}</p>
                <p className="text-sm text-slate-500">
                  {doc.category} · {(doc.size / 1024).toFixed(0)} KB · {formatDate(doc.uploadedAt)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={`/api/documents/${doc._id}`} target="_blank" rel="noopener" className={secondaryButtonClass}>
                  View
                </a>
                <a href={`/api/documents/${doc._id}?download=1`} className={secondaryButtonClass}>
                  Download
                </a>
                {canDelete && (
                  <button type="button" onClick={() => handleDelete(doc)} disabled={busy} className={dangerButtonClass}>
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
