"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { BookOpen, Plus, Search, ChevronDown, ChevronUp, Check, X, AlertCircle, Clock, Eye } from "lucide-react"

interface GlossaryTerm {
  termId: string; term: string; definition: string; status: string
  ownerEmail: string; reviewer: string; reviewNote: string
  linkedDb: string; linkedSchema: string; linkedTables: string[]
  domainName: string; domainIcon: string; domainColor: string
  createdBy: string; updatedAt: string
}

const STATUS_BADGE: Record<string, { bg: string; text: string; label: string; icon: React.ReactNode }> = {
  DRAFT:            { bg: "rgba(100,116,139,0.15)", text: "#94A3B8", label: "Draft",            icon: <Clock size={10} /> },
  PENDING_APPROVAL: { bg: "rgba(210,153,34,0.15)",  text: "#D29922", label: "Pending Approval", icon: <AlertCircle size={10} /> },
  PUBLISHED:        { bg: "rgba(63,185,80,0.15)",   text: "#3FB950", label: "Published",        icon: <Check size={10} /> },
}

function GlossaryContent() {

  const [terms, setTerms] = useState<GlossaryTerm[]>([])
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<"all" | "pending" | "mine" | "add">("all")
  const [keyword, setKeyword] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [actionNote, setActionNote] = useState("")
  const [acting, setActing] = useState<string | null>(null)

  // Add term form state
  const [newTerm, setNewTerm] = useState({ term: "", definition: "", ownerEmail: "", linkedTables: [] as string[] })
  const [tableNames, setTableNames] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const loadTerms = useCallback(() => {
    setLoading(true)
    const params = new URLSearchParams({
      ...(statusFilter && { status: statusFilter }),
      ...(keyword && { q: keyword }),
    })
    fetch(`/api/glossary?${params}`)
      .then(r => r.json())
      .then(d => { setTerms(d.terms ?? []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [statusFilter, keyword])

  useEffect(() => { loadTerms() }, [loadTerms])
  useEffect(() => {
    fetch("/api/assets?limit=500")
      .then(r => r.json())
      .then(d => setTableNames((d.assets ?? []).map((t: { tableName: string }) => t.tableName)))
      .catch(() => {})
  }, [])

  const doAction = async (termId: string, action: string, note?: string) => {
    setActing(termId)
    try {
      await fetch(`/api/glossary/${termId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reviewer: "current-user", note: note ?? "" }),
      })
      loadTerms()
      setExpandedId(null)
      setActionNote("")
    } finally { setActing(null) }
  }

  const addTerm = async () => {
    if (!newTerm.term || !newTerm.definition) return
    setSaving(true)
    try {
      await fetch("/api/glossary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newTerm }),
      })
      setNewTerm({ term: "", definition: "", ownerEmail: "", linkedTables: [] })
      loadTerms()
      setTab("all")
    } finally { setSaving(false) }
  }

  const filtered = terms.filter(t => {
    if (tab === "pending") return t.status === "PENDING_APPROVAL"
    if (tab === "mine") return true // would filter by current user
    return true
  })

  const pendingCount = terms.filter(t => t.status === "PENDING_APPROVAL").length

  return (
    <div className="flex flex-col" style={{ minHeight: "100vh" }}>
      {/* Header */}
      <div className="shrink-0 flex items-center gap-3 px-8 py-4 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <BookOpen size={18} style={{ color: "var(--brand-primary)" }} />
        <h1 className="text-lg font-bold" style={{ color: "var(--foreground)" }}>Business Glossary</h1>
        {pendingCount > 0 && (
          <span className="badge-pending ml-1">{pendingCount} pending</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--dim-foreground)" }} />
            <input type="text" placeholder="Search terms…" value={keyword} onChange={e => setKeyword(e.target.value)}
              className="search-input pl-8 text-xs" style={{ width: 220, padding: "7px 12px 7px 32px" }} />
          </div>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="text-xs px-3 py-2 rounded-lg" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}>
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_APPROVAL">Pending</option>
            <option value="PUBLISHED">Published</option>
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="shrink-0 flex border-b px-8" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        {(["all", "pending", "mine", "add"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className="px-4 py-3 text-sm font-medium border-b-2 transition-all capitalize"
            style={{ borderColor: tab === t ? "var(--brand-primary)" : "transparent", color: tab === t ? "var(--brand-primary)" : "var(--muted-foreground)" }}>
            {t === "add" ? <span className="flex items-center gap-1.5"><Plus size={13} /> Add Term</span> : t === "pending" ? <>Pending Review{pendingCount > 0 && <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-xs" style={{ background: "rgba(210,153,34,0.15)", color: "#D29922" }}>{pendingCount}</span>}</> : t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      <div className="flex-1 p-8 overflow-y-auto">
        {tab === "add" ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto glass-card p-6 space-y-5">
            <h2 className="text-base font-semibold" style={{ color: "var(--foreground)" }}>Create New Term</h2>
            <FormField label="Term *">
              <input type="text" value={newTerm.term} onChange={e => setNewTerm(p => ({ ...p, term: e.target.value }))}
                placeholder="e.g., Monthly Recurring Revenue" className="search-input" style={{ paddingLeft: 14 }} />
            </FormField>
            <FormField label="Definition *">
              <textarea rows={4} value={newTerm.definition} onChange={e => setNewTerm(p => ({ ...p, definition: e.target.value }))}
                placeholder="Provide a clear, business-friendly definition…"
                className="w-full px-3 py-2 rounded-lg text-sm resize-y"
                style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none", fontFamily: "inherit" }} />
            </FormField>
            <FormField label="Owner Email">
              <input type="email" value={newTerm.ownerEmail} onChange={e => setNewTerm(p => ({ ...p, ownerEmail: e.target.value }))}
                placeholder="owner@company.com" className="search-input" style={{ paddingLeft: 14 }} />
            </FormField>
            {tableNames.length > 0 && (
              <FormField label="Linked Tables">
                <div className="flex flex-wrap gap-2">
                  {tableNames.slice(0, 20).map(t => (
                    <button key={t} onClick={() => setNewTerm(p => ({ ...p, linkedTables: p.linkedTables.includes(t) ? p.linkedTables.filter(x => x !== t) : [...p.linkedTables, t] }))}
                      className="text-xs px-2.5 py-1 rounded-lg font-mono transition-all"
                      style={{ background: newTerm.linkedTables.includes(t) ? "rgba(56,139,253,0.15)" : "var(--surface-2)", color: newTerm.linkedTables.includes(t) ? "var(--brand-accent)" : "var(--muted-foreground)", border: `1px solid ${newTerm.linkedTables.includes(t) ? "rgba(56,139,253,0.3)" : "var(--border)"}` }}>
                      {t}
                    </button>
                  ))}
                </div>
              </FormField>
            )}
            <button onClick={addTerm} disabled={saving || !newTerm.term || !newTerm.definition} className="btn-primary">
              {saving ? "Saving…" : "Save as Draft"}
            </button>
          </motion.div>
        ) : (
          <div className="space-y-3 max-w-4xl">
            {loading ? (
              <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="skeleton h-20 rounded-xl" />)}</div>
            ) : filtered.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon"><BookOpen size={20} /></div>
                <div className="text-sm font-semibold" style={{ color: "var(--muted-foreground)" }}>
                  {tab === "pending" ? "No terms pending review" : "No terms found"}
                </div>
              </div>
            ) : (
              filtered.map((term, i) => {
                const s = STATUS_BADGE[term.status] ?? STATUS_BADGE.DRAFT
                const isExpanded = expandedId === term.termId
                return (
                  <motion.div key={term.termId} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                    className="glass-card overflow-hidden">
                    <button className="w-full flex items-start gap-4 p-4 text-left"
                      onClick={() => setExpandedId(isExpanded ? null : term.termId)}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-base font-semibold" style={{ color: "var(--foreground)" }}>{term.term}</span>
                          <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full" style={{ background: s.bg, color: s.text, border: `1px solid ${s.text}30` }}>
                            {s.icon} {s.label}
                          </span>
                          <span className="domain-chip text-xs" style={{ color: term.domainColor, borderColor: `${term.domainColor}40`, background: `${term.domainColor}14` }}>
                            {term.domainIcon} {term.domainName}
                          </span>
                        </div>
                        <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>{term.definition?.slice(0, 120)}{(term.definition?.length ?? 0) > 120 ? "…" : ""}</p>
                        {term.linkedTables?.length > 0 && (
                          <div className="flex items-center gap-1 mt-2 flex-wrap">
                            {term.linkedTables.slice(0, 4).map((t, i) => (
                              <span key={i} className="text-xs px-2 py-0.5 rounded font-mono" style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>{t}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      {isExpanded ? <ChevronUp size={14} style={{ color: "var(--dim-foreground)", flexShrink: 0 }} /> : <ChevronDown size={14} style={{ color: "var(--dim-foreground)", flexShrink: 0 }} />}
                    </button>

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                          className="border-t px-4 pb-4 pt-3 space-y-3" style={{ borderColor: "var(--border-subtle)", overflow: "hidden" }}>
                          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>{term.definition}</p>
                          <div className="grid grid-cols-3 gap-3 text-xs">
                            <div><span style={{ color: "var(--dim-foreground)" }}>Owner:</span> <span style={{ color: "var(--foreground)" }}>{term.ownerEmail || "—"}</span></div>
                            <div><span style={{ color: "var(--dim-foreground)" }}>Created by:</span> <span style={{ color: "var(--foreground)" }}>{term.createdBy || "—"}</span></div>
                            <div><span style={{ color: "var(--dim-foreground)" }}>Updated:</span> <span style={{ color: "var(--foreground)" }}>{term.updatedAt ? new Date(term.updatedAt).toLocaleDateString() : "—"}</span></div>
                          </div>
                          {term.reviewNote && (
                            <div className="rounded-lg px-3 py-2 text-xs" style={{ background: "rgba(210,153,34,0.1)", border: "1px solid rgba(210,153,34,0.3)", color: "#D29922" }}>
                              Reviewer note: {term.reviewNote}
                            </div>
                          )}
                          {/* Workflow actions */}
                          <div className="flex items-center gap-2 pt-1">
                            {term.status === "DRAFT" && (
                              <button onClick={() => doAction(term.termId, "submit")} disabled={acting === term.termId}
                                className="btn-primary text-xs py-1.5 px-3">
                                {acting === term.termId ? "Submitting…" : "Submit for Approval"}
                              </button>
                            )}
                            {term.status === "PENDING_APPROVAL" && (
                              <>
                                <button onClick={() => doAction(term.termId, "approve", actionNote)} disabled={acting === term.termId}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: "rgba(63,185,80,0.15)", color: "#3FB950", border: "1px solid rgba(63,185,80,0.3)" }}>
                                  <Check size={11} /> Approve
                                </button>
                                <div className="flex items-center gap-1 flex-1">
                                  <input type="text" placeholder="Rejection note (optional)" value={actionNote} onChange={e => setActionNote(e.target.value)}
                                    className="search-input text-xs flex-1" style={{ padding: "6px 10px" }} />
                                  <button onClick={() => doAction(term.termId, "reject", actionNote)} disabled={acting === term.termId}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0" style={{ background: "rgba(248,81,73,0.12)", color: "#F85149", border: "1px solid rgba(248,81,73,0.3)" }}>
                                    <X size={11} /> Reject
                                  </button>
                                </div>
                              </>
                            )}
                            {term.status === "PUBLISHED" && (
                              <span className="flex items-center gap-1 text-xs" style={{ color: "#3FB950" }}><Check size={11} /> Published</span>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )
              })
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--muted-foreground)" }}>{label}</label>
      {children}
    </div>
  )
}

export default function GlossaryPage() {
  return (
    <Suspense fallback={<div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',color:'var(--muted-foreground)',fontSize:14}}>Loading...</div>}>
      <GlossaryContent />
    </Suspense>
  )
}
