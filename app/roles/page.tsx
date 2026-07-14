"use client"

import { Suspense, useState, useEffect } from "react"
import { motion } from "framer-motion"
import { Shield, Search, ExternalLink, ChevronRight, Users, Database, BookOpen, Eye } from "lucide-react"

interface Grant { roleName: string; privilege: string; grantedBy: string; grantedOn: string; sailpointUrl: string }
interface DomainRole { name: string; icon: string; sailpointRole: string; ownerEmail: string; sailpointUrl: string }

type Mode = "table" | "role" | "domains"

function RolesContent() {
  const [sailpointBase, setSailpointBase] = useState("")

  const [mode, setMode] = useState<Mode>("table")
  const [selectedTable, setSelectedTable] = useState("")
  const [selectedRole, setSelectedRole] = useState("")
  const [tableNames, setTableNames] = useState<string[]>([])
  const [allRoles, setAllRoles] = useState<string[]>([])
  const [grants, setGrants] = useState<Grant[]>([])
  const [roleTables, setRoleTables] = useState<{ db: string; schema: string; table: string }[]>([])
  const [domainRoles, setDomainRoles] = useState<DomainRole[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetch("/api/assets?limit=500")
      .then(r => r.json()).then(d => setTableNames((d.assets ?? []).map((t: { tableName: string }) => t.tableName))).catch(() => {})
    fetch("/api/roles").then(r => r.json()).then(d => setAllRoles(d.roles ?? [])).catch(() => {})
    fetch(`/api/roles?mode=domains&sailpoint=${encodeURIComponent(sailpointBase)}`).then(r => r.json()).then(d => setDomainRoles(d.domains ?? [])).catch(() => {})
  }, [sailpointBase])

  const lookupTable = async () => {
    if (!selectedTable) return
    setLoading(true)
    try {
      const d = await fetch(`/api/roles?mode=table&table=${encodeURIComponent(selectedTable)}&sailpoint=${encodeURIComponent(sailpointBase)}`).then(r => r.json())
      setGrants(d.grants ?? [])
    } finally { setLoading(false) }
  }

  const lookupRole = async () => {
    if (!selectedRole) return
    setLoading(true)
    try {
      const d = await fetch(`/api/roles?mode=role&role=${encodeURIComponent(selectedRole)}`).then(r => r.json())
      setRoleTables(d.tables ?? [])
    } finally { setLoading(false) }
  }

  const selectRoles = grants.filter(g => g.privilege === "SELECT")
  const writeRoles = grants.filter(g => ["INSERT","UPDATE","DELETE"].includes(g.privilege))

  return (
    <div className="flex flex-col" style={{ minHeight: "100vh" }}>
      <div className="shrink-0 flex items-center gap-3 px-8 py-4 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <Shield size={18} style={{ color: "var(--brand-primary)" }} />
        <h1 className="text-lg font-bold" style={{ color: "var(--foreground)" }}>Role Explorer</h1>
        <div className="ml-auto flex items-center gap-2">
          <input type="text" placeholder="SailPoint base URL (optional)" value={sailpointBase}
            onChange={e => setSailpointBase(e.target.value)}
            className="text-xs px-3 py-2 rounded-lg" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none", width: 280 }} />
        </div>
      </div>

      {/* Mode toggle */}
      <div className="shrink-0 flex border-b px-8" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        {([["table", "What role for table X?", Database], ["role", "What can role X see?", Eye], ["domains", "Domain Access Guide", BookOpen]] as [Mode, string, React.ComponentType<{size?: number}>][]).map(([m, label, Icon]) => (
          <button key={m} onClick={() => setMode(m)} className="flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-all"
            style={{ borderColor: mode === m ? "var(--brand-primary)" : "transparent", color: mode === m ? "var(--brand-primary)" : "var(--muted-foreground)" }}>
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      <div className="flex-1 p-8 overflow-y-auto">
        {mode === "table" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-3xl space-y-6">
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
              Find out which roles grant access to a specific table, then request access via SailPoint.
            </p>
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--dim-foreground)" }} />
                <input
                  list="table-list" value={selectedTable} onChange={e => setSelectedTable(e.target.value)}
                  placeholder="Select or type a table name…"
                  className="search-input" />
                <datalist id="table-list">{tableNames.map(t => <option key={t} value={t} />)}</datalist>
              </div>
              <button onClick={lookupTable} disabled={!selectedTable || loading} className="btn-primary">
                {loading ? "Looking up…" : "Look Up"} <ChevronRight size={14} />
              </button>
            </div>

            {grants.length > 0 && (
              <div className="space-y-4">
                {selectRoles.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: "var(--muted-foreground)" }}>
                      Roles with SELECT access ({selectRoles.length})
                    </h3>
                    <div className="space-y-2">
                      {selectRoles.map((g, i) => (
                        <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}
                          className="glass-card flex items-center gap-4 p-4" style={{ display: "flex" }}>
                          <div className="flex items-center justify-center rounded-lg shrink-0"
                            style={{ width: 40, height: 40, background: "rgba(56,139,253,0.12)", border: "1px solid rgba(56,139,253,0.2)" }}>
                            <Shield size={18} style={{ color: "var(--brand-primary)" }} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-mono font-semibold text-sm" style={{ color: "var(--foreground)" }}>{g.roleName}</div>
                            <div className="text-xs mt-0.5" style={{ color: "var(--dim-foreground)" }}>
                              {g.privilege} • {g.grantedBy ? `Granted by ${g.grantedBy}` : ""}
                            </div>
                          </div>
                          {g.sailpointUrl ? (
                            <a href={g.sailpointUrl} target="_blank" rel="noopener noreferrer"
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
                              style={{ background: "rgba(56,139,253,0.15)", color: "var(--brand-accent)", border: "1px solid rgba(56,139,253,0.3)" }}>
                              Request via SailPoint <ExternalLink size={10} />
                            </a>
                          ) : (
                            <span className="text-xs" style={{ color: "var(--dim-foreground)" }}>Set SailPoint URL above</span>
                          )}
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}
                {writeRoles.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: "var(--muted-foreground)" }}>Write Access Roles</h3>
                    <div className="flex flex-wrap gap-2">
                      {writeRoles.map((g, i) => (
                        <span key={i} className="text-xs px-2.5 py-1 rounded font-mono"
                          style={{ background: "rgba(248,81,73,0.1)", color: "#F85149", border: "1px solid rgba(248,81,73,0.2)" }}>
                          {g.roleName} ({g.privilege})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {grants.length === 0 && <div className="empty-state"><div className="text-sm">No grants found</div></div>}
              </div>
            )}
          </motion.div>
        )}

        {mode === "role" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-3xl space-y-6">
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
              See all tables a specific role can access in this schema.
            </p>
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--dim-foreground)" }} />
                <input list="role-list" value={selectedRole} onChange={e => setSelectedRole(e.target.value)}
                  placeholder="Select or type a role name…" className="search-input" />
                <datalist id="role-list">{allRoles.map(r => <option key={r} value={r} />)}</datalist>
              </div>
              <button onClick={lookupRole} disabled={!selectedRole || loading} className="btn-primary">
                {loading ? "Looking up…" : "Look Up"} <ChevronRight size={14} />
              </button>
            </div>
            {roleTables.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: "var(--muted-foreground)" }}>
                  {roleTables.length} tables accessible to <span style={{ color: "var(--brand-primary)" }}>{selectedRole}</span>
                </h3>
                <div className="glass-card overflow-hidden">
                  {roleTables.slice(0, 50).map((t, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-2.5 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                      <Database size={12} style={{ color: "var(--brand-primary)", flexShrink: 0 }} />
                      <span className="font-mono text-xs" style={{ color: "var(--muted-foreground)" }}>{t.db}.{t.schema}</span>
                      <span className="font-mono text-sm font-semibold flex-1" style={{ color: "var(--foreground)" }}>{t.table}</span>
                    </div>
                  ))}
                  {roleTables.length > 50 && <div className="px-4 py-2 text-xs text-center" style={{ color: "var(--dim-foreground)" }}>+{roleTables.length - 50} more</div>}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {mode === "domains" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-3xl space-y-4">
            <p className="text-sm mb-5" style={{ color: "var(--muted-foreground)" }}>
              Quick reference: which SailPoint role to request for each data domain.
            </p>
            {domainRoles.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon"><Users size={20} /></div>
                <div className="text-sm font-semibold" style={{ color: "var(--muted-foreground)" }}>No domain roles configured</div>
                <div className="text-xs" style={{ color: "var(--dim-foreground)" }}>Set SAILPOINT_ROLE in the CATALOG_DOMAINS table</div>
              </div>
            ) : (
              <div className="glass-card overflow-hidden">
                <div className="grid grid-cols-4 px-4 py-2.5 border-b text-xs font-bold uppercase tracking-wider"
                  style={{ borderColor: "var(--border)", color: "var(--muted-foreground)", background: "var(--surface-2)" }}>
                  <div>Domain</div><div>SailPoint Role</div><div>Owner</div><div>Request</div>
                </div>
                {domainRoles.map((d, i) => (
                  <div key={i} className="grid grid-cols-4 items-center px-4 py-3 border-b" style={{ borderColor: "var(--border-subtle)" }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "var(--surface-hover)" }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent" }}>
                    <div className="flex items-center gap-2 text-sm font-medium" style={{ color: "var(--foreground)" }}>
                      {d.icon} {d.name}
                    </div>
                    <div className="font-mono text-xs" style={{ color: "var(--muted-foreground)" }}>{d.sailpointRole}</div>
                    <div className="text-xs" style={{ color: "var(--dim-foreground)" }}>{d.ownerEmail || "—"}</div>
                    <div>
                      {d.sailpointUrl ? (
                        <a href={d.sailpointUrl} target="_blank" rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs" style={{ color: "var(--brand-primary)" }}>
                          Request Access <ExternalLink size={10} />
                        </a>
                      ) : <span className="text-xs" style={{ color: "var(--dim-foreground)" }}>—</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  )
}



export default function RolesPage() {
  return (
    <Suspense fallback={<div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',color:'var(--muted-foreground)',fontSize:14}}>Loading...</div>}>
      <RolesContent />
    </Suspense>
  )
}
