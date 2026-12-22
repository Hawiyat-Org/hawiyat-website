import crypto from "node:crypto"
import {
  normalizeMetaEmail,
  normalizeMetaName,
  normalizeMetaPhone,
  toMetaUsd,
} from "@/lib/meta-match"

/**
 * Server-side Meta Conversions API for the Purchase event.
 *
 * Optional: does nothing unless META_CAPI_ACCESS_TOKEN is set. Sent for every
 * completed order, so purchases from visitors whose browser pixel is blocked
 * or not loaded (including mobile visitors who never consented) are still
 * attributed. The browser Purchase, when it fires, uses the same event_id so
 * Meta deduplicates the pair. Customer fields are SHA-256 hashed here as Meta
 * requires, using the same normalization as the browser pixel
 * (lib/meta-match.ts).
 *
 * Best-effort: failures are logged and never fail the order.
 */

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "1043227882071238"
// Graph API versions are supported for about two years; override by editing
// this constant when Meta retires v22.0.
const GRAPH_VERSION = "v22.0"

export function hashMetaValue(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex")
}

export function hashedMetaUserData(input: {
  email?: string
  phone?: string
  fullName?: string
}): Record<string, string[]> {
  const userData: Record<string, string[]> = {}
  const email = input.email ? normalizeMetaEmail(input.email) : undefined
  if (email) userData.em = [hashMetaValue(email)]
  const phone = input.phone ? normalizeMetaPhone(input.phone) : undefined
  if (phone) userData.ph = [hashMetaValue(phone)]
  const name = input.fullName ? normalizeMetaName(input.fullName) : {}
  if (name.fn) userData.fn = [hashMetaValue(name.fn)]
  if (name.ln) userData.ln = [hashMetaValue(name.ln)]
  return userData
}

export interface MetaPurchaseEventInput {
  eventId: string
  /** Order value in DZD; converted to USD for the event payload. */
  valueDzd: number
  contentId: string
  contentName: string
  eventSourceUrl: string
  email?: string
  phone?: string
  fullName?: string
  clientIp?: string
  userAgent?: string
  fbp?: string
  fbc?: string
}

export async function sendMetaPurchaseEvent(
  input: MetaPurchaseEventInput,
): Promise<boolean> {
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN
  if (!accessToken) return false

  const userData: Record<string, unknown> = hashedMetaUserData(input)
  if (input.clientIp) userData.client_ip_address = input.clientIp
  if (input.userAgent) userData.client_user_agent = input.userAgent
  if (input.fbp) userData.fbp = input.fbp
  if (input.fbc) userData.fbc = input.fbc

  const valueUsd = toMetaUsd(input.valueDzd)
  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: "Purchase",
        event_time: Math.floor(Date.now() / 1000),
        event_id: input.eventId,
        event_source_url: input.eventSourceUrl,
        action_source: "website",
        user_data: userData,
        custom_data: {
          currency: "USD",
          value: valueUsd,
          content_type: "product",
          content_ids: [input.contentId],
          content_name: input.contentName,
          contents: [{ id: input.contentId, quantity: 1, item_price: valueUsd }],
          num_items: 1,
        },
      },
    ],
    access_token: accessToken,
  }
  if (process.env.META_CAPI_TEST_EVENT_CODE) {
    payload.test_event_code = process.env.META_CAPI_TEST_EVENT_CODE
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${PIXEL_ID}/events`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000),
      },
    )
    if (!response.ok) {
      console.warn(`meta_capi purchase failed status=${response.status}`)
      return false
    }
    return true
  } catch (error) {
    console.warn("meta_capi purchase failed", error)
    return false
  }
}
