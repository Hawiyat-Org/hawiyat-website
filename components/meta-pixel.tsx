"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { trackMeta, trackMetaPageView } from "@/lib/meta-pixel"

/**
 * Route-aware Meta Pixel PageView and Contact click tracking.
 *
 * The pixel loads on every page visit from the first track call (the same
 * unconditional behaviour as the standard snippet), and app route changes
 * fire PageView too. Mounted once in the root layout; renders null.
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
