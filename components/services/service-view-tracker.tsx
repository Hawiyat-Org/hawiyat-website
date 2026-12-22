"use client"

import { useEffect } from "react"
import { track } from "@/lib/analytics"
import { metaProductParams, trackMeta } from "@/lib/meta-pixel"

interface ServiceViewTrackerProps {
  serviceId: string
  slug: string
  name: string
  category: string
  price: string
  plan?: string
}

export function ServiceViewTracker({
  serviceId,
  slug,
  name,
  category,
  price,
  plan,
}: ServiceViewTrackerProps) {
  useEffect(() => {
    track("service_page_viewed", {
      service_id: serviceId,
      slug,
      ...(plan ? { plan } : {}),
    })
    // Meta ViewContent: the ad landing signal for every service page.
    const value = Number(price.replace(/,/g, ""))
    trackMeta("ViewContent", {
      ...metaProductParams({
        id: serviceId,
        name,
        price: Number.isFinite(value) && value > 0 ? value : undefined,
      }),
      content_category: category,
    })
    // serviceId and slug change only on a real navigation to another service,
    // so a same-page re-render never re-fires the event.
  }, [serviceId, slug, name, category, price, plan])

  return null
}
