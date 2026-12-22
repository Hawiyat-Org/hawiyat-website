import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  normalizeMetaEmail,
  normalizeMetaName,
  normalizeMetaPhone,
  toMetaUsd,
} from "@/lib/meta-match"

describe("Meta advanced matching normalization", () => {
  it("converts DZD plan prices to reported USD values", () => {
    assert.equal(toMetaUsd(6000), 24)
    assert.equal(toMetaUsd(15000), 60)
    assert.equal(toMetaUsd(30000), 120)
    assert.equal(toMetaUsd(5000), 20)
  })

  it("lowercases and trims the email", () => {
    assert.equal(normalizeMetaEmail("  Jane.Doe@Example.COM "), "jane.doe@example.com")
    assert.equal(normalizeMetaEmail("   "), undefined)
  })

  it("turns local Algerian numbers into country-coded digits", () => {
    assert.equal(normalizeMetaPhone("+213 674 578 494"), "213674578494")
    assert.equal(normalizeMetaPhone("0674 57 84 94"), "213674578494")
    assert.equal(normalizeMetaPhone("00213 674 578 494"), "213674578494")
    assert.equal(normalizeMetaPhone(""), undefined)
  })

  it("splits the first and last name", () => {
    assert.deepEqual(normalizeMetaName("Jane Doe"), { fn: "jane", ln: "doe" })
    assert.deepEqual(normalizeMetaName("Cher"), { fn: "cher" })
    assert.deepEqual(normalizeMetaName("   "), {})
  })
})
