"use client"

import { useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import { createMetaEventId, sendMetaServerEvent, trackMeta, trackMetaPageView } from "@/lib/meta-pixel"

/**
 * Route-change Meta Pixel PageViews and delegated Contact click tracking.
 *
 * The standard snippet in app/layout.tsx initialises the pixel and fires the
 * initial PageView directly from the server-rendered HTML. This component
 * fires PageView on App Router soft navigations and falls back to an initial
 * PageView only if the inline snippet did not define window.fbq.
 *
 * Mounted once in the root layout; renders null.
 */
export default function MetaPixel() {
  const pathname = usePathname()
  const lastPathname = useRef<string | null>(null)

  useEffect(() => {
    if (!pathname) return
    const previous = lastPathname.current
    lastPathname.current = pathname
    if (previous === null) {
      if (!("fbq" in window)) trackMetaPageView()
      return
    }
    if (previous !== pathname) trackMetaPageView()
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
      const eventId = createMetaEventId()
      trackMeta(
        "Contact",
        {
          content_name: channel,
          content_category: window.location.pathname,
        },
        { eventID: eventId },
      )
      sendMetaServerEvent({
        eventName: "Contact",
        eventId,
        contentName: channel,
        contentCategory: window.location.pathname,
      })
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [])

  return null
}
