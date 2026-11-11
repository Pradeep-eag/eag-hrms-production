"use client";

import { useState } from "react";
import { useCurrentUser } from "@/components/CurrentUserProvider";
import { Alert, Card, DetailItem, Field, PageContainer, PageHeader, inputClass, primaryButtonClass } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { ROLE_LABELS } from "@/lib/permissions";
import { MIN_PASSWORD_LENGTH } from "@/lib/users";

const EMPTY = { currentPassword: "", newPassword: "", confirm: "" };

// Every user: see their login details and change their password
export default function AccountPage() {
  const me = useCurrentUser();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (form.newPassword !== form.confirm) return setError("The new passwords do not match.");
    try {
      setBusy(true);
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: form.currentPassword, newPassword: form.newPassword }),
      });
      setNotice("Password changed. Other devices have been signed out.");
      setForm(EMPTY);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader title="My Account" description="Your login details and password." />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Login Details">
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <DetailItem label="Name" value={me.name} />
            <DetailItem label="Email" value={me.email} />
            <DetailItem label="Role" value={ROLE_LABELS[me.role]} />
          </div>
        </Card>

        <Card title="Change Password">
          <form onSubmit={submit} className="p-5 space-y-4">
            {notice && <Alert tone="success">{notice}</Alert>}
            {error && <Alert tone="error">{error}</Alert>}
            <Field label="Current password" htmlFor="pw-current" required>
              <input id="pw-current" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set("currentPassword")} className={inputClass} required />
            </Field>
            <Field label="New password" htmlFor="pw-new" required>
              <input id="pw-new" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} value={form.newPassword} onChange={set("newPassword")} className={inputClass} required />
            </Field>
            <Field label="Confirm new password" htmlFor="pw-confirm" required>
              <input id="pw-confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} className={inputClass} required />
            </Field>
            <p className="text-xs text-slate-500">At least {MIN_PASSWORD_LENGTH} characters, with both letters and numbers.</p>
            <button type="submit" disabled={busy} className={primaryButtonClass}>{busy ? "Saving..." : "Change Password"}</button>
          </form>
        </Card>
      </div>
    </PageContainer>
  );
}
