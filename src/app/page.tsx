
"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Alert, Field, inputClass, primaryButtonClass } from "@/components/ui";

export default function Home() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
      <section className="hidden lg:flex flex-col justify-between bg-linear-to-br from-blue-900 via-blue-800 to-blue-600 text-white p-12">
        <Image
          src="/eag-logo-white.png"
          alt="EAG Softwares"
          width={103}
          height={90}
          priority
        />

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
            <Image
              src="/eag-logo.png"
              alt="EAG Softwares"
              width={92}
              height={80}
              className="mx-auto"
              priority
            />
            <p className="mt-3 font-semibold text-slate-900">
              EAG Softwares HRMS
            </p>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Sign in
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Use your company email and password.
          </p>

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
                disabled={loading}
                className={`${inputClass} py-2.5`}
              />
            </Field>

            <Field label="Password" htmlFor="password">
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  required
                  disabled={loading}
                  className={`${inputClass} py-2.5 pr-11`}
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  disabled={loading}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center justify-center px-3 text-slate-500 transition hover:text-blue-800 disabled:cursor-not-allowed"
                >
                  {showPassword ? (
                    // Eye-off icon
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3 3l18 18" />
                      <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                      <path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.2-2.3 3.3" />
                      <path d="M6.2 6.2C3.9 7.7 2.7 10 2.5 12c.7 2 4.2 7 9.5 7 1.2 0 2.3-.2 3.3-.7" />
                    </svg>
                  ) : (
                    // Eye icon
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </Field>

            {error && <Alert tone="error">{error}</Alert>}

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className={`${primaryButtonClass} w-full py-2.5`}
            >
              {loading && (
                <svg
                  className="h-4 w-4 animate-spin"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
              )}
              {loading ? "Signing in..." : "Sign in"}
            </button>

            {loading && (
              <p role="status" className="text-center text-xs text-slate-500">
                Please wait while we securely sign you in.
              </p>
            )}
          </form>

          <p className="mt-8 text-center text-xs text-slate-400">
            Authorised EAG Softwares personnel only.
          </p>
        </div>
      </section>
    </main>
  );
}
