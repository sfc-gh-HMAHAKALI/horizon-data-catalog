"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { BookOpen, Plus, Search, ChevronDown, ChevronUp, Check, X, AlertCircle, Clock, Edit3, Trash2, Send, Upload, Sparkles, Link2 } from "lucide-react"

interface LinkedColumn { table: string; column: string; confidence: string; reason?: string }

interface GlossaryTerm {
  termId: string; term: string; definition: string; status: string
  ownerEmail: string; reviewer: string; reviewNote: string
  linkedDb: string; linkedSchema: string; linkedTables: string[]
  linkedColumns: LinkedColumn[]
  domainName: string; domainIcon: string; domainColor: string
  createdBy: string; updatedAt: string
}

const STATUS_BADGE: Record<string, { bg: string; text: string; label: string; icon: React.ReactNode }> = {
  DRAFT:            { bg: "rgba(100,116,139,0.15)", text: "#94A3B8", label: "Draft",            icon: <Clock size={10} /> },
  PENDING_APPROVAL: { bg: "rgba(210,153,34,0.15)",  text: "#D29922", label: "Pending Approval", icon: <AlertCircle size={10} /> },
  PUBLISHED:        { bg: "rgba(63,185,80,0.15)",   text: "#3FB950", label: "Published",        icon: <Check size={10} /> },
}

const CONFIDENCE_COLORS: Record<string, { bg: string; text: string }> = {
  high:   { bg: "rgba(63,185,80,0.12)", text: "#3FB950" },
  medium: { bg: "rgba(210,153,34,0.12)", text: "#D29922" },
  low:    { bg: "rgba(139,148,158,0.12)", text: "#8B949E" },
}

function GlossaryContent() {

  const [terms, setTerms] = useState<GlossaryTerm[]>([])
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<"all" | "pending" | "mine" | "add" | "import">("all")
  const [keyword, setKeyword] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [domainFilter, setDomainFilter] = useState("")
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [collapsedDomains, setCollapsedDomains] = useState<string[]>([])
  const [expandedDomains, setExpandedDomains] = useState<string[]>([])
  const [actionNote, setActionNote] = useState("")
  const [acting, setActing] = useState<string | null>(null)

  // Edit mode
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ term: "", definition: "", ownerEmail: "" })

  // Add term form state
  const [newTerm, setNewTerm] = useState({ term: "", definition: "", ownerEmail: "", linkedTables: [] as string[] })
  const [tableNames, setTableNames] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [tableSearch, setTableSearch] = useState("")

  // Import state
  const [importContent, setImportContent] = useState("")
  const [importParsing, setImportParsing] = useState(false)
  const [importPreview, setImportPreview] = useState<Array<{ term: string; definition: string; domain: string | null; owner: string | null }> | null>(null)
  const [importConfirming, setImportConfirming] = useState(false)
  const [importResult, setImportResult] = useState<{ success?: boolean; inserted?: number; error?: string } | null>(null)

  // Auto-link state
  const [suggestingFor, setSuggestingFor] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<LinkedColumn[]>([])
  const [suggestLoading, setSuggestLoading] = useState(false)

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

  const deleteTerm = async (termId: string) => {
    if (!confirm("Delete this term permanently?")) return
    setActing(termId)
    try {
      await fetch(`/api/glossary/${termId}`, { method: "DELETE" })
      loadTerms()
    } finally { setActing(null) }
  }

  const saveEdit = async (termId: string) => {
    setActing(termId)
    try {
      await fetch(`/api/glossary/${termId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      })
      setEditingId(null)
      loadTerms()
    } finally { setActing(null) }
  }

  const startEdit = (term: GlossaryTerm) => {
    setEditingId(term.termId)
    setEditForm({ term: term.term, definition: term.definition, ownerEmail: term.ownerEmail })
    setExpandedId(term.termId)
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

  // ── Import handlers ──
  const parseImport = async () => {
    if (!importContent.trim()) return
    setImportParsing(true)
    setImportResult(null)
    try {
      const res = await fetch("/api/glossary/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "parse", content: importContent }),
      })
      const d = await res.json()
      if (d.error) { setImportResult({ error: d.error }); return }
      setImportPreview(d.terms ?? [])
    } catch (e) {
      setImportResult({ error: e instanceof Error ? e.message : "Parse failed" })
    } finally { setImportParsing(false) }
  }

  const confirmImport = async () => {
    if (!importPreview?.length) return
    setImportConfirming(true)
    try {
      const res = await fetch("/api/glossary/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "confirm", terms: importPreview }),
      })
      const d = await res.json()
      if (d.success) {
        setImportResult({ success: true, inserted: d.inserted })
        setImportPreview(null)
        setImportContent("")
        loadTerms()
      } else {
        setImportResult({ error: d.error })
      }
    } finally { setImportConfirming(false) }
  }

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) readFile(file)
  }

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) readFile(file)
  }

  const readFile = (file: File) => {
    const isExcel = file.name.endsWith(".xlsx") || file.name.endsWith(".xls")
    if (isExcel) {
      const reader = new FileReader()
      reader.onload = async (e) => {
        const data = new Uint8Array(e.target?.result as ArrayBuffer)
        const { read, utils } = await import("xlsx")
        const wb = read(data, { type: "array" })
        const csv = utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]])
        setImportContent(csv)
        setImportPreview(null)
        setImportResult(null)
      }
      reader.readAsArrayBuffer(file)
    } else {
      const reader = new FileReader()
      reader.onload = (e) => {
        setImportContent(String(e.target?.result ?? ""))
        setImportPreview(null)
        setImportResult(null)
      }
      reader.readAsText(file)
    }
  }

  // ── Auto-link handler ──
  const suggestLinks = async (term: GlossaryTerm) => {
    setSuggestingFor(term.termId)
    setSuggestLoading(true)
    setSuggestions([])
    try {
      const res = await fetch("/api/glossary/suggest-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ term: term.term, definition: term.definition }),
      })
      const d = await res.json()
      setSuggestions(d.suggestions ?? [])
    } catch { /* silent */ }
    finally { setSuggestLoading(false) }
  }

  const acceptSuggestions = async (termId: string, accepted: LinkedColumn[]) => {
    setActing(termId)
    try {
      // Also update linked tables from the accepted columns
      const linkedTables = [...new Set(accepted.map(c => c.table))]
      await fetch(`/api/glossary/${termId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linkedTables, linkedColumns: accepted }),
      })
      setSuggestingFor(null)
      setSuggestions([])
      loadTerms()
    } finally { setActing(null) }
  }

  // Compute unique domains for filtering
  const domains = [...new Set(terms.map(t => t.domainName))].sort()

  const filtered = terms.filter(t => {
    if (tab === "pending") return t.status === "PENDING_APPROVAL"
    if (tab === "mine") return t.ownerEmail?.toLowerCase().includes("current") || t.createdBy?.toLowerCase().includes("john")
    if (domainFilter && t.domainName !== domainFilter) return false
    return true
  })

  const pendingCount = terms.filter(t => t.status === "PENDING_APPROVAL").length
  const draftCount = terms.filter(t => t.status === "DRAFT").length
  const publishedCount = terms.filter(t => t.status === "PUBLISHED").length

  const filteredTableNames = tableSearch
    ? tableNames.filter(t => t.toLowerCase().includes(tableSearch.toLowerCase()))
    : tableNames

  return (
    <div className="flex flex-col" style={{ minHeight: "100vh" }}>
      {/* Header */}
      <div className="shrink-0 flex items-center gap-3 px-8 py-4 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <BookOpen size={18} style={{ color: "var(--brand-primary)" }} />
        <h1 className="text-lg font-bold" style={{ color: "var(--foreground)" }}>Business Glossary</h1>
        <div className="flex items-center gap-2 ml-3">
          <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(63,185,80,0.12)", color: "#3FB950" }}>{publishedCount} published</span>
          {pendingCount > 0 && <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(210,153,34,0.12)", color: "#D29922" }}>{pendingCount} pending</span>}
          {draftCount > 0 && <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(100,116,139,0.12)", color: "#94A3B8" }}>{draftCount} draft</span>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {domains.length > 1 && (
            <select value={domainFilter} onChange={e => setDomainFilter(e.target.value)}
              className="text-xs px-3 py-2 rounded-lg" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}>
              <option value="">All domains</option>
              {domains.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          )}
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
        {(["all", "pending", "mine", "add", "import"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className="px-4 py-3 text-sm font-medium border-b-2 transition-all capitalize"
            style={{ borderColor: tab === t ? "var(--brand-primary)" : "transparent", color: tab === t ? "var(--brand-primary)" : "var(--muted-foreground)" }}>
            {t === "add" ? <span className="flex items-center gap-1.5"><Plus size={13} /> Add Term</span>
              : t === "import" ? <span className="flex items-center gap-1.5"><Upload size={13} /> Import</span>
              : t === "pending" ? <>Pending Review{pendingCount > 0 && <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-xs" style={{ background: "rgba(210,153,34,0.15)", color: "#D29922" }}>{pendingCount}</span>}</>
              : t === "mine" ? "My Terms"
              : "All"}
          </button>
        ))}
      </div>

      <div className="flex-1 p-8 overflow-y-auto">
        {/* ── Import Tab ── */}
        {tab === "import" && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-5">
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles size={16} style={{ color: "#A371F7" }} />
                <h2 className="text-base font-semibold" style={{ color: "var(--foreground)" }}>Cortex-Powered Import</h2>
              </div>
              <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                Upload any file (CSV, JSON, data.world export, markdown, plain text) and Cortex AI will parse it into glossary terms.
              </p>

              {/* Drop zone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleFileDrop}
                className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all"
                style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}
                onClick={() => document.getElementById("import-file-input")?.click()}
              >
                <Upload size={24} style={{ color: "var(--dim-foreground)", margin: "0 auto 8px" }} />
                <p className="text-sm font-medium" style={{ color: "var(--muted-foreground)" }}>Drop a file here or click to browse</p>
                <p className="text-xs mt-1" style={{ color: "var(--dim-foreground)" }}>CSV, JSON, TXT, MD, XLSX, data.world exports</p>
                <input id="import-file-input" type="file" className="hidden" accept=".csv,.json,.txt,.md,.tsv,.xlsx" onChange={handleFileInput} />
              </div>

              {/* Or paste directly */}
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--muted-foreground)" }}>Or paste content directly:</label>
                <textarea rows={6} value={importContent} onChange={e => { setImportContent(e.target.value); setImportPreview(null); setImportResult(null) }}
                  placeholder="Paste your glossary content here — any format works (CSV, JSON, plain text list)…"
                  className="w-full px-3 py-2 rounded-lg text-sm resize-y font-mono"
                  style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }} />
              </div>

              <button onClick={parseImport} disabled={importParsing || !importContent.trim()}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold"
                style={{ background: "rgba(163,113,247,0.15)", color: "#A371F7", border: "1px solid rgba(163,113,247,0.3)", opacity: (!importContent.trim() || importParsing) ? 0.5 : 1 }}>
                <Sparkles size={13} /> {importParsing ? "Cortex is parsing…" : "Parse with Cortex"}
              </button>

              {importResult?.error && (
                <div className="rounded-lg p-3 flex items-start gap-2" style={{ background: "rgba(248,81,73,0.08)", border: "1px solid rgba(248,81,73,0.2)" }}>
                  <AlertCircle size={14} style={{ color: "#F85149", marginTop: 1 }} />
                  <span className="text-xs" style={{ color: "#F85149" }}>{importResult.error}</span>
                </div>
              )}
              {importResult?.success && (
                <div className="rounded-lg p-3 flex items-start gap-2" style={{ background: "rgba(63,185,80,0.08)", border: "1px solid rgba(63,185,80,0.2)" }}>
                  <Check size={14} style={{ color: "#3FB950", marginTop: 1 }} />
                  <span className="text-xs" style={{ color: "#3FB950" }}>Successfully imported {importResult.inserted} terms as drafts.</span>
                </div>
              )}
            </div>

            {/* Preview table */}
            {importPreview && importPreview.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>Preview ({importPreview.length} terms detected)</h3>
                  <button onClick={confirmImport} disabled={importConfirming}
                    className="btn-primary text-xs py-1.5 px-4">
                    {importConfirming ? "Importing…" : `Import All as Draft`}
                  </button>
                </div>
                <div className="overflow-x-auto rounded-lg" style={{ border: "1px solid var(--border)" }}>
                  <table className="w-full text-xs">
                    <thead>
                      <tr style={{ background: "var(--surface-2)" }}>
                        <th className="text-left px-3 py-2 font-semibold" style={{ color: "var(--muted-foreground)" }}>Term</th>
                        <th className="text-left px-3 py-2 font-semibold" style={{ color: "var(--muted-foreground)" }}>Definition</th>
                        <th className="text-left px-3 py-2 font-semibold" style={{ color: "var(--muted-foreground)" }}>Domain</th>
                        <th className="text-left px-3 py-2 font-semibold" style={{ color: "var(--muted-foreground)" }}>Owner</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importPreview.map((t, i) => (
                        <tr key={i} style={{ borderTop: "1px solid var(--border-subtle)" }}>
                          <td className="px-3 py-2 font-semibold" style={{ color: "var(--foreground)" }}>{t.term}</td>
                          <td className="px-3 py-2" style={{ color: "var(--muted-foreground)", maxWidth: 300 }}>{t.definition.slice(0, 80)}{t.definition.length > 80 ? "…" : ""}</td>
                          <td className="px-3 py-2" style={{ color: "var(--dim-foreground)" }}>{t.domain || "—"}</td>
                          <td className="px-3 py-2" style={{ color: "var(--dim-foreground)" }}>{t.owner || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}

        {/* ── Add Term Tab ── */}
        {tab === "add" && (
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
                <input type="text" placeholder="Search tables…" value={tableSearch} onChange={e => setTableSearch(e.target.value)}
                  className="search-input mb-2 text-xs" style={{ paddingLeft: 14 }} />
                <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
                  {filteredTableNames.slice(0, 50).map(t => (
                    <button key={t} onClick={() => setNewTerm(p => ({ ...p, linkedTables: p.linkedTables.includes(t) ? p.linkedTables.filter(x => x !== t) : [...p.linkedTables, t] }))}
                      className="text-xs px-2.5 py-1 rounded-lg font-mono transition-all"
                      style={{ background: newTerm.linkedTables.includes(t) ? "rgba(56,139,253,0.15)" : "var(--surface-2)", color: newTerm.linkedTables.includes(t) ? "var(--brand-accent)" : "var(--muted-foreground)", border: `1px solid ${newTerm.linkedTables.includes(t) ? "rgba(56,139,253,0.3)" : "var(--border)"}` }}>
                      {t}
                    </button>
                  ))}
                </div>
                {newTerm.linkedTables.length > 0 && (
                  <div className="mt-2 text-xs" style={{ color: "var(--brand-primary)" }}>{newTerm.linkedTables.length} table{newTerm.linkedTables.length !== 1 ? "s" : ""} selected</div>
                )}
              </FormField>
            )}
            <button onClick={addTerm} disabled={saving || !newTerm.term || !newTerm.definition} className="btn-primary">
              {saving ? "Saving…" : "Save as Draft"}
            </button>
          </motion.div>
        )}

        {/* ── Term List (grouped by domain) ── */}
        {tab !== "add" && tab !== "import" && (
          <div className="space-y-4 max-w-4xl">
            {loading ? (
              <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="skeleton h-20 rounded-xl" />)}</div>
            ) : filtered.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon"><BookOpen size={20} /></div>
                <div className="text-sm font-semibold" style={{ color: "var(--muted-foreground)" }}>
                  {tab === "pending" ? "No terms pending review" : tab === "mine" ? "No terms owned by you" : "No terms found"}
                </div>
                {tab === "all" && (
                  <div className="flex gap-2 mt-3">
                    <button onClick={() => setTab("add")} className="btn-primary text-xs">Create a term</button>
                    <button onClick={() => setTab("import")} className="text-xs px-3 py-1.5 rounded-lg font-medium"
                      style={{ background: "rgba(163,113,247,0.12)", color: "#A371F7", border: "1px solid rgba(163,113,247,0.3)" }}>
                      Import from file
                    </button>
                  </div>
                )}
              </div>
            ) : (() => {
              // Group terms by domain
              const grouped: Record<string, typeof filtered> = {}
              for (const t of filtered) {
                const d = t.domainName || "Uncategorized"
                if (!grouped[d]) grouped[d] = []
                grouped[d].push(t)
              }
              const domainKeys = Object.keys(grouped).sort((a, b) => grouped[b].length - grouped[a].length)
              return domainKeys.map(domainName => {
                const domainTerms = grouped[domainName]
                const firstTerm = domainTerms[0]
                const isCollapsed = collapsedDomains.includes(domainName)
                const visibleTerms = isCollapsed ? [] : (expandedDomains.includes(domainName) ? domainTerms : domainTerms.slice(0, 5))
                return (
                  <div key={domainName} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
                    {/* Domain header */}
                    <button onClick={() => setCollapsedDomains(prev => prev.includes(domainName) ? prev.filter(d => d !== domainName) : [...prev, domainName])}
                      className="w-full flex items-center gap-3 p-4 text-left transition-colors"
                      style={{ background: isCollapsed ? "var(--surface)" : "var(--surface-2)" }}>
                      <span style={{ fontSize: 16 }}>{firstTerm?.domainIcon || "📁"}</span>
                      <span className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{domainName}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: `${firstTerm?.domainColor || "#29B5E8"}18`, color: firstTerm?.domainColor || "#29B5E8" }}>
                        {domainTerms.length} term{domainTerms.length !== 1 ? "s" : ""}
                      </span>
                      <ChevronDown size={14} style={{ marginLeft: "auto", color: "var(--dim-foreground)", transform: isCollapsed ? "rotate(-90deg)" : "rotate(0deg)", transition: "transform 0.2s" }} />
                    </button>

                    {/* Terms within this domain */}
                    {!isCollapsed && (
                      <div className="space-y-0">
                        {visibleTerms.map((term, i) => {
                const s = STATUS_BADGE[term.status] ?? STATUS_BADGE.DRAFT
                const isExpanded = expandedId === term.termId
                const isEditing = editingId === term.termId
                const isSuggesting = suggestingFor === term.termId
                return (
                  <motion.div key={term.termId} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                    className="glass-card overflow-hidden">
                    <button className="w-full flex items-start gap-4 p-4 text-left"
                      onClick={() => { setExpandedId(isExpanded ? null : term.termId); if (isExpanded) { setEditingId(null); setSuggestingFor(null) } }}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-base font-semibold" style={{ color: "var(--foreground)" }}>{term.term}</span>
                          <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full" style={{ background: s.bg, color: s.text, border: `1px solid ${s.text}30` }}>
                            {s.icon} {s.label}
                          </span>
                          <span className="domain-chip text-xs" style={{ color: term.domainColor, borderColor: `${term.domainColor}40`, background: `${term.domainColor}14` }}>
                            {term.domainIcon} {term.domainName}
                          </span>
                          {term.linkedColumns?.length > 0 && (
                            <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(56,139,253,0.1)", color: "#58A6FF" }}>
                              <Link2 size={9} /> {term.linkedColumns.length} column{term.linkedColumns.length !== 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                        <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>{term.definition?.slice(0, 120)}{(term.definition?.length ?? 0) > 120 ? "…" : ""}</p>
                        {term.linkedTables?.length > 0 && (
                          <div className="flex items-center gap-1 mt-2 flex-wrap">
                            {term.linkedTables.slice(0, 4).map((t, idx) => (
                              <span key={idx} className="text-xs px-2 py-0.5 rounded font-mono" style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>{t}</span>
                            ))}
                            {term.linkedTables.length > 4 && (
                              <span className="text-xs" style={{ color: "var(--dim-foreground)" }}>+{term.linkedTables.length - 4} more</span>
                            )}
                          </div>
                        )}
                      </div>
                      {isExpanded ? <ChevronUp size={14} style={{ color: "var(--dim-foreground)", flexShrink: 0 }} /> : <ChevronDown size={14} style={{ color: "var(--dim-foreground)", flexShrink: 0 }} />}
                    </button>

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                          className="border-t px-4 pb-4 pt-3 space-y-3" style={{ borderColor: "var(--border-subtle)", overflow: "hidden" }}>

                          {isEditing ? (
                            <div className="space-y-3">
                              <FormField label="Term">
                                <input type="text" value={editForm.term} onChange={e => setEditForm(p => ({ ...p, term: e.target.value }))}
                                  className="search-input text-sm" style={{ paddingLeft: 14 }} />
                              </FormField>
                              <FormField label="Definition">
                                <textarea rows={3} value={editForm.definition} onChange={e => setEditForm(p => ({ ...p, definition: e.target.value }))}
                                  className="w-full px-3 py-2 rounded-lg text-sm resize-y"
                                  style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }} />
                              </FormField>
                              <FormField label="Owner Email">
                                <input type="email" value={editForm.ownerEmail} onChange={e => setEditForm(p => ({ ...p, ownerEmail: e.target.value }))}
                                  className="search-input text-sm" style={{ paddingLeft: 14 }} />
                              </FormField>
                              <div className="flex gap-2">
                                <button onClick={() => saveEdit(term.termId)} disabled={acting === term.termId}
                                  className="btn-primary text-xs py-1.5 px-3">{acting === term.termId ? "Saving…" : "Save Changes"}</button>
                                <button onClick={() => setEditingId(null)} className="text-xs px-3 py-1.5 rounded-lg"
                                  style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>Cancel</button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>{term.definition}</p>
                              <div className="grid grid-cols-3 gap-3 text-xs">
                                <div><span style={{ color: "var(--dim-foreground)" }}>Owner:</span> <span style={{ color: "var(--foreground)" }}>{term.ownerEmail || "—"}</span></div>
                                <div><span style={{ color: "var(--dim-foreground)" }}>Created by:</span> <span style={{ color: "var(--foreground)" }}>{term.createdBy || "—"}</span></div>
                                <div><span style={{ color: "var(--dim-foreground)" }}>Updated:</span> <span style={{ color: "var(--foreground)" }}>{term.updatedAt ? new Date(term.updatedAt).toLocaleDateString() : "—"}</span></div>
                              </div>

                              {/* Linked Columns display */}
                              {term.linkedColumns?.length > 0 && (
                                <div className="rounded-lg p-3 space-y-1.5" style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                                  <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: "var(--foreground)" }}>
                                    <Link2 size={11} /> Linked Columns
                                  </div>
                                  {term.linkedColumns.map((lc, idx) => {
                                    const cc = CONFIDENCE_COLORS[lc.confidence] ?? CONFIDENCE_COLORS.low
                                    return (
                                      <div key={idx} className="flex items-center gap-2 text-xs">
                                        <span className="font-mono" style={{ color: "var(--foreground)" }}>{lc.table}.{lc.column}</span>
                                        <span className="px-1.5 py-0.5 rounded" style={{ background: cc.bg, color: cc.text, fontSize: 10 }}>{lc.confidence}</span>
                                        {lc.reason && <span style={{ color: "var(--dim-foreground)" }}>— {lc.reason}</span>}
                                      </div>
                                    )
                                  })}
                                </div>
                              )}

                              {/* Auto-link suggestions panel */}
                              {isSuggesting && (
                                <div className="rounded-lg p-3 space-y-2" style={{ background: "rgba(163,113,247,0.05)", border: "1px solid rgba(163,113,247,0.2)" }}>
                                  <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: "#A371F7" }}>
                                    <Sparkles size={11} /> AI-Suggested Links
                                  </div>
                                  {suggestLoading ? (
                                    <div className="text-xs py-2" style={{ color: "var(--muted-foreground)" }}>Analyzing columns with AI…</div>
                                  ) : suggestions.length === 0 ? (
                                    <div className="text-xs" style={{ color: "var(--dim-foreground)" }}>No matching columns found.</div>
                                  ) : (
                                    <>
                                      {suggestions.map((s, idx) => {
                                        const cc = CONFIDENCE_COLORS[s.confidence] ?? CONFIDENCE_COLORS.low
                                        return (
                                          <div key={idx} className="flex items-center gap-2 text-xs">
                                            <span className="font-mono font-semibold" style={{ color: "var(--foreground)" }}>{s.table}.{s.column}</span>
                                            <span className="px-1.5 py-0.5 rounded" style={{ background: cc.bg, color: cc.text, fontSize: 10 }}>{s.confidence}</span>
                                            {s.reason && <span style={{ color: "var(--dim-foreground)" }}>— {s.reason}</span>}
                                          </div>
                                        )
                                      })}
                                      <div className="flex gap-2 pt-2">
                                        <button onClick={() => acceptSuggestions(term.termId, suggestions)} disabled={acting === term.termId}
                                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
                                          style={{ background: "rgba(63,185,80,0.15)", color: "#3FB950", border: "1px solid rgba(63,185,80,0.3)" }}>
                                          <Check size={10} /> Accept All
                                        </button>
                                        <button onClick={() => acceptSuggestions(term.termId, suggestions.filter(s => s.confidence === "high"))} disabled={acting === term.termId}
                                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                                          style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>
                                          Accept High Only
                                        </button>
                                        <button onClick={() => setSuggestingFor(null)} className="text-xs px-3 py-1.5 rounded-lg"
                                          style={{ color: "var(--dim-foreground)" }}>Dismiss</button>
                                      </div>
                                    </>
                                  )}
                                </div>
                              )}

                              {term.reviewNote && (
                                <div className="rounded-lg px-3 py-2 text-xs" style={{ background: "rgba(210,153,34,0.1)", border: "1px solid rgba(210,153,34,0.3)", color: "#D29922" }}>
                                  Reviewer note: {term.reviewNote}
                                </div>
                              )}

                              {/* Workflow actions */}
                              <div className="flex items-center gap-2 pt-1 flex-wrap">
                                {/* Suggest Links button — available for all terms */}
                                {!isSuggesting && (
                                  <button onClick={() => suggestLinks(term)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                                    style={{ background: "rgba(163,113,247,0.12)", color: "#A371F7", border: "1px solid rgba(163,113,247,0.3)" }}>
                                    <Sparkles size={10} /> Suggest Links
                                  </button>
                                )}

                                {term.status === "DRAFT" && (
                                  <>
                                    <button onClick={() => doAction(term.termId, "submit")} disabled={acting === term.termId}
                                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: "rgba(56,139,253,0.15)", color: "var(--brand-primary)", border: "1px solid rgba(56,139,253,0.3)" }}>
                                      <Send size={10} /> {acting === term.termId ? "Submitting…" : "Submit for Approval"}
                                    </button>
                                    <button onClick={() => startEdit(term)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                                      style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>
                                      <Edit3 size={10} /> Edit
                                    </button>
                                    <button onClick={() => deleteTerm(term.termId)} disabled={acting === term.termId}
                                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                                      style={{ background: "rgba(248,81,73,0.08)", color: "#F85149", border: "1px solid rgba(248,81,73,0.2)" }}>
                                      <Trash2 size={10} /> Delete
                                    </button>
                                  </>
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
                                  <>
                                    <span className="flex items-center gap-1 text-xs" style={{ color: "#3FB950" }}><Check size={11} /> Published</span>
                                    <button onClick={() => startEdit(term)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ml-2"
                                      style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>
                                      <Edit3 size={10} /> Edit
                                    </button>
                                  </>
                                )}
                              </div>
                            </>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )
              })}
                        {/* Show more / less within domain */}
                        {domainTerms.length > 5 && !expandedDomains.includes(domainName) && (
                          <button onClick={() => setExpandedDomains(prev => [...prev, domainName])}
                            className="w-full py-2 text-xs font-medium text-center"
                            style={{ color: "var(--brand-primary)", background: "var(--surface-2)", borderTop: "1px solid var(--border)" }}>
                            Show {domainTerms.length - 5} more terms
                          </button>
                        )}
                        {domainTerms.length > 5 && expandedDomains.includes(domainName) && (
                          <button onClick={() => setExpandedDomains(prev => prev.filter(d => d !== domainName))}
                            className="w-full py-2 text-xs font-medium text-center"
                            style={{ color: "var(--dim-foreground)", background: "var(--surface-2)", borderTop: "1px solid var(--border)" }}>
                            Show less
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            })()}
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
