import { jsonError } from "./api-helpers";

export interface RequestLogEntry {
  type: "api_request" | "api_error";
  method: string;
  path: string;
  status: number;
  durationMs: number;
  ts: string;
  error?: string;
}

function getPathname(request: Request): string {
  try {
    return new URL(request.url).pathname;
  } catch {
    return request.url;
  }
}

/**
 * Wraps a Next.js App Router handler with structured request/response logging
 * and a centralized unhandled-error fallback returning a 500 JSON response.
 */
export function withRequestLogging<T extends unknown[]>(
  handler: (request: Request, ...args: T) => Promise<Response>
): (request: Request, ...args: T) => Promise<Response> {
  return async (request: Request, ...args: T): Promise<Response> => {
    const start = Date.now();
    const method = request.method;
    const path = getPathname(request);

    try {
      const response = await handler(request, ...args);
      const entry: RequestLogEntry = {
        type: "api_request",
        method,
        path,
        status: response.status,
        durationMs: Date.now() - start,
        ts: new Date().toISOString(),
      };
      console.info(JSON.stringify(entry));
      return response;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const entry: RequestLogEntry = {
        type: "api_error",
        method,
        path,
        status: 500,
        durationMs: Date.now() - start,
        ts: new Date().toISOString(),
        error: message,
      };
      console.error(JSON.stringify(entry));
      return jsonError("Internal server error", 500);
    }
  };
}
