"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

// Loads JSON from an API route and reloads whenever `url` changes.
// `loading` is derived (the latest request has not finished yet) rather than
// stored, so no state is set synchronously inside the effect.
// The previous data stays available while a new request is in flight, which
// keeps tables from flashing empty when filters change.
export function useApiData<T>(url: string | null) {
  const [nonce, setNonce] = useState(0);
  const key = url ? `${url}#${nonce}` : null;

  const [state, setState] = useState<{ key: string | null; data?: T; error?: string }>({
    key: null,
  });

  useEffect(() => {
    if (!url || !key) return;
    let cancelled = false;

    apiFetch<T>(url).then(
      (data) => {
        if (!cancelled) setState({ key, data });
      },
      (error: unknown) => {
        if (!cancelled) {
          setState((prev) => ({
            key,
            data: prev.data,
            error: error instanceof Error ? error.message : "Something went wrong",
          }));
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, key]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  return {
    data: state.data,
    error: state.key === key ? state.error : undefined,
    loading: key !== null && state.key !== key,
    reload,
  };
}
