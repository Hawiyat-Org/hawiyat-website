import {
  normalizeMetaEmail,
  normalizeMetaName,
  normalizeMetaPhone,
  toMetaUsd,
} from "@/lib/meta-match"

/**
 * Meta Pixel: the single client entry point for every pixel call.
 *
 * The standard snippet is rendered inline in app/layout.tsx so the pixel is
 * defined before hydration. The stub below mirrors the same snippet as a
 * fallback for cases where the inline head script did not run. PostHog
 * remains consent-gated through consent-banner.tsx.
 */

export const META_PIXEL_ID =
  process.env.NEXT_PUBLIC_META_PIXEL_ID || "1043227882071238"

/** Standard Meta Pixel snippet, rendered inline in the root layout HTML. */
export const META_PIXEL_SNIPPET = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window, document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init', '${META_PIXEL_ID}');fbq('track', 'PageView');`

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

function getFbq(): Fbq | null {
  if (typeof window === "undefined") return null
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

    fbq("init", META_PIXEL_ID)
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
    if (Object.keys(data).length > 0) fbq("init", META_PIXEL_ID, data)
  } catch {
    // Best-effort.
  }
}

/** Unique event id shared by the browser event and the server-side CAPI
 *  event so Meta deduplicates the pair. */
export function createMetaEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

export interface MetaServerEventInput {
  eventName: "InitiateCheckout" | "Contact"
  eventId: string
  valueDzd?: number
  contentId?: string
  contentName?: string
  contentCategory?: string
}

/**
 * Redundant Conversions API copy of a browser event. Sends the same event name
 * and id so Meta deduplicates them, using sendBeacon when available so clicks
 * that open a new tab still report. Best-effort: the browser pixel is the
 * primary signal.
 */
export function sendMetaServerEvent(input: MetaServerEventInput): void {
  if (typeof window === "undefined") return
  const body = JSON.stringify({ ...input, eventSourceUrl: window.location.href })
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon("/api/meta/event", new Blob([body], { type: "application/json" }))
    ) {
      return
    }
    void fetch("/api/meta/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch {
    // Best-effort; never let measurement break the user flow.
  }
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
