import {
  normalizeMetaEmail,
  normalizeMetaName,
  normalizeMetaPhone,
  toMetaUsd,
} from "@/lib/meta-match"

/**
 * Meta Pixel: the single client entry point for every pixel call.
 *
 * The pixel script is only injected after consent (localStorage
 * "hawiyat-consent" === "granted", written by consent-banner.tsx). Every
 * helper re-checks consent at call time, so declining or withdrawing stops
 * all events immediately and fbevents.js is never requested.
 *
 * The stub below mirrors the official snippet (queue + async script load) so
 * events fired before fbevents.js executes are queued instead of lost.
 */

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "1043227882071238"
const CONSENT_KEY = "hawiyat-consent"
export const CONSENT_CHANGED_EVENT = "hawiyat:consent-changed"

export type MetaStandardEvent =
  | "PageView"
  | "ViewContent"
  | "InitiateCheckout"
  | "AddPaymentInfo"
  | "Purchase"
  | "Contact"

type FbqCommand = (...args: unknown[]) => void

type Fbq = FbqCommand & {
  callMethod?: FbqCommand
  queue: unknown[][]
  push: FbqCommand
  loaded: boolean
  version: string
}

type MetaWindow = Window & { fbq?: Fbq; _fbq?: Fbq }

export function hasMetaConsent(): boolean {
  if (typeof window === "undefined") return false
  try {
    return window.localStorage.getItem(CONSENT_KEY) === "granted"
  } catch {
    return false
  }
}

function getFbq(): Fbq | null {
  if (!hasMetaConsent()) return null
  const w = window as MetaWindow
  if (!w.fbq) {
    const fbq = ((...args: unknown[]) => {
      if (fbq.callMethod) fbq.callMethod(...args)
      else fbq.queue.push(args)
    }) as Fbq
    fbq.queue = []
    fbq.push = fbq
    fbq.loaded = true
    fbq.version = "2.0"
    w.fbq = fbq
    if (!w._fbq) w._fbq = fbq

    const script = document.createElement("script")
    script.async = true
    script.src = "https://connect.facebook.net/en_US/fbevents.js"
    const firstScript = document.getElementsByTagName("script")[0]
    if (firstScript?.parentNode) firstScript.parentNode.insertBefore(script, firstScript)
    else document.head.appendChild(script)

    fbq("init", PIXEL_ID)
  }
  return w.fbq
}

export function trackMeta(
  event: MetaStandardEvent,
  params?: Record<string, unknown>,
  options?: { eventID?: string },
): void {
  try {
    const fbq = getFbq()
    if (!fbq) return
    if (options?.eventID) fbq("track", event, params ?? {}, { eventID: options.eventID })
    else if (params) fbq("track", event, params)
    else fbq("track", event)
  } catch {
    // Analytics is best-effort; never let it break a user flow.
  }
}

export function trackMetaPageView(): void {
  trackMeta("PageView")
}

/**
 * Advanced Matching: hand Meta the customer's raw normalized identifiers so
 * the browser pixel can hash them and match the event to a Facebook user. Do
 * not pre-hash here; the browser pixel hashes them itself.
 */
export function setMetaUserInfo(user: {
  email?: string
  phone?: string
  fullName?: string
}): void {
  try {
    const fbq = getFbq()
    if (!fbq) return
    const data: Record<string, string> = {}
    const email = user.email ? normalizeMetaEmail(user.email) : undefined
    if (email) data.em = email
    const phone = user.phone ? normalizeMetaPhone(user.phone) : undefined
    if (phone) data.ph = phone
    const name = user.fullName ? normalizeMetaName(user.fullName) : {}
    if (name.fn) data.fn = name.fn
    if (name.ln) data.ln = name.ln
    if (Object.keys(data).length > 0) fbq("init", PIXEL_ID, data)
  } catch {
    // Best-effort.
  }
}

/** Unique event id shared by the browser Purchase and the server-side CAPI
 *  Purchase so Meta deduplicates the pair. */
export function createMetaEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

/**
 * Standard product params for checkout/purchase events. `price` is the DZD
 * price shown on the site; value and item_price are reported in USD (see
 * toMetaUsd) to match the ad account's currency.
 */
export function metaProductParams(input: {
  id: string
  name: string
  price?: number
  quantity?: number
}): Record<string, unknown> {
  const quantity = input.quantity ?? 1
  const price = input.price && input.price > 0 ? input.price : undefined
  return {
    content_type: "product",
    content_ids: [input.id],
    content_name: input.name,
    num_items: quantity,
    ...(price
      ? {
          value: toMetaUsd(price * quantity),
          currency: "USD",
          contents: [{ id: input.id, quantity, item_price: toMetaUsd(price) }],
        }
      : {}),
  }
}

/** Expire Meta's first-party cookies when consent is denied or withdrawn. */
export function clearMetaCookies(): void {
  if (typeof document === "undefined") return
  try {
    for (const name of ["_fbp", "_fbc"]) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
    }
  } catch {
    // Best-effort.
  }
}
