"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import {
  CONSENT_CHANGED_EVENT,
  trackMeta,
  trackMetaPageView,
} from "@/lib/meta-pixel"

/**
 * Route-aware Meta Pixel pageviews and Contact click tracking.
 *
 * App Router navigations are client-side, so the initial PageView from the
 * pixel snippet would miss every soft navigation and any visitor who accepts
 * consent mid-session. Mounted once in the root layout; renders null.
 *
 * Contact events come from one delegated click listener on WhatsApp, email,
 * and phone links, so every CTA on the site is covered (header/footer,
 * pricing, service pages, order forms) without per-link wiring.
 */
export default function MetaPixel() {
  const pathname = usePathname()

  useEffect(() => {
    if (pathname) trackMetaPageView()
  }, [pathname])

  useEffect(() => {
    const onConsentChanged = () => trackMetaPageView()
    window.addEventListener(CONSENT_CHANGED_EVENT, onConsentChanged)
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onConsentChanged)
  }, [])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const target = event.target
      if (!(target instanceof Element)) return
      const anchor = target.closest("a[href]")
      if (!(anchor instanceof HTMLAnchorElement)) return
      const href = anchor.getAttribute("href") ?? ""
      const channel =
        href.startsWith("https://wa.me/") || href.startsWith("https://api.whatsapp.com/")
          ? "whatsapp"
          : href.startsWith("mailto:")
            ? "email"
            : href.startsWith("tel:")
              ? "phone"
              : null
      if (!channel) return
      trackMeta("Contact", {
        content_name: channel,
        content_category: window.location.pathname,
      })
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [])

  return null
}
