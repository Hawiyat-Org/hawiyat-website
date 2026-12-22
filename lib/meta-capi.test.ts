import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  hashedMetaUserData,
  hashMetaValue,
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
