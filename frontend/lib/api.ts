export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function apiResponse(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
  });
  if (response.ok) return response;

  const payload = await response.json().catch(() => null);
  const detail: unknown = payload?.detail;
  if (typeof detail === "string") throw new ApiError(response.status, detail);
  if (response.status === 422 && Array.isArray(detail)) {
    const messages = [...new Set(detail.map(({ loc, msg }) => {
      const field = loc.filter((part: string, index: number) => index > 0 && !["JobCreate", "PastedJobRequest"].includes(part)).join(".");
      return `${field} · ${msg}`;
    }))];
    throw new ApiError(422, messages.join(". "));
  }
  throw new ApiError(response.status, `Request failed (HTTP ${response.status}).`);
}

export async function request<T>(path: string, body?: object): Promise<T> {
  const response = await apiResponse(path, body ? {
    headers: { "Content-Type": "application/json" }, method: "POST", body: JSON.stringify(body),
  } : undefined);
  return response.json() as Promise<T>;
}

export async function uploadFile<T>(path: string, file: File): Promise<T> {
  const response = await apiResponse(path, {
    method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" },
  });
  return response.json() as Promise<T>;
}

export async function deleteRecord(path: string): Promise<void> {
  await apiResponse(path, { method: "DELETE" });
}

export async function optional<T>(path: string): Promise<T | null> {
  try {
    return await request<T>(path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function message(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Could not reach FastAPI. Check that the backend is running and try again.";
}

export function jobPath(id: string) {
  return `/jobs/${encodeURIComponent(id)}`;
}

export function label(value: string) {
  return value.replaceAll("_", " ").replace(/^./, (initial) => initial.toUpperCase());
}

export function jobDate(value: string) {
  const date = new Date(value);
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}
