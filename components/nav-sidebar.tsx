"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard, Search, Network, GitBranch, BookOpen,
  Shield, BarChart3, Settings, ChevronLeft, ChevronRight,
  Database, Keyboard, Users, Moon, Sun,
} from "lucide-react"
import { useState } from "react"
import { APP_TITLE, APP_SUBTITLE, NAV_ITEMS } from "@/lib/constants"
import { useTheme } from "@/components/theme-provider"

const ICON_MAP: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  LayoutDashboard, Search, Network, GitBranch, BookOpen,
  Shield, BarChart3, Settings, Users,
}

function SnowflakeLogo({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 2v20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M3.34 7l17.32 10M3.34 7l1.73 3.46M3.34 7l4.33-.5M20.66 17l-1.73-3.46M20.66 17l-4.33.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M3.34 17l17.32-10M3.34 17l4.33.5M3.34 17l1.73-3.46M20.66 7l-4.33-.5M20.66 7l-1.73 3.46" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

interface NavSidebarProps {
  pendingApprovals?: number
  schema?: string
}

export function NavSidebar({ pendingApprovals = 0, schema }: NavSidebarProps) {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <aside
      className="flex flex-col shrink-0 border-r transition-all duration-300"
      style={{
        width: collapsed ? 64 : 240,
        background: "var(--brand-nav-bg)",
        borderColor: "var(--border)",
        minHeight: "100vh",
        position: "sticky",
        top: 0,
        height: "100vh",
        overflow: "hidden",
      }}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b" style={{ borderColor: "var(--border-subtle)" }}>
        <div
          className="shrink-0 flex items-center justify-center rounded-lg"
          style={{
            width: 32, height: 32,
            background: "linear-gradient(135deg, #29B5E8, #0D9DD9)",
            boxShadow: "0 2px 8px rgba(41,181,232,0.3)",
          }}
        >
          <SnowflakeLogo size={18} />
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <div className="font-bold text-sm tracking-wide" style={{ color: "var(--brand-accent)" }}>
              {APP_TITLE}
            </div>
            <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>
              {APP_SUBTITLE}
            </div>
          </div>
        )}
      </div>

      {/* Schema badge */}
      {!collapsed && schema && (
        <div className="px-4 pt-3 pb-1">
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-md text-xs font-mono truncate"
            style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--muted-foreground)" }}
          >
            <Database size={11} className="shrink-0" />
            <span className="truncate">{schema}</span>
          </div>
        </div>
      )}

      {/* Nav items */}
      <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = ICON_MAP[item.icon]
          const isActive = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
          const hasBadge = item.href === "/glossary" && pendingApprovals > 0

          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all duration-150 relative group"
              style={{
                color: isActive ? "var(--foreground)" : "var(--muted-foreground)",
                background: isActive ? "rgba(56,139,253,0.08)" : "transparent",
                borderLeft: isActive ? "3px solid var(--brand-primary)" : "3px solid transparent",
              }}
            >
              {Icon && (
                <Icon
                  size={16}
                  className="shrink-0 transition-colors"
                  style={{ color: isActive ? "var(--brand-primary)" : undefined }}
                />
              )}
              {!collapsed && (
                <span className="truncate">{item.label}</span>
              )}
              {!collapsed && hasBadge && (
                <span
                  className="ml-auto shrink-0 text-xs font-bold rounded-full w-4 h-4 flex items-center justify-center"
                  style={{ background: "var(--warning)", color: "#000", fontSize: 10 }}
                >
                  {pendingApprovals > 9 ? "9+" : pendingApprovals}
                </span>
              )}
              {/* Tooltip when collapsed */}
              {collapsed && (
                <div
                  className="absolute left-full ml-2 px-2 py-1 rounded text-xs whitespace-nowrap pointer-events-none z-50 opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)" }}
                >
                  {item.label}
                </div>
              )}
            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="px-2 pb-4 pt-2 border-t space-y-1" style={{ borderColor: "var(--border-subtle)" }}>
        {/* Theme toggle */}
        <button
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs transition-all"
          style={{ color: "var(--muted-foreground)", background: "transparent" }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "var(--surface-hover)"; e.currentTarget.style.color = "var(--foreground)" }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--muted-foreground)" }}
        >
          {resolvedTheme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
          {!collapsed && <span>{resolvedTheme === "dark" ? "Light Mode" : "Dark Mode"}</span>}
        </button>

        {!collapsed && (
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-md text-xs"
            style={{ color: "var(--dim-foreground)" }}
          >
            <Keyboard size={12} />
            <span>⌘K to search</span>
          </div>
        )}

        {/* Snowflake branding */}
        {!collapsed && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-md" style={{ color: "var(--dim-foreground)" }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path d="M12 2v20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M3.34 7l17.32 10M3.34 7l1.73 3.46M3.34 7l4.33-.5M20.66 17l-1.73-3.46M20.66 17l-4.33.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M3.34 17l17.32-10M3.34 17l4.33.5M3.34 17l1.73-3.46M20.66 7l-4.33-.5M20.66 7l-1.73 3.46" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span style={{ fontSize: 10 }}>Built on Snowflake</span>
          </div>
        )}

        <button
          onClick={() => setCollapsed(!collapsed)}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md text-xs transition-all"
          style={{ color: "var(--dim-foreground)", background: "transparent" }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "var(--surface-hover)"
            e.currentTarget.style.color = "var(--muted-foreground)"
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "transparent"
            e.currentTarget.style.color = "var(--dim-foreground)"
          }}
        >
          {collapsed ? <ChevronRight size={14} /> : <><ChevronLeft size={14} /><span>Collapse</span></>}
        </button>
      </div>
    </aside>
  )
}
