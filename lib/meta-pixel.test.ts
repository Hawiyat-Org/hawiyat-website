import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { createMetaEventId, metaProductParams } from "@/lib/meta-pixel"

describe("Meta product params", () => {
  it("reports DZD plan prices in USD for Meta", () => {
    assert.deepEqual(
      metaProductParams({ id: "composer-pro", name: "Composer Pro", price: 6000 }),
      {
        content_type: "product",
        content_ids: ["composer-pro"],
        content_name: "Composer Pro",
        num_items: 1,
        value: 24,
        currency: "USD",
        contents: [{ id: "composer-pro", quantity: 1, item_price: 24 }],
      },
    )
  })

  it("leaves value out when there is no price", () => {
    const params = metaProductParams({ id: "hawiyat-cloud", name: "Hawiyat Cloud" })
    assert.equal("value" in params, false)
    assert.equal("currency" in params, false)
  })

  it("generates unique event ids", () => {
    const first = createMetaEventId()
    const second = createMetaEventId()
    assert.ok(first.length >= 8)
    assert.notEqual(first, second)
  })
})
