import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatNumber(n: number | null | undefined): string {
  if (n == null) return "—"
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`
  return n.toLocaleString()
}

export function truncate(s: string, max = 80): string {
  return s.length <= max ? s : s.slice(0, max) + "…"
}

export function relativeTime(dateStr: string): string {
  try {
    const diff = Date.now() - new Date(dateStr).getTime()
    const secs = diff / 1000
    if (secs < 60)   return "just now"
    if (secs < 3600) return `${Math.floor(secs / 60)}m ago`
    if (secs < 86400)return `${Math.floor(secs / 3600)}h ago`
    if (secs < 604800)return `${Math.floor(secs / 86400)}d ago`
    return new Date(dateStr).toLocaleDateString()
  } catch {
    return dateStr
  }
}
