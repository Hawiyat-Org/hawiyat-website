import { NextRequest, NextResponse } from "next/server"
import { sendMetaCapiEvent, type MetaCapiEventName } from "@/lib/meta-capi"
import { checkRateLimit, getClientIP } from "@/lib/rate-limiter"
import { SITE_URL } from "@/lib/seo"

export const runtime = "nodejs"

const ALLOWED_EVENTS = new Set<MetaCapiEventName>(["InitiateCheckout", "Contact"])
const RATE_LIMIT = { maxRequests: 30, windowMs: 60 * 1000 }
const MAX_BODY_BYTES = 16 * 1024
const EVENT_ID_RE = /^[A-Za-z0-9._:-]{8,100}$/
const CONTACT_CHANNELS = new Set(["whatsapp", "email", "phone"])

const badRequest = (error: string) =>
  NextResponse.json({ success: false, error }, { status: 400 })

/**
 * Redundant Conversions API copy of browser InitiateCheckout and Contact
 * events. The browser trackMeta call shares the same eventId, so Meta
 * deduplicates the pair. Best-effort measurement endpoint: exits 202 once
 * validated even when META_CAPI_ACCESS_TOKEN is not configured.
 */
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIP(request)
    const limit = checkRateLimit(`meta-event:${ip}`, RATE_LIMIT.maxRequests, RATE_LIMIT.windowMs)
    if (!limit.allowed) {
      return NextResponse.json({ success: false, error: "rate_limited" }, { status: 429 })
    }

    const contentLength = Number(request.headers.get("content-length") ?? "0")
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return badRequest("payload_too_large")
    }

    let body: Record<string, unknown>
    try {
      const parsed = await request.json()
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return badRequest("invalid_body")
      }
      body = parsed as Record<string, unknown>
    } catch {
      return badRequest("invalid_json")
    }

    const eventName = body.eventName
    if (typeof eventName !== "string" || !ALLOWED_EVENTS.has(eventName as MetaCapiEventName)) {
      return badRequest("invalid_event")
    }

    if (typeof body.eventId !== "string" || !EVENT_ID_RE.test(body.eventId)) {
      return badRequest("invalid_event_id")
    }

    const eventSourceUrl =
      typeof body.eventSourceUrl === "string" &&
      body.eventSourceUrl.length <= 500 &&
      /^https?:\/\//.test(body.eventSourceUrl)
        ? body.eventSourceUrl
        : `${SITE_URL}/`

    const contentName =
      typeof body.contentName === "string" && body.contentName.trim()
        ? body.contentName.trim().slice(0, 200)
        : null

    let contentCategory: string | undefined
    let valueDzd: number | undefined
    let contentId: string | undefined

    if (eventName === "Contact") {
      if (!contentName || !CONTACT_CHANNELS.has(contentName)) {
        return badRequest("invalid_content_name")
      }
      if (typeof body.contentCategory === "string" && body.contentCategory.trim()) {
        contentCategory = body.contentCategory.trim().slice(0, 200)
      }
    } else {
      if (!contentName) return badRequest("missing_content_name")
      if (typeof body.contentId !== "string" || !body.contentId.trim()) {
        return badRequest("missing_content_id")
      }
      if (
        typeof body.valueDzd !== "number" ||
        !Number.isFinite(body.valueDzd) ||
        body.valueDzd <= 0 ||
        body.valueDzd > 10_000_000
      ) {
        return badRequest("invalid_value")
      }
      contentId = body.contentId.trim().slice(0, 120)
      valueDzd = body.valueDzd
    }

    await sendMetaCapiEvent({
      eventName: eventName as MetaCapiEventName,
      eventId: body.eventId,
      eventSourceUrl,
      valueDzd,
      contentId,
      contentName,
      contentCategory,
      clientIp: ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
      fbp: request.cookies?.get("_fbp")?.value,
      fbc: request.cookies?.get("_fbc")?.value,
    })

    return NextResponse.json({ success: true }, { status: 202 })
  } catch (error) {
    console.error("meta_event error:", error)
    return NextResponse.json({ success: false }, { status: 400 })
  }
}
