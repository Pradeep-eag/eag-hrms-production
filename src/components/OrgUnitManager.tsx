"use client";

import { useState } from "react";
import { useCan } from "@/components/CurrentUserProvider";
import type { Permission } from "@/lib/permissions";
import { ApiError, apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";
import {
  Alert,
  Card,
  Field,
  PageContainer,
  PageHeader,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";

type OrgUnit = {
  _id: string;
  name: string;
  description?: string;
  isActive: boolean;
  employeeCount: number;
};

type Props = {
  title: string; // "Departments"
  singular: string; // "Department"
  endpoint: string; // "/api/departments"
  description: string;
  examples: string;
  managePermission: Permission; // without it the page is read-only
};

// Create / edit / deactivate screen shared by Departments and Designations.
export default function OrgUnitManager({ title, singular, endpoint, description, examples, managePermission }: Props) {
  const canManage = useCan()(managePermission);
  const { data, error: loadError, loading, reload } = useApiData<{ items: OrgUnit[] }>(endpoint);
  const items = data?.items ?? [];

  const [actionError, setError] = useState("");
  const [notice, setNotice] = useState("");
  const error = actionError || loadError || "";

  // Form is used for both create (editingId = null) and edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  function resetForm() {
    setEditingId(null);
    setName("");
    setDesc("");
    setFieldErrors({});
  }

  function startEdit(item: OrgUnit) {
    setEditingId(item._id);
    setName(item.name);
    setDesc(item.description ?? "");
    setFieldErrors({});
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    setFieldErrors({});

    try {
      await apiFetch(editingId ? `${endpoint}/${editingId}` : endpoint, {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify({ name, description: desc }),
      });
      setNotice(editingId ? `${singular} updated.` : `${singular} created.`);
      resetForm();
      reload();
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
        if (!Object.keys(err.fieldErrors).length) setError(err.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: OrgUnit) {
    if (item.isActive && item.employeeCount > 0) {
      const ok = window.confirm(
        `${item.employeeCount} employee(s) are still assigned to "${item.name}". ` +
          `They keep it, but it can no longer be chosen for new assignments. Deactivate?`
      );
      if (!ok) return;
    }

    try {
      setError("");
      setNotice("");
      await apiFetch(`${endpoint}/${item._id}`, {
        method: "PUT",
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      setNotice(`"${item.name}" ${item.isActive ? "deactivated" : "reactivated"}.`);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update.");
    }
  }

  return (
    <PageContainer>
      <PageHeader title={title} description={description} />

      <div className="space-y-4 mb-6">
        {error && <Alert tone="error">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Create / edit form */}
        {canManage && (
        <Card title={editingId ? `Edit ${singular}` : `Add ${singular}`}>
          <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
            <Field label="Name" htmlFor="org-name" required error={fieldErrors.name}>
              <input
                id="org-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={examples}
                className={inputClass}
              />
            </Field>

            <Field label="Description" htmlFor="org-description" error={fieldErrors.description}>
              <textarea
                id="org-description"
                rows={3}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                className={inputClass}
              />
            </Field>

            <div className="flex gap-3">
              <button type="submit" disabled={saving} className={primaryButtonClass}>
                {saving ? "Saving..." : editingId ? "Save Changes" : `Add ${singular}`}
              </button>
              {editingId && (
                <button type="button" onClick={resetForm} className={secondaryButtonClass}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </Card>
        )}

        {/* List */}
        <Card title={`All ${title}`} className={canManage ? "lg:col-span-2" : "lg:col-span-3"}>
          {loading && items.length === 0 ? (
            <p className="p-6 text-slate-500">Loading...</p>
          ) : items.length === 0 ? (
            <p className="p-6 text-slate-500">No {title.toLowerCase()} yet. {canManage && "Add the first one."}</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {items.map((item) => (
                <li key={item._id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={`font-semibold ${item.isActive ? "text-slate-900" : "text-slate-400 line-through"}`}>
                        {item.name}
                      </p>
                      {!item.isActive && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">
                          Inactive
                        </span>
                      )}
                    </div>
                    {item.description && <p className="text-sm text-slate-500">{item.description}</p>}
                    <p className="text-xs text-slate-400 mt-1">
                      {item.employeeCount} current employee{item.employeeCount === 1 ? "" : "s"}
                    </p>
                  </div>

                  {canManage && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => startEdit(item)} className={secondaryButtonClass}>
                      Edit
                    </button>
                    <button type="button" onClick={() => toggleActive(item)} className={secondaryButtonClass}>
                      {item.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </PageContainer>
  );
}
