"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Field, inputClass, primaryButtonClass } from "@/components/ui";

export default function Home() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      });

      // A crashed server can send an empty or HTML body, so don't assume JSON
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          data.message ||
            `The server could not process the login (error ${response.status}). Check the terminal running the app.`
        );
        return;
      }

      // Login successful: return to the page the user originally asked for.
      // Only internal dashboard paths are accepted, to avoid open redirects.
      const next = new URLSearchParams(window.location.search).get("next");
      const target =
        next && next.startsWith("/dashboard") && !next.startsWith("//")
          ? next
          : "/dashboard";

      router.replace(target);
      router.refresh();
    } catch (error) {
      console.error(error);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen grid lg:grid-cols-[1.1fr_1fr] bg-white">
      {/* Brand panel */}
      <section className="hidden lg:flex flex-col justify-between bg-[#0f2547] text-white p-12">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-md bg-white text-[#0f2547] flex items-center justify-center font-bold tracking-tight">
            EAG
          </span>
          <span className="text-lg font-semibold">EAG Softwares</span>
        </div>

        <div className="max-w-md">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">
            Human Resource Management System
          </h1>
          <p className="mt-4 text-slate-300 leading-relaxed">
            Employee records, attendance, leave and company information in one secure place.
          </p>
        </div>

        <p className="text-xs text-slate-400">
          © {new Date().getFullYear()} EAG Softwares. All rights reserved.
        </p>
      </section>

      {/* Sign-in form */}
      <section className="flex items-center justify-center px-6 py-12 bg-[#f4f6f9] lg:bg-white">
        <div className="w-full max-w-sm">
          <div className="lg:hidden mb-8 text-center">
            <span className="inline-flex w-12 h-12 rounded-md bg-[#0f2547] text-white items-center justify-center font-bold">
              EAG
            </span>
            <p className="mt-3 font-semibold text-slate-900">EAG Softwares HRMS</p>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use your company email and password.</p>

          <form onSubmit={handleLogin} className="mt-8 space-y-5">
            <Field label="Email address" htmlFor="email">
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@eagsoftwares.com"
                required
                className={`${inputClass} py-2.5`}
              />
            </Field>

            <Field label="Password" htmlFor="password">
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                required
                className={`${inputClass} py-2.5`}
              />
            </Field>

            {error && <Alert tone="error">{error}</Alert>}

            <button type="submit" disabled={loading} className={`${primaryButtonClass} w-full py-2.5`}>
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="mt-8 text-center text-xs text-slate-400">
            Authorised EAG Softwares personnel only.
          </p>
        </div>
      </section>
    </main>
  );
}
