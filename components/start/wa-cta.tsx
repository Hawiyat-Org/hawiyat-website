"use client"

import { waLink } from "@/lib/contact"

/**
 * WhatsApp CTA. Contact clicks are reported to the Meta Pixel by the single
 * delegated listener in components/meta-pixel.tsx (any wa.me anchor), so no
 * per-link tracking belongs here.
 */
export function WhatsAppCta({
  message,
  label = "Talk to us on WhatsApp",
  variant = "primary",
  className = "",
}: {
  message: string
  label?: string
  variant?: "primary" | "quiet"
  className?: string
}) {
  const styles =
    variant === "primary"
      ? "bg-signal text-signal-text hover:bg-signal-hover"
      : "border border-border bg-surface text-ink hover:bg-surface-dim"

  return (
    <a
      href={waLink(message)}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center justify-center gap-2 rounded-md px-6 py-3 font-mono text-xs uppercase tracking-widest transition-colors ${styles} ${className}`}
    >
      {label}
    </a>
  )
}
