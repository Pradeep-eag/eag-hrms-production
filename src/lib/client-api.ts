// Small fetch wrapper for client components. Throws an ApiError with the
// server's message and per-field errors so forms can show them.

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      // FormData bodies (file uploads) need the browser to set their own type
      ...(typeof options.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  // Session ended (expired token or deactivated account): go back to login
  if (response.status === 401 && typeof window !== "undefined") {
    // Full page load (not router.push) so all client state is dropped
    window.location.assign(new URL("/?session=expired", window.location.origin).href);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(data.message || "Something went wrong", response.status, data.errors);
  }

  return data as T;
}

export type Option = { _id: string; name: string };
