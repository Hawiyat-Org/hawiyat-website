import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  hashedMetaUserData,
  hashMetaValue,
  sendMetaCapiEvent,
  sendMetaPurchaseEvent,
} from "@/lib/meta-capi"

describe("Meta Conversions API user data", () => {
  it("hashes the SHA-256 of the normalized customer fields", () => {
    const data = hashedMetaUserData({
      email: " Jane.Doe@Example.com ",
      phone: "0674 57 84 94",
      fullName: "Jane Doe",
    })
    assert.deepEqual(data.em, [hashMetaValue("jane.doe@example.com")])
    assert.deepEqual(data.ph, [hashMetaValue("213674578494")])
    assert.deepEqual(data.fn, [hashMetaValue("jane")])
    assert.deepEqual(data.ln, [hashMetaValue("doe")])
  })

  it("uses standard SHA-256", () => {
    assert.equal(
      hashMetaValue("abc"),
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    )
  })

  it("omits absent fields instead of hashing empty strings", () => {
    assert.deepEqual(hashedMetaUserData({}), {})
    assert.deepEqual(hashedMetaUserData({ email: "   ", phone: "   " }), {})
  })
})

describe("Meta Conversions API Purchase payload", () => {
  it("sends a USD value with hashed user data and the shared event id", async () => {
    const previousToken = process.env.META_CAPI_ACCESS_TOKEN
    const previousTestCode = process.env.META_CAPI_TEST_EVENT_CODE
    process.env.META_CAPI_ACCESS_TOKEN = "test-token"
    delete process.env.META_CAPI_TEST_EVENT_CODE

    const originalFetch = globalThis.fetch
    const calls: Array<[string, RequestInit | undefined]> = []
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      calls.push([String(input), init])
      return new Response("{}", { status: 200 })
    }) as typeof fetch

    try {
      const ok = await sendMetaPurchaseEvent({
        eventId: "evt-test-0001",
        valueDzd: 6000,
        contentId: "composer-claude-code",
        contentName: "Composer with Claude Code",
        eventSourceUrl: "https://www.hawiyat.org/services/composer-claude-code",
        email: "Jane.Doe@Example.com",
        phone: "0674 57 84 94",
        fullName: "Jane Doe",
        clientIp: "198.51.100.1",
        userAgent: "test-agent",
        fbp: "fb.1.123",
        fbc: "fb.1.456",
      })
      assert.equal(ok, true)
      assert.equal(calls.length, 1)
      const [url, init] = calls[0]
      assert.match(url, /^https:\/\/graph\.facebook\.com\/v22\.0\/\d+\/events$/)

      const payload = JSON.parse(String(init?.body)) as {
        access_token: string
        data: Array<{
          event_name: string
          event_id: string
          event_source_url: string
          user_data: Record<string, unknown>
          custom_data: Record<string, unknown>
        }>
      }
      const event = payload.data[0]
      assert.equal(payload.access_token, "test-token")
      assert.equal(event.event_name, "Purchase")
      assert.equal(event.event_id, "evt-test-0001")
      assert.equal(event.event_source_url, "https://www.hawiyat.org/services/composer-claude-code")
      assert.equal(event.custom_data.value, 24)
      assert.equal(event.custom_data.currency, "USD")
      assert.equal(event.custom_data.content_ids instanceof Array, true)
      assert.deepEqual(event.user_data.em, [hashMetaValue("jane.doe@example.com")])
      assert.deepEqual(event.user_data.ph, [hashMetaValue("213674578494")])
      assert.equal(event.user_data.client_ip_address, "198.51.100.1")
      assert.equal(event.user_data.fbp, "fb.1.123")
      assert.equal(event.user_data.fbc, "fb.1.456")
    } finally {
      globalThis.fetch = originalFetch
      if (previousToken === undefined) delete process.env.META_CAPI_ACCESS_TOKEN
      else process.env.META_CAPI_ACCESS_TOKEN = previousToken
      if (previousTestCode === undefined) delete process.env.META_CAPI_TEST_EVENT_CODE
      else process.env.META_CAPI_TEST_EVENT_CODE = previousTestCode
    }
  })
})

describe("Meta Conversions API redundant web events", () => {
  type CapturedPayload = {
    test_event_code?: string
    data: Array<{
      event_name: string
      event_id: string
      custom_data: Record<string, unknown>
      user_data: Record<string, unknown>
    }>
  }

  async function capture(
    inputs: Array<Parameters<typeof sendMetaCapiEvent>[0]>,
  ): Promise<CapturedPayload[]> {
    const previousToken = process.env.META_CAPI_ACCESS_TOKEN
    const previousTestCode = process.env.META_CAPI_TEST_EVENT_CODE
    process.env.META_CAPI_ACCESS_TOKEN = "test-token"
    process.env.META_CAPI_TEST_EVENT_CODE = "TEST27929"

    const originalFetch = globalThis.fetch
    const payloads: CapturedPayload[] = []
    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      payloads.push(JSON.parse(String(init?.body)) as CapturedPayload)
      return new Response("{}", { status: 200 })
    }) as typeof fetch

    try {
      for (const input of inputs) assert.equal(await sendMetaCapiEvent(input), true)
      return payloads
    } finally {
      globalThis.fetch = originalFetch
      if (previousToken === undefined) delete process.env.META_CAPI_ACCESS_TOKEN
      else process.env.META_CAPI_ACCESS_TOKEN = previousToken
      if (previousTestCode === undefined) delete process.env.META_CAPI_TEST_EVENT_CODE
      else process.env.META_CAPI_TEST_EVENT_CODE = previousTestCode
    }
  }

  it("mirrors InitiateCheckout with the same event id and USD value", async () => {
    const [payload] = await capture([
      {
        eventName: "InitiateCheckout",
        eventId: "evt-checkout-0001",
        eventSourceUrl: "https://www.hawiyat.org/services/composer-claude-code",
        valueDzd: 6000,
        contentId: "composer-claude-code",
        contentName: "Composer with Claude Code Pro",
        clientIp: "198.51.100.10",
        userAgent: "test-agent",
        fbp: "fb.1.123",
      },
    ])
    const event = payload.data[0]
    assert.equal(payload.test_event_code, "TEST27929")
    assert.equal(event.event_name, "InitiateCheckout")
    assert.equal(event.event_id, "evt-checkout-0001")
    assert.deepEqual(event.custom_data, {
      currency: "USD",
      value: 24,
      content_type: "product",
      content_ids: ["composer-claude-code"],
      content_name: "Composer with Claude Code Pro",
      contents: [{ id: "composer-claude-code", quantity: 1, item_price: 24 }],
      num_items: 1,
    })
    assert.equal(event.user_data.client_ip_address, "198.51.100.10")
    assert.equal(event.user_data.fbp, "fb.1.123")
  })

  it("mirrors Contact with the channel and page category", async () => {
    const [payload] = await capture([
      {
        eventName: "Contact",
        eventId: "evt-contact-0001",
        eventSourceUrl: "https://www.hawiyat.org/services/composer-claude-code",
        contentName: "whatsapp",
        contentCategory: "/services/composer-claude-code",
        clientIp: "198.51.100.11",
        userAgent: "test-agent",
        fbp: "fb.1.123",
        fbc: "fb.1.456",
      },
    ])
    const event = payload.data[0]
    assert.equal(event.event_name, "Contact")
    assert.equal(event.event_id, "evt-contact-0001")
    assert.deepEqual(event.custom_data, {
      content_name: "whatsapp",
      content_category: "/services/composer-claude-code",
    })
    assert.equal(event.user_data.fbp, "fb.1.123")
    assert.equal(event.user_data.fbc, "fb.1.456")
  })
})
