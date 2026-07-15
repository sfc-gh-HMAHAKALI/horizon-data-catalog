"use client"

import { useEffect, useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { ShieldCheck, AlertTriangle, CheckCircle, TrendingUp, Activity, BookOpen, Search, Plus, Sparkles, Play, Pause, Clock, ChevronLeft, ChevronRight, X, Send } from "lucide-react"

interface TableScore { table: string; db: string; schema: string; total: number; passed: number; failed: number; lastCheck: string }
interface DmfResult { table: string; tableName: string; metric: string; value: number; time: string; status: string }
interface DmfRef { metric: string; metricFqn: string; table: string; tableFqn: string; column: string; schedule: string; status: string }
interface Pagination { page: number; pageSize: number; totalResults: number; totalPages: number }
interface QualitySummary { totalChecks: number; tablesMonitored: number; passRate: number; activeDmfs: number }

type Tab = "overview" | "results" | "manage" | "create"

export default function QualityPage() {
  const [tab, setTab] = useState<Tab>("overview")
  const [tableScores, setTableScores] = useState<TableScore[]>([])
  const [dmfResults, setDmfResults] = useState<DmfResult[]>([])
  const [dmfRefs, setDmfRefs] = useState<DmfRef[]>([])
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 10, totalResults: 0, totalPages: 0 })
  const [summary, setSummary] = useState<QualitySummary>({ totalChecks: 0, tablesMonitored: 0, passRate: 0, activeDmfs: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [daysFilter, setDaysFilter] = useState(7)
  const [page, setPage] = useState(1)

  // Create DMF state
  const [createMode, setCreateMode] = useState<"form" | "natural">("form")
  const [nlPrompt, setNlPrompt] = useState("")
  const [generatedSql, setGeneratedSql] = useState<{ createSql: string; attachSql: string } | null>(null)
  const [generating, setGenerating] = useState(false)
  const [executing, setExecuting] = useState(false)
  const [execResult, setExecResult] = useState<{ success?: boolean; error?: string } | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams({
      page: String(page), pageSize: "10", days: String(daysFilter),
      ...(search && { search }), ...(statusFilter && { status: statusFilter }),
    })
    try {
      const res = await fetch(`/api/quality?${params}`)
      const json = await res.json()
      if (json.error) { setError(json.error); return }
      setTableScores(json.tableScores ?? [])
      setDmfResults(json.dmfResults ?? [])
      setDmfRefs(json.dmfRefs ?? [])
      setPagination(json.pagination ?? { page: 1, pageSize: 10, totalResults: 0, totalPages: 0 })
      setSummary(json.summary ?? { totalChecks: 0, tablesMonitored: 0, passRate: 0, activeDmfs: 0 })
      setError(null)
    } catch (e) { setError(e instanceof Error ? e.message : "Failed") }
    finally { setLoading(false) }
  }, [page, search, statusFilter, daysFilter])

  useEffect(() => { loadData() }, [loadData])

  const generateDmf = async () => {
    if (!nlPrompt.trim()) return
    setGenerating(true); setGeneratedSql(null); setExecResult(null)
    try {
      const res = await fetch("/api/quality", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "generate_sql", description: nlPrompt }) })
      const d = await res.json()
      if (d.error) setExecResult({ error: d.error })
      else setGeneratedSql({ createSql: d.createSql, attachSql: d.attachSql })
    } catch (e) { setExecResult({ error: e instanceof Error ? e.message : "Failed" }) }
    finally { setGenerating(false) }
  }

  const executeSql = async (sql: string) => {
    setExecuting(true); setExecResult(null)
    try {
      const res = await fetch("/api/quality", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "execute_sql", sql }) })
      const d = await res.json()
      if (d.success) { setExecResult({ success: true }); loadData() }
      else setExecResult({ error: d.error })
    } catch (e) { setExecResult({ error: e instanceof Error ? e.message : "Failed" }) }
    finally { setExecuting(false) }
  }

  const toggleDmf = async (ref: DmfRef) => {
    const action = ref.status === "STARTED" ? "suspend" : "resume"
    try {
      await fetch("/api/quality", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, metricFqn: ref.metricFqn, tableFqn: ref.tableFqn, column: ref.column }) })
      loadData()
    } catch {}
  }

  const isEmpty = !loading && summary.totalChecks === 0 && dmfRefs.length === 0

  if (loading && tableScores.length === 0) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: "var(--background)" }}>
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }}
          style={{ width: 40, height: 40, border: "3px solid var(--border)", borderTopColor: "var(--brand-primary)", borderRadius: "50%" }} />
      </div>
    )
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: "var(--background)", overflow: "hidden" }}>
      {/* Header + Tabs */}
      <div style={{ padding: "16px 32px", borderBottom: "1px solid var(--border)", background: "var(--surface)", display: "flex", alignItems: "center", gap: 16, flexShrink: 0 }}>
        <ShieldCheck size={20} style={{ color: "#6366f1" }} />
        <h1 style={{ fontSize: 18, fontWeight: 700, color: "var(--foreground)" }}>Data Quality</h1>
        <div style={{ display: "flex", gap: 2, marginLeft: 16, padding: 3, background: "var(--surface-2)", borderRadius: 10, border: "1px solid var(--border)" }}>
          {(["overview", "results", "manage", "create"] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)}
              style={{ padding: "6px 14px", borderRadius: 7, fontSize: 12, fontWeight: 500, cursor: "pointer", border: "none", background: tab === t ? "var(--background)" : "transparent", color: tab === t ? "var(--foreground)" : "var(--muted-foreground)", textTransform: "capitalize" }}>
              {t === "create" ? "+ Create DMF" : t}
            </button>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: 32 }}>
        {error && (
          <div style={{ padding: 16, background: "rgba(248,81,73,0.08)", border: "1px solid rgba(248,81,73,0.3)", borderRadius: 8, marginBottom: 24, display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={14} style={{ color: "#F85149" }} />
            <span style={{ color: "#F85149", fontSize: 13 }}>{error}</span>
          </div>
        )}

        {/* ── OVERVIEW TAB ── */}
        {tab === "overview" && (
          <div>
            {/* KPIs */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, marginBottom: 32 }}>
              <KpiCard icon={<ShieldCheck size={18} />} label="Total Checks" value={summary.totalChecks} color="#6366f1" />
              <KpiCard icon={<Activity size={18} />} label="Tables Monitored" value={summary.tablesMonitored} color="#06b6d4" />
              <KpiCard icon={<CheckCircle size={18} />} label="Pass Rate" value={`${summary.passRate.toFixed(1)}%`} color="#22c55e" />
              <KpiCard icon={<TrendingUp size={18} />} label="Active DMFs" value={summary.activeDmfs} color="#f59e0b" />
            </div>

            {isEmpty ? <GetStartedPanel onCreateClick={() => setTab("create")} /> : (
              <>
                {/* Table Scores */}
                <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--foreground)", marginBottom: 12 }}>Table Health Scores</h2>
                <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden", marginBottom: 32 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr 2fr", padding: "10px 20px", background: "var(--surface-2)", borderBottom: "1px solid var(--border)" }}>
                    {["Table", "Passed", "Failed", "Score", "Health"].map(h => (
                      <span key={h} style={{ fontSize: 11, fontWeight: 600, color: "var(--muted-foreground)", textTransform: "uppercase", letterSpacing: 0.5 }}>{h}</span>
                    ))}
                  </div>
                  {tableScores.map((t) => {
                    const score = t.total > 0 ? (t.passed / t.total) * 100 : 0
                    const barColor = score >= 100 ? "#22c55e" : score >= 80 ? "#eab308" : "#ef4444"
                    return (
                      <div key={`${t.db}.${t.schema}.${t.table}`} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr 2fr", padding: "12px 20px", borderBottom: "1px solid var(--border)", alignItems: "center" }}>
                        <div><span style={{ color: "var(--foreground)", fontSize: 13, fontWeight: 500 }}>{t.table}</span><br/><span style={{ color: "var(--dim-foreground)", fontSize: 11 }}>{t.db}.{t.schema}</span></div>
                        <span style={{ color: "#22c55e", fontSize: 13 }}>{t.passed}</span>
                        <span style={{ color: t.failed > 0 ? "#ef4444" : "var(--dim-foreground)", fontSize: 13 }}>{t.failed}</span>
                        <span style={{ color: "var(--foreground)", fontSize: 13, fontWeight: 600 }}>{score.toFixed(0)}%</span>
                        <div style={{ height: 6, borderRadius: 3, background: "var(--surface-2)", overflow: "hidden" }}>
                          <div style={{ width: `${score}%`, height: "100%", borderRadius: 3, background: barColor }} />
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Quick preview of latest results */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                  <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--foreground)" }}>Latest Results</h2>
                  <button onClick={() => setTab("results")} style={{ fontSize: 12, color: "var(--brand-primary)", background: "none", border: "none", cursor: "pointer", fontWeight: 500 }}>View all &rarr;</button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {dmfResults.slice(0, 5).map((r, i) => (
                    <ResultRow key={`${r.table}-${r.metric}-${i}`} r={r} />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ── RESULTS TAB (paginated + searchable) ── */}
        {tab === "results" && (
          <div>
            {/* Filters */}
            <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ position: "relative", flex: 1, maxWidth: 320 }}>
                <Search size={13} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--dim-foreground)" }} />
                <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}
                  placeholder="Search by table or metric..."
                  style={{ width: "100%", padding: "8px 12px 8px 32px", fontSize: 12, borderRadius: 8, background: "var(--surface)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }} />
              </div>
              <div style={{ display: "flex", gap: 4 }}>
                {[{ key: "", label: "All" }, { key: "pass", label: "Passed" }, { key: "fail", label: "Failed" }].map(f => (
                  <button key={f.key} onClick={() => { setStatusFilter(f.key); setPage(1) }}
                    style={{ padding: "6px 12px", fontSize: 11, fontWeight: 500, borderRadius: 6, cursor: "pointer", border: `1px solid ${statusFilter === f.key ? "rgba(56,139,253,0.3)" : "var(--border)"}`, background: statusFilter === f.key ? "rgba(56,139,253,0.1)" : "var(--surface)", color: statusFilter === f.key ? "var(--brand-primary)" : "var(--muted-foreground)" }}>
                    {f.label}
                  </button>
                ))}
              </div>
              <select value={daysFilter} onChange={e => { setDaysFilter(Number(e.target.value)); setPage(1) }}
                style={{ padding: "6px 12px", fontSize: 11, borderRadius: 6, background: "var(--surface)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
                <option value={1}>Last 24h</option>
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
              </select>
            </div>

            {/* Results list */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 20 }}>
              {dmfResults.length === 0 ? (
                <div style={{ padding: 32, textAlign: "center", color: "var(--muted-foreground)", background: "var(--surface)", borderRadius: 8, border: "1px solid var(--border)" }}>No results matching filters</div>
              ) : dmfResults.map((r, i) => <ResultRow key={`${r.table}-${r.metric}-${r.time}-${i}`} r={r} />)}
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12 }}>
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                  style={{ padding: "6px 10px", borderRadius: 6, background: "var(--surface)", border: "1px solid var(--border)", color: "var(--foreground)", cursor: page === 1 ? "default" : "pointer", opacity: page === 1 ? 0.5 : 1 }}>
                  <ChevronLeft size={14} />
                </button>
                <span style={{ fontSize: 12, color: "var(--muted-foreground)" }}>Page {page} of {pagination.totalPages} ({pagination.totalResults} results)</span>
                <button onClick={() => setPage(p => Math.min(pagination.totalPages, p + 1))} disabled={page >= pagination.totalPages}
                  style={{ padding: "6px 10px", borderRadius: 6, background: "var(--surface)", border: "1px solid var(--border)", color: "var(--foreground)", cursor: page >= pagination.totalPages ? "default" : "pointer", opacity: page >= pagination.totalPages ? 0.5 : 1 }}>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── MANAGE TAB ── */}
        {tab === "manage" && (
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--foreground)", marginBottom: 16 }}>Active Data Metric Functions</h2>
            {dmfRefs.length === 0 ? (
              <div style={{ padding: 32, textAlign: "center", color: "var(--muted-foreground)", background: "var(--surface)", borderRadius: 12, border: "1px solid var(--border)" }}>
                <ShieldCheck size={24} style={{ color: "var(--dim-foreground)", marginBottom: 8 }} />
                <p>No DMFs attached yet. <button onClick={() => setTab("create")} style={{ color: "var(--brand-primary)", background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}>Create one</button></p>
              </div>
            ) : (
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ display: "grid", gridTemplateColumns: "2fr 2fr 1fr 1.5fr 1fr", padding: "10px 20px", background: "var(--surface-2)", borderBottom: "1px solid var(--border)" }}>
                  {["Metric", "Table.Column", "Schedule", "Status", "Actions"].map(h => (
                    <span key={h} style={{ fontSize: 11, fontWeight: 600, color: "var(--muted-foreground)", textTransform: "uppercase", letterSpacing: 0.5 }}>{h}</span>
                  ))}
                </div>
                {dmfRefs.map((ref, i) => (
                  <div key={`${ref.metricFqn}-${ref.tableFqn}-${i}`} style={{ display: "grid", gridTemplateColumns: "2fr 2fr 1fr 1.5fr 1fr", padding: "12px 20px", borderBottom: "1px solid var(--border)", alignItems: "center" }}>
                    <span style={{ fontSize: 12, fontFamily: "var(--font-geist-mono), monospace", color: "var(--foreground)" }}>{ref.metric}</span>
                    <span style={{ fontSize: 12, fontFamily: "var(--font-geist-mono), monospace", color: "var(--muted-foreground)" }}>{ref.table}.{ref.column}</span>
                    <span style={{ fontSize: 11, color: "var(--dim-foreground)" }}>{ref.schedule || "—"}</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: ref.status === "STARTED" ? "#22c55e" : "#f59e0b" }}>{ref.status}</span>
                    <button onClick={() => toggleDmf(ref)}
                      style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 10px", fontSize: 11, fontWeight: 500, borderRadius: 6, cursor: "pointer", border: "1px solid var(--border)", background: "var(--surface-2)", color: ref.status === "STARTED" ? "#f59e0b" : "#22c55e" }}>
                      {ref.status === "STARTED" ? <><Pause size={10} /> Suspend</> : <><Play size={10} /> Resume</>}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── CREATE DMF TAB ── */}
        {tab === "create" && (
          <div style={{ maxWidth: 700 }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--foreground)", marginBottom: 16 }}>Create Data Metric Function</h2>

            {/* Mode toggle */}
            <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
              <button onClick={() => setCreateMode("natural")}
                style={{ flex: 1, padding: "12px 16px", borderRadius: 10, cursor: "pointer", border: `1px solid ${createMode === "natural" ? "rgba(163,113,247,0.3)" : "var(--border)"}`, background: createMode === "natural" ? "rgba(163,113,247,0.08)" : "var(--surface)", color: createMode === "natural" ? "#A371F7" : "var(--muted-foreground)", fontSize: 13, fontWeight: 500, display: "flex", alignItems: "center", gap: 8 }}>
                <Sparkles size={14} /> Natural Language (Cortex AI)
              </button>
              <button onClick={() => setCreateMode("form")}
                style={{ flex: 1, padding: "12px 16px", borderRadius: 10, cursor: "pointer", border: `1px solid ${createMode === "form" ? "rgba(56,139,253,0.3)" : "var(--border)"}`, background: createMode === "form" ? "rgba(56,139,253,0.08)" : "var(--surface)", color: createMode === "form" ? "var(--brand-primary)" : "var(--muted-foreground)", fontSize: 13, fontWeight: 500, display: "flex", alignItems: "center", gap: 8 }}>
                <Plus size={14} /> Write SQL Directly
              </button>
            </div>

            {createMode === "natural" && (
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
                <p style={{ fontSize: 13, color: "var(--muted-foreground)", marginBottom: 12 }}>Describe what you want to monitor in plain English:</p>
                <textarea value={nlPrompt} onChange={e => setNlPrompt(e.target.value)} rows={3}
                  placeholder='e.g., "Check that the EMAIL column in MY_DB.MY_SCHEMA.CUSTOMERS never has nulls, run every hour"'
                  style={{ width: "100%", padding: 12, fontSize: 13, borderRadius: 8, background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none", resize: "vertical", fontFamily: "inherit" }} />
                <button onClick={generateDmf} disabled={generating || !nlPrompt.trim()}
                  style={{ marginTop: 12, display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", fontSize: 12, fontWeight: 600, borderRadius: 8, cursor: "pointer", border: "none", background: "#A371F7", color: "#fff", opacity: generating || !nlPrompt.trim() ? 0.5 : 1 }}>
                  <Sparkles size={12} /> {generating ? "Generating..." : "Generate with Cortex"}
                </button>

                {generatedSql && (
                  <div style={{ marginTop: 20 }}>
                    <p style={{ fontSize: 12, fontWeight: 600, color: "var(--foreground)", marginBottom: 8 }}>Generated SQL:</p>
                    <pre style={{ padding: 14, background: "var(--background)", borderRadius: 8, border: "1px solid var(--border)", fontSize: 11, color: "var(--muted-foreground)", overflow: "auto", whiteSpace: "pre-wrap" }}>{generatedSql.createSql}</pre>
                    {generatedSql.attachSql && (
                      <pre style={{ padding: 14, background: "var(--background)", borderRadius: 8, border: "1px solid var(--border)", fontSize: 11, color: "var(--muted-foreground)", overflow: "auto", whiteSpace: "pre-wrap", marginTop: 8 }}>{generatedSql.attachSql}</pre>
                    )}
                    <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                      <button onClick={() => executeSql(generatedSql.createSql + (generatedSql.attachSql ? `;\n${generatedSql.attachSql}` : ""))} disabled={executing}
                        style={{ padding: "8px 16px", fontSize: 12, fontWeight: 600, borderRadius: 8, cursor: "pointer", border: "none", background: "#22c55e", color: "#fff", opacity: executing ? 0.5 : 1 }}>
                        {executing ? "Executing..." : "Execute & Create"}
                      </button>
                      <button onClick={() => setGeneratedSql(null)} style={{ padding: "8px 16px", fontSize: 12, borderRadius: 8, cursor: "pointer", border: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--muted-foreground)" }}>Discard</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {createMode === "form" && (
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
                <p style={{ fontSize: 13, color: "var(--muted-foreground)", marginBottom: 16 }}>Paste your CREATE DATA METRIC FUNCTION SQL and (optionally) the ALTER TABLE to attach it:</p>
                <textarea value={nlPrompt} onChange={e => setNlPrompt(e.target.value)} rows={10}
                  placeholder={`CREATE OR REPLACE DATA METRIC FUNCTION my_db.my_schema.null_check(\n  ARG_T TABLE(ARG_C STRING)\n)\nRETURNS NUMBER AS\n'SELECT COUNT_IF(ARG_C IS NULL) FROM ARG_T';\n\nALTER TABLE my_db.my_schema.my_table\n  ADD DATA METRIC FUNCTION my_db.my_schema.null_check ON (email);`}
                  style={{ width: "100%", padding: 12, fontSize: 12, fontFamily: "var(--font-geist-mono), monospace", borderRadius: 8, background: "var(--background)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none", resize: "vertical" }} />
                <button onClick={() => executeSql(nlPrompt)} disabled={executing || !nlPrompt.trim()}
                  style={{ marginTop: 12, padding: "8px 16px", fontSize: 12, fontWeight: 600, borderRadius: 8, cursor: "pointer", border: "none", background: "var(--brand-primary)", color: "#fff", opacity: executing || !nlPrompt.trim() ? 0.5 : 1 }}>
                  {executing ? "Executing..." : "Execute SQL"}
                </button>
              </div>
            )}

            {execResult && (
              <div style={{ marginTop: 16, padding: 12, borderRadius: 8, display: "flex", alignItems: "center", gap: 8, background: execResult.success ? "rgba(34,197,94,0.08)" : "rgba(248,81,73,0.08)", border: `1px solid ${execResult.success ? "rgba(34,197,94,0.3)" : "rgba(248,81,73,0.3)"}` }}>
                {execResult.success ? <CheckCircle size={14} style={{ color: "#22c55e" }} /> : <AlertTriangle size={14} style={{ color: "#F85149" }} />}
                <span style={{ fontSize: 12, color: execResult.success ? "#22c55e" : "#F85149" }}>
                  {execResult.success ? "DMF created successfully!" : execResult.error}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function ResultRow({ r }: { r: DmfResult }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }}>
      <div style={{ width: 8, height: 8, borderRadius: "50%", background: r.value === 0 ? "#22c55e" : "#ef4444", flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ color: "var(--foreground)", fontSize: 12, fontWeight: 500 }}>{r.metric}</span>
        <span style={{ color: "var(--dim-foreground)", fontSize: 11, marginLeft: 8 }}>on {r.tableName || r.table}</span>
      </div>
      <span style={{ color: r.value === 0 ? "#22c55e" : "#ef4444", fontSize: 12, fontWeight: 600, flexShrink: 0 }}>
        {r.value === 0 ? "PASS" : `${r.value} issues`}
      </span>
      <span style={{ color: "var(--muted-foreground)", fontSize: 11, flexShrink: 0 }}>
        {r.time ? new Date(r.time).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}
      </span>
    </div>
  )
}

function KpiCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string | number; color: string }) {
  return (
    <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, color, marginBottom: 8 }}>{icon}<span style={{ fontSize: 11, fontWeight: 500, color: "var(--muted-foreground)" }}>{label}</span></div>
      <span style={{ fontSize: 24, fontWeight: 700, color: "var(--foreground)" }}>{value}</span>
    </div>
  )
}

function GetStartedPanel({ onCreateClick }: { onCreateClick: () => void }) {
  return (
    <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 32, maxWidth: 680 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: "rgba(99,102,241,0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <ShieldCheck size={20} color="#6366f1" />
        </div>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--foreground)" }}>Get Started with DMFs</h2>
          <p style={{ fontSize: 13, color: "var(--muted-foreground)" }}>No data quality metrics detected yet</p>
        </div>
      </div>
      <p style={{ fontSize: 13, color: "var(--muted-foreground)", marginBottom: 16 }}>
        Data Metric Functions (DMFs) let you define quality rules that Snowflake evaluates automatically. Create one with natural language or SQL:
      </p>
      <button onClick={onCreateClick}
        style={{ display: "flex", alignItems: "center", gap: 6, padding: "10px 20px", fontSize: 13, fontWeight: 600, borderRadius: 8, cursor: "pointer", border: "none", background: "#6366f1", color: "#fff" }}>
        <Plus size={14} /> Create Your First DMF
      </button>
      <div style={{ marginTop: 20, padding: "12px 16px", background: "var(--surface-2)", borderRadius: 8, display: "flex", alignItems: "center", gap: 8 }}>
        <BookOpen size={14} color="var(--brand-primary)" />
        <a href="https://docs.snowflake.com/en/user-guide/data-quality-intro" target="_blank" rel="noopener noreferrer"
          style={{ color: "var(--brand-primary)", fontSize: 13, textDecoration: "none", fontWeight: 500 }}>
          Snowflake DMF Documentation
        </a>
      </div>
    </div>
  )
}
