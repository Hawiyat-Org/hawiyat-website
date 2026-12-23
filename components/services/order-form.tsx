"use client"

import { useRef, useState } from "react"
import { Loader2, CheckCircle2, Building2, Wallet, CreditCard, Check } from "lucide-react"
import { SkeletonImage } from "@/components/image-with-skeleton"
import { cn } from "@/lib/utils"
import { USAGE_DASHBOARD_URL } from "@/lib/seo"
import { waLink } from "@/lib/contact"
import Link from "next/link"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { track } from "@/lib/analytics"
import { createMetaEventId, metaProductParams, setMetaUserInfo, trackMeta } from "@/lib/meta-pixel"
import { parseOrderResponse } from "@/lib/api-error"
import { toastError, toastOrderError } from "@/lib/toast-error"

interface OrderFormProps {
  service: {
    id: string
    name: string
    price: string
    priceLabel: string
    image: string
  }
  onClose: () => void
}

export function OrderForm({ service, onClose }: OrderFormProps) {
  const [formData, setFormData] = useState({
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    paymentMethod: "BARIDI_MOB",
    notes: "",
    acceptTerms: false,
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [orderId, setOrderId] = useState<string | null>(null)
  const successHeadingRef = useRef<HTMLHeadingElement>(null)

  const productPrice = Number(String(service.price).replace(/,/g, "")) || 0
  const productParams = metaProductParams({
    id: service.id,
    name: service.name,
    price: productPrice,
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.paymentMethod) {
      toastError("Please select a payment method")
      return
    }
    if (!formData.acceptTerms) {
      toastError("You must accept the terms and conditions")
      return
    }
    setIsSubmitting(true)
    const metaEventId = createMetaEventId()
    setMetaUserInfo({
      email: formData.customerEmail,
      phone: formData.customerPhone,
      fullName: formData.customerName,
    })
    trackMeta("AddPaymentInfo", {
      ...productParams,
      payment_method: formData.paymentMethod,
    })

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: service.id,
          serviceName: service.name,
          customerName: formData.customerName,
          customerEmail: formData.customerEmail,
          customerPhone: formData.customerPhone,
          preferredPayment: formData.paymentMethod,
          notes: formData.notes,
          metaEventId,
          purchaseValue: productPrice,
          eventSourceUrl: typeof window !== "undefined" ? window.location.href : undefined,
        }),
      })

      // Fire as soon as the server confirms (2xx), before parsing the body, with
      // the same event id the server sends to the Conversions API.
      if (response.ok) {
        trackMeta(
          "Purchase",
          {
            ...productParams,
            payment_method: formData.paymentMethod,
          },
          { eventID: metaEventId },
        )
      }

      const data = await parseOrderResponse<{ success: boolean; order: { id: string } }>(response)

      track("order_submitted", {
        service_id: service.id,
        payment_method: formData.paymentMethod,
      })
      setOrderId(data.order.id)
      setIsSuccess(true)
      setTimeout(() => successHeadingRef.current?.focus(), 0)
    } catch (err) {
      toastOrderError(err)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const target = e.target
    const value = target.type === "checkbox" ? (target as HTMLInputElement).checked : target.value
    setFormData((prev) => ({ ...prev, [target.name]: value }))
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90vh] w-full max-w-[calc(100vw-2rem)] sm:max-w-md gap-0 overflow-hidden rounded-lg border-border/60 bg-surface p-0 shadow-2xl sm:rounded-lg">
        <div className="max-h-[90vh] w-full overflow-y-auto scrollbar-hide p-6">
          <DialogTitle className="sr-only">{isSuccess ? "Order Submitted" : service.name}</DialogTitle>

        {isSuccess ? (
          <div role="status" aria-live="polite" className="text-center py-8">
            <CheckCircle2 className="w-16 h-16 text-ok mx-auto mb-4" />
            <h3 ref={successHeadingRef} tabIndex={-1} className="text-xl font-semibold mb-2 text-ink">Order Submitted!</h3>
            <p className="text-muted-ink text-sm mb-1">
              Thank you, {formData.customerName}. We&apos;ll contact you at {formData.customerEmail} shortly.
            </p>
            <p className="text-xs text-muted-ink mb-1">
              Payment method: {formData.paymentMethod === "CCP" ? "CCP" : formData.paymentMethod === "BARIDI_MOB" ? "Baridi Mob" : "Other"}
            </p>
            {orderId && (
              <p className="text-xs text-muted-ink mb-4">Order ID: {orderId}</p>
            )}
            <div className="flex flex-col gap-2">
              <a
                href={waLink(`Hello Hawiyat! My order ${orderId} is submitted.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[44px] px-6 py-2 rounded-lg bg-signal text-signal-text font-medium text-sm transition-colors hover:bg-signal-hover"
              >
                Chat on WhatsApp to confirm payment
              </a>
              <a
                href={USAGE_DASHBOARD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[44px] px-6 py-2 rounded-lg border border-border text-ink font-medium text-sm hover:bg-surface-dim transition-colors"
              >
                Open your usage dashboard
              </a>
              <button
                onClick={onClose}
                className="min-h-[44px] px-6 py-2 rounded-lg border border-border text-ink font-medium text-sm hover:bg-surface-dim transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-6 p-4 pr-12 rounded-lg bg-surface-dim/50 border border-border/40">
              <div className="flex items-start gap-3">
                <div className="shrink-0 w-14 h-14 rounded-lg bg-surface border border-border flex items-center justify-center overflow-hidden">
                  <SkeletonImage
                    src={service.image}
                    alt={service.name}
                    width={48}
                    height={48}
                    imgClassName="object-contain w-10 h-10"
                  />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-base text-ink">{service.name}</h3>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-xl font-bold text-ink">{Number(String(service.price).replace(/,/g, "")).toLocaleString("en-US")}</span>
                    <span className="text-sm text-muted-ink">{service.priceLabel}</span>
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="customerName" className="block text-sm font-medium text-ink mb-1">
                  Full Name <span className="text-danger">*</span>
                </label>
                <input
                  id="customerName"
                  name="customerName"
                  type="text"
                  required
                  value={formData.customerName}
                  onChange={handleChange}
                  className="w-full h-11 px-3 rounded-lg border border-border bg-surface text-ink text-sm focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal"
                  placeholder="Your name"
                />
              </div>

              <div>
                <label htmlFor="customerEmail" className="block text-sm font-medium text-ink mb-1">
                  Email <span className="text-danger">*</span>
                </label>
                <input
                  id="customerEmail"
                  name="customerEmail"
                  type="email"
                  required
                  value={formData.customerEmail}
                  onChange={handleChange}
                  className="w-full h-11 px-3 rounded-lg border border-border bg-surface text-ink text-sm focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label htmlFor="customerPhone" className="block text-sm font-medium text-ink mb-1">
                  Phone <span className="text-danger">*</span>
                </label>
                <input
                  id="customerPhone"
                  name="customerPhone"
                  type="tel"
                  required
                  value={formData.customerPhone}
                  onChange={handleChange}
                  className="w-full h-11 px-3 rounded-lg border border-border bg-surface text-ink text-sm focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal"
                  placeholder="+213 ..."
                />
              </div>

              <div>
                <label id="payment-method-label" className="block text-sm font-medium text-ink mb-2">
                  Payment Method <span className="text-danger">*</span>
                </label>
                <div role="radiogroup" aria-labelledby="payment-method-label" className="grid grid-cols-3 gap-2">
                    {[
                      { value: "CCP", label: "CCP", icon: Building2 },
                      { value: "BARIDI_MOB", label: "Baridi Mob", icon: Wallet },
                      { value: "OTHER", label: "Other", icon: CreditCard },
                    ].map((option) => {
                    const Icon = option.icon
                    const isSelected = formData.paymentMethod === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setFormData((prev) => ({ ...prev, paymentMethod: option.value }))}
                        className={cn(
                          "flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 text-sm font-medium transition-all min-h-[44px]",
                          isSelected
                            ? "border-signal bg-signal-bg text-signal-contrast"
                            : "border-border/40 bg-surface-dim/30 text-muted-ink hover:border-border hover:bg-surface-dim/50"
                        )}
                      >
                        <Icon className="w-5 h-5" />
                        <span>{option.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="notes" className="block text-sm font-medium text-ink mb-1">
                  Notes <span className="text-muted-ink">(optional)</span>
                </label>
                <textarea
                  id="notes"
                  name="notes"
                  rows={3}
                  value={formData.notes}
                  onChange={handleChange}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-ink text-sm focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal resize-none"
                  placeholder="Any additional details..."
                />
              </div>

              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-surface-dim/30 border border-border/20">
                <label htmlFor="acceptTerms" className="cursor-pointer select-none shrink-0">
                  <input
                    id="acceptTerms"
                    name="acceptTerms"
                    type="checkbox"
                    checked={formData.acceptTerms}
                    onChange={handleChange}
                    className="sr-only peer"
                    aria-labelledby="acceptTermsDescription"
                    required
                  />
                  {/* Custom checkbox */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex-shrink-0 w-[18px] h-[18px] rounded border-2 flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-signal peer-focus-visible:ring-offset-2",
                      formData.acceptTerms
                        ? "bg-signal border-signal"
                        : "border-border bg-surface"
                    )}
                  >
                    <Check
                      strokeWidth={3}
                      className={cn(
                        "w-3 h-3 text-signal-text transition-opacity",
                        formData.acceptTerms ? "opacity-100" : "opacity-0"
                      )}
                    />
                  </span>
                </label>
                <span id="acceptTermsDescription" className="text-xs text-muted-ink leading-relaxed">
                  I agree to the{" "}
                  <Link href="/terms" className="font-medium text-signal-contrast underline hover:no-underline">
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link href="/privacy" className="font-medium text-signal-contrast underline hover:no-underline">
                    Privacy Policy
                  </Link>
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !formData.acceptTerms}
                aria-describedby="acceptTermsDescription"
                className="w-full h-11 rounded-lg bg-signal text-signal-text font-medium text-sm transition-colors hover:bg-signal-hover disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  "Order now, activate in 24h"
                )}
              </button>

              <p className="text-xs text-muted-ink">
                No card needed. We&apos;ll confirm payment with you on WhatsApp, then activate your
                workspace within 24 hours.
              </p>
            </form>
          </>
        )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
