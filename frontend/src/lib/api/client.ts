import { recordFailedCall } from "./failed-calls"

const BASE = "/api"

export class ApiError extends Error {
  status: number
  messageKey: string
  /** Set on a duplicate-name 409: the id of the food that already exists. */
  existingId?: number
  /** Interpolation values of the message, e.g. `{ host }` of an import error. */
  params?: Record<string, string>

  constructor(
    status: number,
    messageKey: string,
    existingId?: number,
    params?: Record<string, string>
  ) {
    super(messageKey)
    this.name = "ApiError"
    this.status = status
    this.messageKey = messageKey
    this.existingId = existingId
    this.params = params
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    })
  } catch (err) {
    // An abort is the caller's own doing; anything else is the network.
    if (err instanceof DOMException && err.name === "AbortError") throw err
    recordFailedCall({
      method: init?.method,
      path,
      status: 0,
      messageKey: "error.network",
    })
    throw new ApiError(0, "error.network")
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({
      message_key: "error.server",
      status: res.status,
    }))
    recordFailedCall({
      method: init?.method,
      path,
      status: res.status,
      messageKey: body.message_key ?? "error.server",
      requestId: res.headers.get("X-Request-Id"),
    })
    throw new ApiError(
      body.status,
      body.message_key,
      body.existing_id,
      body.params
    )
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

/** An error the server found after it had already sent status 200 to keep a
 *  slow answer alive. */
interface LateError {
  status: number
  message_key: string
  params?: Record<string, string>
}

/** `apiFetch` for a route the server keeps alive: its error can arrive in the
 *  body of a 200. */
export async function apiFetchKeptAlive<T extends object>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await apiFetch<T | LateError>(path, init)
  if ("message_key" in res)
    throw new ApiError(res.status, res.message_key, undefined, res.params)
  return res
}
