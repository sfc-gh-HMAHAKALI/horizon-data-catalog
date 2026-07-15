"use client"

import { motion } from "framer-motion"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Database, CheckCircle2, BookOpen, AlertTriangle,
  Users, BarChart3, ArrowRight, Layers, TrendingUp,
  Search, Clock, Shield, Activity, Info,
} from "lucide-react"
import { useState, useEffect } from "react"

interface OverviewClientProps {
  tableCount: number
  certifiedCount: number
  ownedCount: number
  pendingApprovals: number
  domainsCount: number
  needsAttention: { tableName: string; db: string; schema: string }[]
  domainBreakdown: { name: string; icon: string; color: string; total: number; certified: number; owned: number }[]
  recentActivity: { action: string; target: string; actor: string; time: string }[]
  userRole: string
  pendingTerms: { term: string; owner: string }[]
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
  return <>{display}</>
}

// Detect persona from role
function detectPersona(role: string): "analyst" | "governor" | "admin" {
  const r = role.toUpperCase()
  if (r.includes("ADMIN") || r.includes("SYSADMIN") || r.includes("SECURITYADMIN")) return "admin"
  if (r.includes("GOVERNANCE") || r.includes("STEWARD") || r.includes("CATALOG_ADMIN")) return "governor"
  return "analyst"
}

const KPIS = [
  { key: "tableCount",      label: "Registered Assets",  icon: Database,    color: "#58A6FF", tip: "Total number of tables/views registered in the catalog. These are assets your team has explicitly onboarded for governance." },
  { key: "certifiedCount",  label: "Certified",          icon: CheckCircle2, color: "#3FB950", tip: "Assets marked as production-ready — vetted for data quality, documentation, and appropriate access controls." },
  { key: "ownedCount",      label: "Owned",              icon: Users,       color: "#A371F7", tip: "Assets with a named data owner responsible for quality, updates, and access decisions." },
  { key: "pendingApprovals",label: "Pending Approval",   icon: BookOpen,    color: "#D29922", tip: "Glossary terms submitted for review but not yet approved. Governance leads should review these regularly." },
  { key: "domainsCount",    label: "Data Domains",       icon: Layers,      color: "#DB6D28", tip: "Logical groupings (e.g., Finance, Clinical, HR) that organize assets by business area." },
]

export function OverviewClient(props: OverviewClientProps) {
  const { tableCount, certifiedCount, ownedCount, pendingApprovals, domainsCount, needsAttention, domainBreakdown, recentActivity, userRole, pendingTerms } = props
  const values: Record<string, number> = { tableCount, certifiedCount, ownedCount, pendingApprovals, domainsCount }
  const certPct = tableCount > 0 ? Math.round((certifiedCount / tableCount) * 100) : 0
  const ownedPct = tableCount > 0 ? Math.round((ownedCount / tableCount) * 100) : 0
  const persona = detectPersona(userRole)
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState("")

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      router.push(`/discovery?q=${encodeURIComponent(searchQuery.trim())}`)
    }
  }

  return (
    <div className="flex flex-col" style={{ minHeight: "100vh" }}>
      {/* Header with universal search */}
      <header className="px-8 pt-6 pb-5 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-bold gradient-text">Horizon Data Catalog</h1>
            <p className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)" }}>
              {persona === "admin" && `Admin view · Role: ${userRole}`}
              {persona === "governor" && `Governance view · Role: ${userRole}`}
              {persona === "analyst" && `Analyst view · Role: ${userRole}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="badge badge-info">{userRole}</span>
          </div>
        </div>

        {/* Universal search */}
        <form onSubmit={handleSearch} className="relative max-w-2xl">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: "var(--dim-foreground)" }} />
          <input
            type="text"
            placeholder="Search tables, views, glossary terms, owners..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-sm pl-10 pr-20 py-2.5 rounded-lg"
            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-xs px-1.5 py-0.5 rounded" style={{ background: "var(--surface-3)", color: "var(--dim-foreground)", border: "1px solid var(--border)" }}>⌘K</kbd>
        </form>
      </header>

      <main className="flex-1 p-8 space-y-6 page-enter overflow-y-auto">
        {/* KPI cards */}
        <section>
          <div className="grid grid-cols-5 gap-4">
            {KPIS.map((kpi, i) => {
              const Icon = kpi.icon
              const val = values[kpi.key]
              return (
                <motion.div key={kpi.key} className="metric-card"
                  initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06, duration: 0.3 }}>
                  <div className="flex items-center gap-3 mb-2">
                    <div className="flex items-center justify-center rounded-lg"
                      style={{ width: 32, height: 32, background: `${kpi.color}12`, border: `1px solid ${kpi.color}25` }}>
                      <Icon size={15} style={{ color: kpi.color }} />
                    </div>
                    <div className="text-2xl font-bold" style={{ color: kpi.color }}><AnimatedNumber value={val} /></div>
                  </div>
                  <div className="text-xs font-medium flex items-center gap-1.5" style={{ color: "var(--muted-foreground)" }}>
                    {kpi.label}
                    <InfoTip text={kpi.tip} />
                  </div>
                </motion.div>
              )
            })}
          </div>
        </section>

        {/* Progress bars */}
        <section className="grid grid-cols-2 gap-4">
          <ProgressCard label="Certification Coverage" value={certPct} color="#3FB950" tooltip="Percentage of registered assets marked as production-ready. Higher is better — aim for 80%+ to indicate strong data governance." />
          <ProgressCard label="Ownership Coverage" value={ownedPct} color="#A371F7" tooltip="Percentage of assets with a named data owner. Every table should have someone accountable for its quality and documentation." />
        </section>

        {/* Domain breakdown */}
        {domainBreakdown.length > 0 && (
          <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
            <h2 className="text-xs font-semibold mb-3 uppercase tracking-wider flex items-center gap-2" style={{ color: "var(--muted-foreground)" }}>
              Domain Breakdown
              <InfoTip text="Shows certification progress per data domain. The bar represents what fraction of tables in each domain are certified (production-ready). Domains with low coverage need attention from their data steward." />
            </h2>
            <div className="glass-card p-5">
              <div className="space-y-3">
                {domainBreakdown.map((d) => {
                  const pct = d.total > 0 ? Math.round((d.certified / d.total) * 100) : 0
                  return (
                    <div key={d.name} className="flex items-center gap-3">
                      <span className="text-sm shrink-0" style={{ width: 20 }}>{d.icon}</span>
                      <span className="text-xs font-medium shrink-0" style={{ color: "var(--foreground)", width: 100 }}>{d.name}</span>
                      <div className="flex-1 h-5 rounded-md overflow-hidden flex" style={{ background: "var(--surface-3)" }}>
                        <div className="h-full rounded-md transition-all" style={{ width: `${pct}%`, background: d.color, minWidth: d.total > 0 ? 4 : 0, opacity: 0.8 }} />
                      </div>
                      <span className="text-xs font-mono shrink-0" style={{ color: "var(--muted-foreground)", width: 60, textAlign: "right" }}>{d.certified}/{d.total}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </motion.section>
        )}

        {/* Two-column: Recent Activity + Attention/Pending */}
        <div className="grid grid-cols-2 gap-6">
          {/* Recent activity */}
          <motion.section initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 }}>
            <h2 className="text-xs font-semibold mb-3 uppercase tracking-wider flex items-center gap-2" style={{ color: "var(--muted-foreground)" }}>
              <Clock size={12} /> Recent Activity
            </h2>
            <div className="glass-card overflow-hidden">
              {recentActivity.length === 0 ? (
                <div className="p-5 text-center text-xs" style={{ color: "var(--dim-foreground)" }}>No recent activity</div>
              ) : (
                recentActivity.map((a, i) => (
                  <div key={i} className="flex items-center gap-3 px-4 py-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                    <Activity size={12} style={{ color: "var(--brand-primary)" }} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium truncate" style={{ color: "var(--foreground)" }}>{a.target}</div>
                      <div className="text-xs" style={{ color: "var(--dim-foreground)" }}>{a.action} · {a.actor}</div>
                    </div>
                    <span className="text-xs shrink-0" style={{ color: "var(--dim-foreground)" }}>{a.time}</span>
                  </div>
                ))
              )}
            </div>
          </motion.section>

          {/* Right column: persona-driven */}
          <motion.section initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.45 }}>
            {persona === "governor" && pendingTerms.length > 0 ? (
              <>
                <h2 className="text-xs font-semibold mb-3 uppercase tracking-wider flex items-center gap-2" style={{ color: "var(--muted-foreground)" }}>
                  <BookOpen size={12} /> Terms Awaiting Your Review
                </h2>
                <div className="glass-card overflow-hidden">
                  {pendingTerms.map((t, i) => (
                    <Link key={i} href="/glossary" className="flex items-center gap-3 px-4 py-3 border-b" style={{ borderColor: "var(--border-subtle)", display: "flex", textDecoration: "none" }}>
                      <span className="badge badge-warning">Pending</span>
                      <span className="text-xs font-medium flex-1 truncate" style={{ color: "var(--foreground)" }}>{t.term}</span>
                      <span className="text-xs" style={{ color: "var(--dim-foreground)" }}>{t.owner}</span>
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2 className="text-xs font-semibold mb-3 uppercase tracking-wider flex items-center gap-2" style={{ color: "var(--muted-foreground)" }}>
                  <AlertTriangle size={12} /> Needs Attention
                </h2>
                {needsAttention.length === 0 ? (
                  <div className="glass-card flex items-center gap-3 p-5">
                    <CheckCircle2 size={18} style={{ color: "var(--success)" }} />
                    <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                      {tableCount === 0 ? "Register assets in the Manage tab to get started" : "All registered assets have owners assigned"}
                    </span>
                  </div>
                ) : (
                  <div className="glass-card overflow-hidden">
                    <div className="px-4 py-2.5 border-b flex items-center gap-2" style={{ borderColor: "var(--border-subtle)" }}>
                      <AlertTriangle size={11} style={{ color: "var(--warning)" }} />
                      <span className="text-xs font-semibold" style={{ color: "var(--warning)" }}>{needsAttention.length} assets without owners</span>
                    </div>
                    {needsAttention.slice(0, 5).map((item) => (
                      <Link key={`${item.db}.${item.schema}.${item.tableName}`} href="/manage"
                        className="flex items-center gap-3 px-4 py-2.5 border-b" style={{ borderColor: "var(--border-subtle)", display: "flex", textDecoration: "none" }}>
                        <span className="font-mono text-xs flex-1 truncate" style={{ color: "var(--foreground)" }}>{item.tableName}</span>
                        <span className="text-xs shrink-0" style={{ color: "var(--dim-foreground)" }}>{item.db}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}
          </motion.section>
        </div>

        {/* Quick links */}
        <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
          <h2 className="text-xs font-semibold mb-3 uppercase tracking-wider" style={{ color: "var(--muted-foreground)" }}>Quick Access</h2>
          <div className="grid grid-cols-4 gap-3">
            {[
              { href: "/discovery",  label: "Browse Assets",       icon: Search,      desc: "Search by domain, owner, keyword" },
              { href: "/lineage",    label: "Trace Lineage",        icon: TrendingUp,  desc: "Source → Snowflake → BI" },
              { href: "/glossary",   label: "Business Glossary",    icon: BookOpen,    desc: "Metric definitions & terms" },
              { href: "/rbac",       label: "RBAC Explorer",        icon: Shield,      desc: "Roles, grants, access" },
            ].map((link) => {
              const Icon = link.icon
              return (
                <Link key={link.href} href={link.href} className="glass-card flex items-center gap-3 p-4 no-underline group" style={{ display: "flex", textDecoration: "none" }}>
                  <div className="rounded-lg flex items-center justify-center shrink-0"
                    style={{ width: 36, height: 36, background: "var(--brand-primary-glow)", border: "1px solid rgba(56,139,253,0.15)" }}>
                    <Icon size={16} style={{ color: "var(--brand-primary)" }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold" style={{ color: "var(--foreground)" }}>{link.label}</div>
                    <div className="text-xs mt-0.5" style={{ color: "var(--dim-foreground)" }}>{link.desc}</div>
                  </div>
                </Link>
              )
            })}
          </div>
        </motion.section>
      </main>
    </div>
  )
}

function ProgressCard({ label, value, color, tooltip }: { label: string; value: number; color: string; tooltip?: string }) {
  return (
    <div className="glass-card p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium flex items-center gap-1.5" style={{ color: "var(--muted-foreground)" }}>
          {label}
          {tooltip && <InfoTip text={tooltip} />}
        </span>
        <span className="text-sm font-bold" style={{ color }}>{value}%</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--surface-3)" }}>
        <motion.div className="h-full rounded-full" style={{ background: color }}
          initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ duration: 1, delay: 0.3, ease: "easeOut" }} />
      </div>
    </div>
  )
}

function InfoTip({ text }: { text: string }) {
  const [show, setShow] = useState(false)
  return (
    <span className="relative inline-flex" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      <Info size={12} style={{ color: "var(--dim-foreground)", cursor: "help" }} />
      {show && (
        <span className="absolute bottom-full left-0 mb-2 px-3 py-2.5 rounded-lg text-xs z-50"
          style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--muted-foreground)", boxShadow: "0 8px 24px rgba(0,0,0,0.4)", lineHeight: 1.5, width: 280, whiteSpace: "normal", textTransform: "none", letterSpacing: "normal", fontWeight: 400 }}>
          {text}
        </span>
      )}
    </span>
  )
}
