"use client"

import { Suspense, useState, useEffect } from "react"
import { motion } from "framer-motion"
import { BarChart3, RefreshCw, AlertTriangle, CheckCircle2, TrendingUp } from "lucide-react"
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts"
import { formatNumber } from "@/lib/utils"

interface Completeness {
  tableName: string; hasDescription: boolean; hasOwner: boolean; hasSteward: boolean
  certified: boolean; hasGlossary: boolean; score: number; domainId: string
}
interface Popularity { tableName: string; queryCount: number; distinctUsers: number }
interface Stewardship { domainName: string; icon: string; totalTables: number; ownedTables: number; certifiedTables: number }
interface GovData {
  completeness: Completeness[]; popularity: Popularity[]; glossaryStatus: Record<string,number>; stewardship: Stewardship[]
}

const DOMAIN_COLORS = ["#29B5E8","#22C55E","#F59E0B","#A855F7","#F472B6","#60CDFF","#34D399","#FB923C"]

function GovernanceContent() {
  const [data, setData] = useState<GovData | null>(null)
  const [loading, setLoading] = useState(false)

  const load = () => {
    setLoading(true)
    fetch("/api/governance")
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false) })
      .catch(() => setLoading(false))
  }
  useEffect(() => { load() }, [])


  const total = data?.completeness?.length ?? 0
  const withDesc = data?.completeness?.filter(c => c.hasDescription).length ?? 0
  const withOwner = data?.completeness?.filter(c => c.hasOwner).length ?? 0
  const certified = data?.completeness?.filter(c => c.certified).length ?? 0
  const withGlossary = data?.completeness?.filter(c => c.hasGlossary).length ?? 0
  const avgScore = total > 0 ? Math.round(data!.completeness.reduce((s, c) => s + c.score, 0) / total) : 0

  const kpis = [
    { label: "Descriptions", val: withDesc, total, pct: total > 0 ? Math.round(withDesc/total*100) : 0, color: "#29B5E8" },
    { label: "Owned", val: withOwner, total, pct: total > 0 ? Math.round(withOwner/total*100) : 0, color: "#22C55E" },
    { label: "Certified", val: certified, total, pct: total > 0 ? Math.round(certified/total*100) : 0, color: "#60CDFF" },
    { label: "Glossary Linked", val: withGlossary, total, pct: total > 0 ? Math.round(withGlossary/total*100) : 0, color: "#A855F7" },
    { label: "Avg Score", val: avgScore, total: 100, pct: avgScore, color: "#F59E0B" },
  ]

  const stewardshipChartData = (data?.stewardship ?? []).map((s) => ({
    name: `${s.icon} ${s.domainName}`,
    owned: s.ownedTables,
    unowned: s.totalTables - s.ownedTables,
    certified: s.certifiedTables,
  }))

  const glossaryPieData = Object.entries(data?.glossaryStatus ?? {}).map(([k, v]) => ({
    name: k.charAt(0) + k.slice(1).toLowerCase().replace("_", " "),
    value: v,
  }))
  const GLOSSARY_COLORS = { Draft: "#6B7280", "Pending approval": "#F59E0B", Published: "#22C55E" }

  const topPopular = (data?.popularity ?? []).slice(0, 15)
  const needsAttention = (data?.completeness ?? []).filter(c => c.score < 50).slice(0, 10)

  const ChartTooltip = ({ active, payload, label }: Record<string,unknown>) => {
    if (!(active as boolean) || !payload) return null
    return (
      <div className="rounded-lg px-3 py-2" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", fontSize: 12 }}>
        <div style={{ color: "var(--foreground)", fontWeight: 600, marginBottom: 4 }}>{String(label)}</div>
        {(payload as { name: string; value: number; color: string }[]).map((p, i) => (
          <div key={i} style={{ color: p.color }}>{p.name}: {formatNumber(p.value)}</div>
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col" style={{ minHeight: "100vh" }}>
      <div className="shrink-0 flex items-center gap-3 px-8 py-4 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <BarChart3 size={18} style={{ color: "var(--brand-primary)" }} />
        <h1 className="text-lg font-bold" style={{ color: "var(--foreground)" }}>Governance Dashboard</h1>
        <button onClick={load} disabled={loading} className="ml-auto flex items-center gap-1.5 btn-ghost text-xs py-1.5 px-3">
          <RefreshCw size={11} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="flex-1 p-8 space-y-6 overflow-y-auto">
        {loading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => <div key={i} className="skeleton h-24 rounded-xl" />)}
          </div>
        ) : (
          <>
            {/* KPI Row */}
            <div className="grid grid-cols-5 gap-4">
              {kpis.map((k, i) => (
                <motion.div key={k.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
                  className="metric-card">
                  <div className="text-2xl font-bold mb-0.5" style={{ color: k.color }}>{k.pct}%</div>
                  <div className="text-sm font-medium" style={{ color: "var(--foreground)" }}>{k.label}</div>
                  <div className="text-xs mt-0.5" style={{ color: "var(--dim-foreground)" }}>
                    {k.label === "Avg Score" ? `${k.val}/100 avg` : `${formatNumber(k.val)} / ${formatNumber(k.total)}`}
                  </div>
                  <div className="mt-2 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--surface-2)" }}>
                    <motion.div className="h-full rounded-full" style={{ background: k.color }} initial={{ width: 0 }} animate={{ width: `${k.pct}%` }} transition={{ duration: 0.8, delay: i * 0.1 + 0.2 }} />
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Charts row 1 */}
            <div className="grid grid-cols-2 gap-6">
              {/* Stewardship by domain */}
              <div className="glass-card p-5">
                <h2 className="text-sm font-semibold mb-4" style={{ color: "var(--foreground)" }}>Ownership by Domain</h2>
                {stewardshipChartData.length === 0 ? (
                  <div className="empty-state py-8"><div className="text-sm" style={{ color: "var(--dim-foreground)" }}>No domain data yet</div></div>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={stewardshipChartData} barSize={14}>
                      <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "var(--dim-foreground)", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar dataKey="owned" name="Owned" fill="#22C55E" radius={[3,3,0,0]} />
                      <Bar dataKey="unowned" name="Unowned" fill="#334155" radius={[3,3,0,0]} />
                      <Bar dataKey="certified" name="Certified" fill="#29B5E8" radius={[3,3,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* Top queried tables */}
              <div className="glass-card p-5">
                <h2 className="text-sm font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--foreground)" }}>
                  <TrendingUp size={14} style={{ color: "var(--brand-primary)" }} /> Top Queried Tables (30d)
                </h2>
                {topPopular.length === 0 ? (
                  <div className="empty-state py-8"><div className="text-sm" style={{ color: "var(--dim-foreground)" }}>No ACCESS_HISTORY data available</div></div>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={topPopular} layout="vertical" barSize={10}>
                      <XAxis type="number" tick={{ fill: "var(--dim-foreground)", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="tableName" tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} axisLine={false} tickLine={false} width={120} />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar dataKey="queryCount" name="Queries" fill="#29B5E8" radius={[0,3,3,0]}
                        label={{ position: "right", fill: "var(--dim-foreground)", fontSize: 10 }} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Charts row 2 */}
            <div className="grid grid-cols-2 gap-6">
              {/* Glossary donut */}
              <div className="glass-card p-5">
                <h2 className="text-sm font-semibold mb-4" style={{ color: "var(--foreground)" }}>Glossary Status</h2>
                {glossaryPieData.length === 0 ? (
                  <div className="empty-state py-8"><div className="text-sm" style={{ color: "var(--dim-foreground)" }}>No glossary terms yet</div></div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie data={glossaryPieData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} dataKey="value">
                        {glossaryPieData.map((entry, i) => (
                          <Cell key={i} fill={GLOSSARY_COLORS[entry.name as keyof typeof GLOSSARY_COLORS] ?? DOMAIN_COLORS[i % DOMAIN_COLORS.length]} />
                        ))}
                      </Pie>
                      <Legend formatter={(value) => <span style={{ color: "var(--muted-foreground)", fontSize: 12 }}>{value}</span>} />
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* Needs attention */}
              <div className="glass-card p-5">
                <h2 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: "var(--foreground)" }}>
                  <AlertTriangle size={14} style={{ color: "var(--warning)" }} /> Low-Coverage Tables
                </h2>
                {needsAttention.length === 0 ? (
                  <div className="flex items-center gap-3 mt-4">
                    <CheckCircle2 size={20} style={{ color: "var(--success)" }} />
                    <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>All tables have good coverage</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {needsAttention.map((c, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-mono truncate" style={{ color: "var(--foreground)" }}>{c.tableName}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {!c.hasDescription && <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: "rgba(239,68,68,0.1)", color: "#F87171", fontSize: 10 }}>no desc</span>}
                            {!c.hasOwner && <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: "rgba(245,158,11,0.1)", color: "#FCD34D", fontSize: 10 }}>no owner</span>}
                          </div>
                        </div>
                        <div className="text-sm font-bold" style={{ color: c.score < 25 ? "var(--danger)" : c.score < 50 ? "var(--warning)" : "var(--success)" }}>{c.score}%</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default function GovernancePage() {
  return (
    <Suspense fallback={<div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',color:'var(--muted-foreground)',fontSize:14}}>Loading...</div>}>
      <GovernanceContent />
    </Suspense>
  )
}
