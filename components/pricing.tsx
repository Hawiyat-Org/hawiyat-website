"use client"
import { useState } from "react"
import dynamic from "next/dynamic"
import { Check, MessageCircle, Mail, ArrowRight, ExternalLink } from "lucide-react"
import { getComposerService } from "@/lib/data/services"
import { USAGE_DASHBOARD_URL } from "@/lib/seo"
import { waLink } from "@/lib/contact"
import { track } from "@/lib/analytics"
import { createMetaEventId, metaProductParams, sendMetaServerEvent, trackMeta } from "@/lib/meta-pixel"

// The order modal only renders after a plan is clicked, so its JS (form,
// SkeletonImage, dialog) is split out of the critical path.
const OrderForm = dynamic(
  () => import("@/components/services/order-form").then((m) => m.OrderForm),
  { ssr: false, loading: () => null }
)

interface OrderService {
  id: string
  name: string
  price: string
  priceLabel: string
  image: string
}

const proService = getComposerService("composer-pro")
const max5xService = getComposerService("composer-max5x")
const max20xService = getComposerService("composer-max20x")

const maxTiers: Array<{
  key: "composer-max5x" | "composer-max20x"
  label: string
  service: typeof max5xService
  capacity: string
  blurb: string
}> = [
  {
    key: "composer-max5x",
    label: "MAX 5X",
    service: max5xService,
    capacity: "5× more tasks at the same time.",
    blurb: "For startups and teams shipping every day.",
  },
  {
    key: "composer-max20x",
    label: "MAX 20X",
    service: max20xService,
    capacity: "20× more tasks at the same time, with hybrid data compliance.",
    blurb: "For agencies and teams running AI at scale.",
  },
]

const toOrderService = (s: typeof proService): OrderService => ({
  id: s.id,
  name: s.name,
  price: s.price,
  priceLabel: s.priceLabel,
  image: s.image ?? "/logo.svg",
})

export default function Pricing() {
  const [selectedService, setSelectedService] = useState<OrderService | null>(null)
  const [activeMax, setActiveMax] = useState<(typeof maxTiers)[number]["key"]>("composer-max5x")

  const activeTier = maxTiers.find((t) => t.key === activeMax)!

  const enterpriseWhatsappUrl = waLink("Hello Hawiyat, we need an Enterprise plan for our operation.")

  const selectPlan = (service: OrderService) => {
    track("pricing_plan_selected", {
      service_id: service.id,
    })
    const price = Number(String(service.price).replace(/,/g, "")) || 0
    const eventId = createMetaEventId()
    trackMeta(
      "InitiateCheckout",
      metaProductParams({
        id: service.id,
        name: service.name,
        price,
      }),
      { eventID: eventId },
    )
    sendMetaServerEvent({
      eventName: "InitiateCheckout",
      eventId,
      valueDzd: price,
      contentId: service.id,
      contentName: service.name,
    })
    setSelectedService(service)
  }

  const selectMaxTier = (tier: (typeof maxTiers)[number]) => {
    setActiveMax(tier.key)
    track("pricing_max_tier_selected", {
      service_id: tier.key,
      tier: tier.label,
    })
  }

  const enterpriseFeatures = [
    "The execution layer, tuned for your whole operation",
    "Dedicated account manager who knows your runs and your stack",
    "Priority WhatsApp support from the local team in AR, FR, and EN",
    "Custom infrastructure and capacity built around your workloads",
    "Single contract, one invoice, everything billed in DZD",
  ]

  return (
    <section id="pricing" className="pt-8 pb-10 md:pt-12 md:pb-16">
      <div className="mx-auto max-w-5xl px-6">
        <div className="mx-auto max-w-2xl space-y-4 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-ink">
            Pricing
          </p>
          <h2 className="text-4xl font-semibold text-ink lg:text-5xl">
            Plans for the execution layer
          </h2>
          <p className="text-base text-muted-ink">
            One layer, every model, and everything billed in dinars.
          </p>
          <a
            href={USAGE_DASHBOARD_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              track("outbound_cta_clicked", {
                destination: "usage_dashboard",
                source: "pricing_header",
              })
            }
            className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-muted-ink transition-colors hover:text-ink"
          >
            Open your usage dashboard
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-12 grid md:grid-cols-3">
          {/* PRO */}
          <div className="rounded-lg flex flex-col justify-between border border-border bg-surface p-6 max-md:rounded-b-none max-md:border-b-0 md:rounded-r-none md:border-r-0 lg:p-8">
            <div className="flex-1 space-y-5">
              <div>
                <div className="flex flex-col items-start gap-1">
                  <span className="rounded-md border border-border bg-surface-dim px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-muted-ink">
                    Pro
                  </span>
                  <h3 className="text-lg font-semibold text-ink">{proService.name}</h3>
                </div>
                <p className="mt-2 text-sm text-muted-ink">
                  For solo builders. Give it a task, get a checked result.
                </p>
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-4xl font-bold text-ink">
                  {Number(proService.price).toLocaleString("en-US")}
                </span>
                <span className="font-mono text-sm text-muted-ink">{proService.priceLabel}</span>
              </div>

              <ul className="space-y-3">
                {proService.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm text-muted-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>

            <button
              onClick={() => selectPlan(toOrderService(proService))}
              className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border px-6 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-dim"
            >
              Order Pro, live in 24h
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* MAX switchable */}
          <div className="relative flex flex-col justify-between rounded-lg border border-border border-t-[3px] border-t-signal bg-surface-dim p-6 shadow-lg shadow-ink/5 lg:p-8 lg:shadow-2xl lg:shadow-ink/10 lg:-translate-y-3 lg:z-10 max-md:rounded-none max-md:border-l-[3px] max-md:border-l-signal max-md:border-b-0 md:rounded-l-none md:rounded-r-none">
            <div className="flex-1">
              <span className="rounded-md bg-signal px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-signal-text">
                {activeTier.label}
              </span>
              <h3 className="mt-3 text-lg font-semibold text-ink">Hawiyat AI Composer MAX</h3>
              <p className="mt-2 text-sm text-muted-ink">{activeTier.capacity}</p>
              <p className="mt-1 text-sm text-muted-ink">{activeTier.blurb}</p>

              <div className="mt-4 flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface-dim p-1 self-start w-fit">
                {maxTiers.map((tier) => (
                  <button
                    key={tier.key}
                    onClick={() => selectMaxTier(tier)}
                    className={`flex min-h-[44px] items-center rounded-md px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                      activeMax === tier.key
                        ? "bg-signal text-signal-text"
                        : "text-muted-ink hover:text-ink"
                    }`}
                    aria-pressed={activeMax === tier.key}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>

              <div className="mt-5 flex items-baseline gap-1.5">
                <span className="font-mono text-4xl font-bold text-ink">
                  {Number(activeTier.service.price).toLocaleString("en-US")}
                </span>
                <span className="font-mono text-sm text-muted-ink">
                  {activeTier.service.priceLabel}
                </span>
              </div>

              <ul className="mt-5 space-y-3">
                {activeTier.service.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm text-muted-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>

            <button
              onClick={() => selectPlan(toOrderService(activeTier.service))}
              className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-signal px-6 py-3.5 text-sm font-semibold text-signal-text transition-colors hover:bg-signal-hover"
            >
              Order MAX, live in 24h
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* ENTERPRISE */}
          <div className="rounded-lg flex flex-col justify-between border-2 border-ink bg-surface p-6 max-md:rounded-t-none max-md:border-t-0 md:rounded-l-none md:border-l-0 lg:p-8">
            <div className="flex-1 space-y-5">
              <div>
                <div className="flex flex-col items-start gap-1">
                  <span className="rounded-md bg-signal px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-signal-text">
                    Enterprise
                  </span>
                  <h3 className="text-lg font-semibold text-ink">Enterprise</h3>
                </div>
                <p className="mt-2 text-sm text-muted-ink">
                  The execution layer, sized for your entire operation. Custom infrastructure,
                  capacity, and support.
                </p>
              </div>

              <ul className="space-y-3">
                {enterpriseFeatures.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm text-muted-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 space-y-3">
              <a
                href={enterpriseWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  track("outbound_cta_clicked", {
                    destination: "whatsapp",
                    source: "pricing_enterprise",
                    plan: "enterprise",
                  })
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-signal px-6 py-3.5 text-sm font-semibold text-signal-text transition-colors hover:bg-signal-hover"
              >
                Book an Enterprise plan
                <MessageCircle className="h-4 w-4" />
              </a>
              <a
                href="mailto:contact@hawiyat.org"
                onClick={() =>
                  track("outbound_cta_clicked", {
                    destination: "email",
                    source: "pricing_enterprise",
                    plan: "enterprise",
                  })
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border px-6 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-dim"
              >
                Email us instead
                <Mail className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {selectedService && (
        <OrderForm service={selectedService} onClose={() => setSelectedService(null)} />
      )}
    </section>
  )
}
