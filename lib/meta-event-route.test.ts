import assert from "node:assert/strict"
import { after, before, describe, it, mock } from "node:test"

/**
 * Route-level tests for POST /api/meta/event, the redundant Conversions API
 * copy of browser InitiateCheckout and Contact events.
 */

const capiCalls: Array<Record<string, unknown>> = []

let POST: (request: Request) => Promise<Response>

before(async () => {
  mock.module("@/lib/meta-capi", {
    namedExports: {
      sendMetaCapiEvent: async (input: Record<string, unknown>) => {
        capiCalls.push(input)
        return true
      },
    },
  })
  ;({ POST } = (await import("@/app/api/meta/event/route")) as unknown as {
    POST: (request: Request) => Promise<Response>
  })
})

after(() => {
  capiCalls.length = 0
})

const post = (payload: unknown, ip: string) =>
  POST(
    new Request("http://localhost/api/meta/event", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": ip },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    }) as never,
  )

describe("POST /api/meta/event", () => {
  it("forwards a valid InitiateCheckout to the Conversions API", async () => {
    capiCalls.length = 0
    const response = await post(
      {
        eventName: "InitiateCheckout",
        eventId: "evt-checkout-0001",
        eventSourceUrl: "https://www.hawiyat.org/services/composer-claude-code",
        valueDzd: 6000,
        contentId: "composer-claude-code",
        contentName: "Composer with Claude Code Pro",
      },
      "198.51.100.20",
    )
    assert.equal(response.status, 202)
    assert.equal(capiCalls.length, 1)
    assert.equal(capiCalls[0].eventName, "InitiateCheckout")
    assert.equal(capiCalls[0].eventId, "evt-checkout-0001")
    assert.equal(capiCalls[0].valueDzd, 6000)
    assert.equal(capiCalls[0].clientIp, "198.51.100.20")
  })

  it("forwards a valid Contact with its channel and category", async () => {
    capiCalls.length = 0
    const response = await post(
      {
        eventName: "Contact",
        eventId: "evt-contact-0001",
        eventSourceUrl: "https://www.hawiyat.org/services/composer-claude-code",
        contentName: "whatsapp",
        contentCategory: "/services/composer-claude-code",
      },
      "198.51.100.21",
    )
    assert.equal(response.status, 202)
    assert.equal(capiCalls.length, 1)
    assert.equal(capiCalls[0].eventName, "Contact")
    assert.equal(capiCalls[0].contentName, "whatsapp")
    assert.equal(capiCalls[0].contentCategory, "/services/composer-claude-code")
  })

  it("rejects unsupported event names and malformed values", async () => {
    capiCalls.length = 0
    const badEvent = await post(
      { eventName: "Purchase", eventId: "evt-test-0001", valueDzd: 6000 },
      "198.51.100.22",
    )
    assert.equal(badEvent.status, 400)

    const badContact = await post(
      {
        eventName: "Contact",
        eventId: "evt-test-0002",
        contentName: "telegram",
      },
      "198.51.100.23",
    )
    assert.equal(badContact.status, 400)

    const badCheckout = await post(
      {
        eventName: "InitiateCheckout",
        eventId: "evt-test-0003",
        contentId: "composer-claude-code",
        contentName: "Composer",
        valueDzd: "6000",
      },
      "198.51.100.24",
    )
    assert.equal(badCheckout.status, 400)
    assert.deepEqual(capiCalls, [])
  })
})
