export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;

  constructor(message: string, status: number, code?: string, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: BodyInit | null;
  json?: unknown;
  onUnauthorized?: () => void;
}

export async function apiFetch<T = unknown>(
  url: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { json, headers, body, onUnauthorized, ...rest } = options;

  const resolvedHeaders = new Headers(headers);
  let resolvedBody = body;

  if (json !== undefined) {
    if (!resolvedHeaders.has("Content-Type")) {
      resolvedHeaders.set("Content-Type", "application/json");
    }
    resolvedBody = JSON.stringify(json);
  }

  const res = await fetch(url, {
    ...rest,
    headers: resolvedHeaders,
    body: resolvedBody,
  });

  const data = (await res.json().catch(() => null)) as
    | { error?: string; code?: string }
    | null;

  if (!res.ok) {
    if (res.status === 401 && onUnauthorized) {
      onUnauthorized();
    }
    const message =
      (data && typeof data.error === "string" && data.error) ||
      `Request failed (${res.status})`;
    throw new ApiError(message, res.status, data?.code, data);
  }

  return data as T;
}
