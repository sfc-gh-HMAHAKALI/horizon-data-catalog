"use client"

import { motion } from "framer-motion"
import Link from "next/link"
import {
  Database, CheckCircle2, BookOpen, AlertTriangle,
  Users, BarChart3, ArrowRight, Layers, TrendingUp,
} from "lucide-react"
import { formatNumber } from "@/lib/utils"
import { useEffect, useState } from "react"

interface OverviewClientProps {
  tableCount: number
  certifiedCount: number
  ownedCount: number
  pendingApprovals: number
  domainsCount: number
  needsAttention: { tableName: string; db: string; schema: string }[]
}

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(0)
  useEffect(() => {
    const dur = 800
    const start = Date.now()
    const tick = () => {
      const p = Math.min((Date.now() - start) / dur, 1)
      const eased = 1 - Math.pow(1 - p, 3)
      setDisplay(Math.round(eased * value))
      if (p < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, [value])
  return <>{formatNumber(display)}</>
}

const KPIS = [
  { key: "tableCount",      label: "Registered Assets",  icon: Database,    color: "#29B5E8", desc: "Tables in catalog" },
  { key: "certifiedCount",  label: "Certified",          icon: CheckCircle2, color: "#22C55E", desc: "Production-ready" },
  { key: "ownedCount",      label: "Owned",              icon: Users,       color: "#A78BFA", desc: "With named owner" },
  { key: "pendingApprovals",label: "Pending Approval",   icon: BookOpen,    color: "#F59E0B", desc: "Glossary review" },
  { key: "domainsCount",    label: "Data Domains",       icon: Layers,      color: "#F472B6", desc: "Configured domains" },
]

const QUICK_LINKS = [
  { href: "/discovery",  label: "Browse Assets",       icon: BarChart3,   desc: "Search tables by domain, owner, or keyword" },
  { href: "/lineage",    label: "Trace Lineage",        icon: TrendingUp,  desc: "Follow data from source systems to BI" },
  { href: "/glossary",   label: "Business Glossary",    icon: BookOpen,    desc: "Manage metric definitions and terms" },
  { href: "/governance", label: "Governance Dashboard", icon: CheckCircle2,desc: "Monitor metadata completeness & adoption" },
]

export function OverviewClient(props: OverviewClientProps) {
  const { tableCount, certifiedCount, ownedCount, pendingApprovals, domainsCount, needsAttention } = props
  const values: Record<string, number> = { tableCount, certifiedCount, ownedCount, pendingApprovals, domainsCount }
  const certPct = tableCount > 0 ? Math.round((certifiedCount / tableCount) * 100) : 0
  const ownedPct = tableCount > 0 ? Math.round((ownedCount / tableCount) * 100) : 0

  return (
    <div className="flex flex-col" style={{ minHeight: "100vh" }}>
      <header className="flex items-center gap-4 px-8 py-5 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest mb-0.5" style={{ color: "var(--muted-foreground)" }}>Overview</div>
          <h1 className="text-xl font-bold gradient-text">Horizon Data Catalog</h1>
        </div>
      </header>

      <main className="flex-1 p-8 space-y-8 page-enter">
        {/* KPI cards */}
        <section>
          <div className="grid grid-cols-5 gap-4">
            {KPIS.map((kpi, i) => {
              const Icon = kpi.icon
              const val = values[kpi.key]
              return (
                <motion.div
                  key={kpi.key}
                  className="metric-card"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.07, duration: 0.4, ease: "easeOut" }}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center justify-center rounded-lg"
                      style={{ width: 36, height: 36, background: `${kpi.color}18`, border: `1px solid ${kpi.color}30` }}>
                      <Icon size={16} style={{ color: kpi.color }} />
                    </div>
                    {kpi.key === "pendingApprovals" && val > 0 && <span className="badge-pending">{val}</span>}
                  </div>
                  <div className="text-2xl font-bold mb-0.5" style={{ color: kpi.color }}><AnimatedNumber value={val} /></div>
                  <div className="text-sm font-medium" style={{ color: "var(--foreground)" }}>{kpi.label}</div>
                  <div className="text-xs mt-0.5" style={{ color: "var(--dim-foreground)" }}>{kpi.desc}</div>
                </motion.div>
              )
            })}
          </div>
        </section>

        {/* Progress bars */}
        <motion.section className="grid grid-cols-2 gap-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
          <ProgressCard label="Certification Coverage" value={certPct} color="#22C55E" />
          <ProgressCard label="Ownership Coverage" value={ownedPct} color="#A78BFA" />
        </motion.section>

        {/* Quick links + Needs attention */}
        <div className="grid grid-cols-2 gap-6">
          <motion.section initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 }}>
            <h2 className="text-sm font-semibold mb-3 uppercase tracking-wider" style={{ color: "var(--muted-foreground)" }}>Quick Access</h2>
            <div className="space-y-2">
              {QUICK_LINKS.map((link) => {
                const Icon = link.icon
                return (
                  <Link key={link.href} href={link.href} className="glass-card flex items-center gap-4 p-4 no-underline group" style={{ display: "flex" }}>
                    <div className="rounded-lg flex items-center justify-center shrink-0"
                      style={{ width: 40, height: 40, background: "var(--brand-primary-glow)", border: "1px solid rgba(41,181,232,0.2)" }}>
                      <Icon size={18} style={{ color: "var(--brand-primary)" }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{link.label}</div>
                      <div className="text-xs mt-0.5" style={{ color: "var(--dim-foreground)" }}>{link.desc}</div>
                    </div>
                    <ArrowRight size={14} style={{ color: "var(--dim-foreground)" }} className="group-hover:text-primary transition-colors" />
                  </Link>
                )
              })}
            </div>
          </motion.section>

          <motion.section initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.55 }}>
            <h2 className="text-sm font-semibold mb-3 uppercase tracking-wider" style={{ color: "var(--muted-foreground)" }}>Needs Attention</h2>
            {needsAttention.length === 0 ? (
              <div className="glass-card flex items-center gap-3 p-5" style={{ display: "flex" }}>
                <CheckCircle2 size={20} style={{ color: "var(--success)" }} />
                <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                  {tableCount === 0 ? "Register assets in the Manage tab to get started" : "All registered assets have owners assigned"}
                </span>
              </div>
            ) : (
              <div className="glass-card overflow-hidden">
                <div className="px-4 py-2.5 border-b flex items-center gap-2" style={{ borderColor: "var(--border-subtle)" }}>
                  <AlertTriangle size={13} style={{ color: "var(--warning)" }} />
                  <span className="text-xs font-semibold" style={{ color: "var(--warning)" }}>{needsAttention.length} assets without owners</span>
                </div>
                {needsAttention.slice(0, 6).map((item) => (
                  <Link key={`${item.db}.${item.schema}.${item.tableName}`} href="/manage"
                    className="flex items-center gap-3 px-4 py-2.5 border-b transition-colors" style={{ borderColor: "var(--border-subtle)", display: "flex" }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "var(--surface-hover)" }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent" }}>
                    <span className="font-mono text-xs flex-1 truncate" style={{ color: "var(--foreground)" }}>{item.tableName}</span>
                    <span className="text-xs shrink-0" style={{ color: "var(--dim-foreground)" }}>{item.db}.{item.schema}</span>
                  </Link>
                ))}
              </div>
            )}
          </motion.section>
        </div>
      </main>
    </div>
  )
}

function ProgressCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="glass-card p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium" style={{ color: "var(--foreground)" }}>{label}</span>
        <span className="text-lg font-bold" style={{ color }}>{value}%</span>
      </div>
      <div className="h-2 rounded-full overflow-hidden" style={{ background: "var(--surface-2)" }}>
        <motion.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${color}, ${color}88)` }}
          initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ duration: 1, delay: 0.3, ease: "easeOut" }} />
      </div>
    </div>
  )
}
