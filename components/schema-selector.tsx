"use client"

import { useState, useCallback, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Database, ChevronDown, Check, Loader2 } from "lucide-react"

interface SchemaSelectorProps {
  databases?: string[]
  schemas?: Record<string, string[]>
  activeDb: string
  activeSchema: string
}

export function SchemaSelector({ databases: initialDbs = [], schemas: initialSchemas = {}, activeDb, activeSchema }: SchemaSelectorProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [selectedDb, setSelectedDb] = useState(activeDb)
  const [loadingDbs, setLoadingDbs] = useState(false)
  const [loadingSchemas, setLoadingSchemas] = useState<Record<string, boolean>>({})
  const [localDbs, setLocalDbs] = useState<string[]>(initialDbs)
  const [localSchemas, setLocalSchemas] = useState<Record<string, string[]>>(initialSchemas)

  // Fetch databases on first open if the initial list is empty
  const loadDatabases = useCallback(async () => {
    if (localDbs.length > 0) return
    setLoadingDbs(true)
    try {
      const r = await fetch("/api/schema")
      const data = await r.json()
      setLocalDbs(data.databases ?? [])
    } finally {
      setLoadingDbs(false)
    }
  }, [localDbs.length])

  const loadSchemas = useCallback(async (db: string) => {
    if (localSchemas[db]) return
    setLoadingSchemas((s) => ({ ...s, [db]: true }))
    try {
      const r = await fetch(`/api/schema?db=${encodeURIComponent(db)}`)
      const data = await r.json()
      setLocalSchemas((s) => ({ ...s, [db]: data.schemas ?? [] }))
    } finally {
      setLoadingSchemas((s) => ({ ...s, [db]: false }))
    }
  }, [localSchemas])

  const handleOpen = () => {
    setOpen(!open)
    if (!open) loadDatabases()
  }

  const select = (db: string, schema: string) => {
    setOpen(false)
    router.push(`/?db=${encodeURIComponent(db)}&schema=${encodeURIComponent(schema)}`)
  }

  const current = activeDb && activeSchema ? `${activeDb}.${activeSchema}` : "Select schema…"

  return (
    <div className="relative">
      <button
        onClick={handleOpen}
        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          color: "var(--foreground)",
          minWidth: 220,
          maxWidth: 320,
        }}
      >
        <Database size={13} style={{ color: "var(--brand-primary)", flexShrink: 0 }} />
        <span className="truncate flex-1 text-left font-mono text-xs">{current}</span>
        <ChevronDown size={12} style={{ color: "var(--muted-foreground)", flexShrink: 0 }} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className="absolute top-full left-0 mt-1 z-50 rounded-lg overflow-hidden"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              boxShadow: "0 16px 48px rgba(0,0,0,0.6)",
              width: 320,
              maxHeight: 400,
              overflowY: "auto",
            }}
          >
            {loadingDbs ? (
              <div className="flex items-center gap-2 px-4 py-3 text-xs" style={{ color: "var(--muted-foreground)" }}>
                <Loader2 size={12} className="animate-spin" /> Loading databases…
              </div>
            ) : localDbs.length === 0 ? (
              <div className="px-4 py-3 text-xs" style={{ color: "var(--dim-foreground)" }}>
                No databases found. Check permissions.
              </div>
            ) : (
              localDbs.map((db) => (
                <div key={db}>
                  <button
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider transition-colors"
                    style={{ color: "var(--muted-foreground)" }}
                    onClick={() => {
                      setSelectedDb(db === selectedDb ? "" : db)
                      loadSchemas(db)
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "var(--surface-hover)" }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent" }}
                  >
                    <Database size={11} style={{ color: "var(--brand-primary)" }} />
                    {db}
                    <ChevronDown size={11} className={`ml-auto transition-transform ${selectedDb === db ? "rotate-180" : ""}`} />
                  </button>
                  {selectedDb === db && (
                    <div style={{ paddingLeft: 20 }}>
                      {loadingSchemas[db] && (
                        <div className="flex items-center gap-2 px-3 py-2 text-xs" style={{ color: "var(--dim-foreground)" }}>
                          <Loader2 size={10} className="animate-spin" /> Loading…
                        </div>
                      )}
                      {(localSchemas[db] ?? [])
                        .filter((s) => s !== "INFORMATION_SCHEMA")
                        .map((schema) => (
                          <button
                            key={schema}
                            className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm rounded transition-colors"
                            style={{ color: "var(--foreground)" }}
                            onClick={() => select(db, schema)}
                            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--surface-hover)" }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent" }}
                          >
                            {db === activeDb && schema === activeSchema && (
                              <Check size={12} style={{ color: "var(--brand-primary)" }} />
                            )}
                            <span className="font-mono text-xs">{schema}</span>
                          </button>
                        ))}
                      {!loadingSchemas[db] && (localSchemas[db] ?? []).filter(s => s !== "INFORMATION_SCHEMA").length === 0 && (
                        <div className="px-3 py-2 text-xs" style={{ color: "var(--dim-foreground)" }}>No schemas found</div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}
