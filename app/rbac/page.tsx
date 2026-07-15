"use client"

import { useState, useCallback } from "react"
import {
  ReactFlow, Background, Controls, useNodesState,
  useEdgesState, Handle, Position, type Node, type Edge, BackgroundVariant, MarkerType,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { motion, AnimatePresence } from "framer-motion"
import { Shield, Search, Check, X, AlertCircle, AlertTriangle, ChevronRight } from "lucide-react"
import { layoutGraph } from "@/lib/graph-layout"

// Custom node types
function RoleNode({ data }: { data: Record<string, unknown> }) {
  return (
    <div style={{ background: "var(--surface)", border: "2px solid #A371F7", borderRadius: 10, padding: "10px 16px", minWidth: 160, boxShadow: "0 0 12px rgba(163,113,247,0.25)", position: "relative", cursor: "pointer" }}>
      <Handle type="target" position={Position.Top} style={{ background: "#A371F7", width: 8, height: 8 }} />
      <Handle type="source" position={Position.Bottom} style={{ background: "#A371F7", width: 8, height: 8 }} />
      <div style={{ fontSize: 9, color: "#A371F7", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>Role</div>
      <div style={{ fontFamily: "var(--font-geist-mono), monospace", fontWeight: 700, fontSize: 12, color: "var(--foreground)" }}>{String(data.label)}</div>
      {data.grantCount != null && (
        <div style={{ fontSize: 10, color: "#D29922", marginTop: 3 }}>{String(data.grantCount)} total grants</div>
      )}
    </div>
  )
}

function GroupNode({ data }: { data: Record<string, unknown> }) {
  const colors: Record<string, string> = {
    DATABASE: "#58A6FF", SCHEMA: "#79C0FF", TABLE: "#3FB950",
    VIEW: "#56D364", WAREHOUSE: "#D29922", FUNCTION: "#D2A8FF",
    PROCEDURE: "#D2A8FF", ROLE: "#A371F7", APPLICATION: "#F78166",
    MATERIALIZED_VIEW: "#56D364", STAGE: "#79C0FF", OTHER: "#8B949E",
  }
  const color = colors[String(data.objectType)] ?? "#8B949E"
  return (
    <div style={{ background: "var(--surface)", border: `1.5px solid ${color}`, borderRadius: 10, padding: "10px 14px", minWidth: 150, boxShadow: `0 0 8px ${color}33`, position: "relative", cursor: "pointer" }}>
      <Handle type="target" position={Position.Top} style={{ background: color, width: 8, height: 8 }} />
      <Handle type="source" position={Position.Bottom} style={{ background: color, width: 8, height: 8 }} />
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div style={{ width: 8, height: 8, borderRadius: "50%", background: color }} />
        <div style={{ fontSize: 10, color, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5 }}>{String(data.objectType)}</div>
      </div>
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--foreground)", marginTop: 4 }}>{String(data.count)} object{Number(data.count) !== 1 ? "s" : ""}</div>
      {data.items && (
        <div style={{ marginTop: 4, fontSize: 10, color: "var(--muted-foreground)", lineHeight: 1.4 }}>
          {(data.items as string[]).slice(0, 4).map((item, i) => (
            <div key={i} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 150 }}>{item}</div>
          ))}
          {(data.items as string[]).length > 4 && (
            <div style={{ color: "var(--dim-foreground)", fontStyle: "italic" }}>+{(data.items as string[]).length - 4} more</div>
          )}
        </div>
      )}
    </div>
  )
}

function UserNode({ data }: { data: Record<string, unknown> }) {
  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid #3FB950", borderRadius: 10, padding: "10px 14px", minWidth: 150, boxShadow: "0 0 10px rgba(63,185,80,0.2)", position: "relative", cursor: "pointer" }}>
      <Handle type="target" position={Position.Top} style={{ background: "#3FB950", width: 8, height: 8 }} />
      <Handle type="source" position={Position.Bottom} style={{ background: "#3FB950", width: 8, height: 8 }} />
      <div style={{ fontSize: 9, color: "#3FB950", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>User</div>
      <div style={{ fontFamily: "var(--font-geist-mono), monospace", fontWeight: 700, fontSize: 11, color: "var(--foreground)" }}>{String(data.label)}</div>
      {data.roleCount != null && (
        <div style={{ fontSize: 10, color: "#A371F7", marginTop: 2 }}>{String(data.roleCount)} role{Number(data.roleCount) !== 1 ? "s" : ""}</div>
      )}
    </div>
  )
}

function ObjectNode({ data }: { data: Record<string, unknown> }) {
  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid #58A6FF", borderRadius: 8, padding: "8px 14px", minWidth: 140, boxShadow: "0 0 10px rgba(56,139,253,0.2)", position: "relative", cursor: "pointer" }}>
      <Handle type="target" position={Position.Top} style={{ background: "#58A6FF", width: 8, height: 8 }} />
      <Handle type="source" position={Position.Bottom} style={{ background: "#58A6FF", width: 8, height: 8 }} />
      <div style={{ fontSize: 9, color: "#58A6FF", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>{String(data.objectType ?? "Object")}</div>
      <div style={{ fontFamily: "var(--font-geist-mono), monospace", fontWeight: 600, fontSize: 11, color: "var(--foreground)" }}>{String(data.label)}</div>
      {data.privilege && <div style={{ fontSize: 9, color: "#D29922", marginTop: 2 }}>{String(data.privilege)}</div>}
    </div>
  )
}

const NODE_TYPES = { roleNode: RoleNode, userNode: UserNode, objectNode: ObjectNode, groupNode: GroupNode }

function detectSearchType(query: string): "role" | "user" | "asset" {
  if (query.includes("@")) return "user"
  if (query.includes(".")) return "asset"
  return "role"
}

const EXAMPLE_SEARCHES = ["ACCOUNTADMIN", "SYSADMIN", "PUBLIC"]

export default function RbacPage() {
  const [query, setQuery] = useState("")
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])

  // Grant dialog
  const [showGrant, setShowGrant] = useState(false)
  const [grantForm, setGrantForm] = useState({ action: "GRANT", privilege: "SELECT", objectType: "TABLE", objectName: "", roleName: "" })
  const [grantResult, setGrantResult] = useState<{ success?: boolean; error?: string; sql?: string } | null>(null)
  const [granting, setGranting] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState(false)

  // Load suggestions on first focus
  const [suggestionsLoaded, setSuggestionsLoaded] = useState(false)
  const loadSuggestions = useCallback(() => {
    if (suggestionsLoaded) return
    setSuggestionsLoaded(true)
    fetch("/api/rbac?mode=roles")
      .then(r => r.json())
      .then(d => {
        const roles = (d.roles ?? []) as { name: string; owner: string }[]
        setSuggestions(roles.slice(0, 8).map(r => r.name))
      })
      .catch(() => {})
  }, [suggestionsLoaded])

  const doSearch = useCallback(async (searchQuery: string) => {
    const q = searchQuery.trim()
    if (!q) return
    setLoading(true)
    setSearched(true)

    const type = detectSearchType(q)
    const newNodes: Node[] = []
    const newEdges: Edge[] = []

    try {
      if (type === "role") {
        const d = await fetch(`/api/rbac?mode=role_grants&role=${encodeURIComponent(q)}`).then(r => r.json())
        const grants = (d.grants ?? []) as { privilege: string; grantedOn: string; name: string }[]
        const objectGrants = grants.filter(g => g.grantedOn !== "ROLE")

        // Group grants by type
        const grouped: Record<string, { name: string; privilege: string }[]> = {}
        for (const g of objectGrants) {
          const type = g.grantedOn || "OTHER"
          if (!grouped[type]) grouped[type] = []
          grouped[type].push({ name: g.name, privilege: g.privilege })
        }

        // Create role node at top
        newNodes.push({
          id: `role-${q}`, type: "roleNode", position: { x: 0, y: 0 },
          data: { label: q, grantCount: objectGrants.length }
        })

        // Create group nodes (one per object type)
        const typeKeys = Object.keys(grouped).sort((a, b) => grouped[b].length - grouped[a].length)
        for (const typeKey of typeKeys) {
          const items = grouped[typeKey]
          const shortNames = items.map(i => {
            const parts = i.name.split(".")
            return parts.length > 2 ? parts.slice(-1)[0] : parts.pop() ?? i.name
          })
          const groupId = `group-${typeKey}`
          newNodes.push({
            id: groupId, type: "groupNode", position: { x: 0, y: 0 },
            data: { objectType: typeKey, count: items.length, items: shortNames }
          })
          newEdges.push({
            id: `e-role-${groupId}`, source: `role-${q}`, target: groupId,
            style: { stroke: "#D29922", strokeWidth: 1.5 },
            label: `${items.length}`,
            labelStyle: { fontSize: 10, fill: "var(--muted-foreground)" },
            markerEnd: { type: MarkerType.ArrowClosed, color: "#D29922" },
          })
        }
      } else if (type === "user") {
        const d = await fetch(`/api/rbac?mode=user_roles&user=${encodeURIComponent(q)}`).then(r => r.json())
        const userRoles = (d.roles ?? []) as { role: string }[]
        newNodes.push({ id: `user-${q}`, type: "userNode", position: { x: 0, y: 0 }, data: { label: q, roleCount: userRoles.length } })
        for (const r of userRoles) {
          const nodeId = `role-${r.role}`
          newNodes.push({ id: nodeId, type: "roleNode", position: { x: 0, y: 0 }, data: { label: r.role } })
          newEdges.push({ id: `e-${nodeId}`, source: `user-${q}`, target: nodeId, style: { stroke: "#A371F7" }, label: "MEMBER", markerEnd: { type: MarkerType.ArrowClosed, color: "#A371F7" } })
        }
      } else {
        const d = await fetch(`/api/rbac?mode=asset_grants&asset=${encodeURIComponent(q)}`).then(r => r.json())
        const grants = (d.grants ?? []) as { privilege: string; grantedTo: string }[]
        const shortName = q.split(".").pop() ?? q
        newNodes.push({ id: `asset-${q}`, type: "objectNode", position: { x: 0, y: 0 }, data: { label: shortName, objectType: "TABLE" } })
        for (const g of grants) {
          const nodeId = `role-${g.grantedTo}-${g.privilege}`
          newNodes.push({ id: nodeId, type: "roleNode", position: { x: 0, y: 0 }, data: { label: g.grantedTo } })
          newEdges.push({ id: `e-${nodeId}`, source: nodeId, target: `asset-${q}`, style: { stroke: "#3FB950" }, label: g.privilege, markerEnd: { type: MarkerType.ArrowClosed, color: "#3FB950" } })
        }
      }
    } catch { /* non-blocking */ }

    const { nodes: layoutedNodes, edges: layoutedEdges } = layoutGraph(newNodes, newEdges, {
      direction: "TB",
      nodeWidth: 200,
      nodeHeight: 120,
      rankSep: 80,
      nodeSep: 40,
    })
    setNodes(layoutedNodes)
    setEdges(layoutedEdges.map(e => ({ ...e, type: "smoothstep" })))
    setLoading(false)
  }, [setNodes, setEdges])

  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    const label = String(node.data.label ?? "")
    if (!label) return
    if (node.type === "roleNode") {
      setQuery(label)
      doSearch(label)
    } else if (node.type === "userNode") {
      setQuery(label)
      doSearch(label)
    }
  }, [doSearch])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    doSearch(query)
  }

  const executeGrant = async () => {
    if (grantForm.action === "REVOKE" && !confirmRevoke) {
      setConfirmRevoke(true)
      return
    }
    setGranting(true)
    setGrantResult(null)
    setConfirmRevoke(false)
    try {
      const res = await fetch("/api/rbac/grant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(grantForm) })
      const d = await res.json()
      if (res.ok) {
        setGrantResult({ success: true, sql: d.sql })
        setTimeout(() => { setShowGrant(false); doSearch(query) }, 1500)
      } else {
        setGrantResult({ error: d.error, sql: d.sql })
      }
    } catch (e) {
      setGrantResult({ error: e instanceof Error ? e.message : "Failed" })
    } finally { setGranting(false) }
  }

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden", background: "var(--background)" }}>
      {/* Toolbar */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 20px", borderBottom: "1px solid var(--border)", background: "var(--surface)", flexShrink: 0 }}>
        <Shield size={18} style={{ color: "#A371F7" }} />
        <span style={{ fontSize: 14, fontWeight: 600, color: "var(--foreground)", fontFamily: "var(--font-geist-sans), sans-serif", whiteSpace: "nowrap" }}>Access Control</span>

        {/* Search */}
        <form onSubmit={handleSearchSubmit} style={{ flex: 1, maxWidth: 520, display: "flex", gap: 8, marginLeft: 12 }}>
          <div style={{ position: "relative", flex: 1 }}>
            <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--dim-foreground)" }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={loadSuggestions}
              placeholder="Search roles, users (@), or tables (DB.SCHEMA.TABLE)..."
              style={{ width: "100%", padding: "8px 12px 8px 32px", fontSize: 13, fontFamily: "var(--font-geist-mono), monospace", background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)", outline: "none" }}
            />
          </div>
          <button type="submit" style={{ padding: "8px 16px", fontSize: 12, fontWeight: 600, background: "rgba(56,139,253,0.12)", color: "var(--brand-accent)", border: "1px solid rgba(56,139,253,0.3)", borderRadius: 8, cursor: "pointer", whiteSpace: "nowrap" }}>
            Search
          </button>
        </form>

        {/* Grant/Revoke button */}
        <button onClick={() => setShowGrant(true)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", fontSize: 12, fontWeight: 600, background: "rgba(63,185,80,0.12)", color: "#3FB950", border: "1px solid rgba(63,185,80,0.3)", borderRadius: 8, cursor: "pointer", marginLeft: "auto", whiteSpace: "nowrap" }}>
          <Shield size={12} /> Grant / Revoke
        </button>
      </div>

      {/* Suggestions row */}
      {!searched && suggestions.length > 0 && (
        <div style={{ display: "flex", gap: 6, padding: "8px 20px", borderBottom: "1px solid var(--border)", background: "var(--surface)", flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 11, color: "var(--dim-foreground)", marginRight: 4 }}>Popular:</span>
          {suggestions.map(s => (
            <button key={s} onClick={() => { setQuery(s); doSearch(s) }}
              style={{ padding: "3px 10px", fontSize: 11, fontFamily: "var(--font-geist-mono), monospace", background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--muted-foreground)", cursor: "pointer" }}>
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Graph area */}
      <div style={{ flex: 1, position: "relative" }}>
        {loading ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "var(--muted-foreground)", fontSize: 13 }}>Loading...</div>
        ) : !searched ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 16 }}>
            <Shield size={40} style={{ color: "var(--dim-foreground)", opacity: 0.5 }} />
            <p style={{ fontSize: 14, color: "var(--muted-foreground)", fontFamily: "var(--font-geist-sans), sans-serif", textAlign: "center", maxWidth: 400 }}>
              Search for a role to see its access grouped by object type, or search a table (DB.SCHEMA.TABLE) to see which roles have access
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              {EXAMPLE_SEARCHES.map(ex => (
                <button key={ex} onClick={() => { setQuery(ex); doSearch(ex) }}
                  style={{ padding: "6px 14px", fontSize: 12, fontFamily: "var(--font-geist-mono), monospace", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)", cursor: "pointer" }}>
                  {ex}
                </button>
              ))}
            </div>
          </div>
        ) : nodes.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12 }}>
            <Search size={28} style={{ color: "var(--dim-foreground)", opacity: 0.5 }} />
            <p style={{ fontSize: 13, color: "var(--muted-foreground)" }}>No results found for &quot;{query}&quot;</p>
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={handleNodeClick}
            nodeTypes={NODE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.3 }}
            style={{ background: "var(--background)" }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="rgba(56,139,253,0.08)" />
            <Controls style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }} />
          </ReactFlow>
        )}
      </div>

      {/* Grant Dialog */}
      <AnimatePresence>
        {showGrant && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, background: "rgba(0,0,0,0.6)" }}
            onClick={() => { setShowGrant(false); setConfirmRevoke(false) }}>
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              style={{ width: 440, maxHeight: "80vh", overflow: "auto", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 24, boxShadow: "0 20px 60px rgba(0,0,0,0.4)" }}
              onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--foreground)", fontFamily: "var(--font-geist-sans), sans-serif" }}>Grant / Revoke Privilege</h3>
                <button onClick={() => { setShowGrant(false); setConfirmRevoke(false) }} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted-foreground)", padding: 4 }}><X size={16} /></button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", gap: 8 }}>
                  {["GRANT", "REVOKE"].map((a) => (
                    <button key={a} onClick={() => { setGrantForm({ ...grantForm, action: a }); setConfirmRevoke(false) }}
                      style={{ flex: 1, padding: "10px 0", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer", background: grantForm.action === a ? (a === "GRANT" ? "rgba(63,185,80,0.15)" : "rgba(248,81,73,0.15)") : "var(--surface-2)", color: grantForm.action === a ? (a === "GRANT" ? "#3FB950" : "#F85149") : "var(--muted-foreground)", border: `1px solid ${grantForm.action === a ? (a === "GRANT" ? "rgba(63,185,80,0.3)" : "rgba(248,81,73,0.3)") : "var(--border)"}` }}>
                      {a}
                    </button>
                  ))}
                </div>

                <label style={{ display: "block" }}>
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--muted-foreground)" }}>Privilege</span>
                  <select value={grantForm.privilege} onChange={(e) => setGrantForm({ ...grantForm, privilege: e.target.value })}
                    style={{ width: "100%", marginTop: 4, padding: "8px 12px", borderRadius: 8, fontSize: 13, background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
                    {["SELECT", "INSERT", "UPDATE", "DELETE", "USAGE", "OPERATE", "MONITOR", "OWNERSHIP"].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>

                <label style={{ display: "block" }}>
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--muted-foreground)" }}>Object Type</span>
                  <select value={grantForm.objectType} onChange={(e) => setGrantForm({ ...grantForm, objectType: e.target.value })}
                    style={{ width: "100%", marginTop: 4, padding: "8px 12px", borderRadius: 8, fontSize: 13, background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
                    {["TABLE", "VIEW", "DATABASE", "SCHEMA", "WAREHOUSE", "SERVICE", "STAGE"].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>

                <label style={{ display: "block" }}>
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--muted-foreground)" }}>Object Name (fully qualified)</span>
                  <input type="text" value={grantForm.objectName} onChange={(e) => setGrantForm({ ...grantForm, objectName: e.target.value })}
                    placeholder='e.g. "MY_DB"."MY_SCHEMA"."MY_TABLE"'
                    style={{ width: "100%", marginTop: 4, padding: "8px 12px", borderRadius: 8, fontSize: 13, fontFamily: "var(--font-geist-mono), monospace", background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }} />
                </label>

                <label style={{ display: "block" }}>
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--muted-foreground)" }}>Role</span>
                  <input type="text" value={grantForm.roleName} onChange={(e) => setGrantForm({ ...grantForm, roleName: e.target.value })}
                    placeholder="e.g. CATALOG_VIEWER"
                    style={{ width: "100%", marginTop: 4, padding: "8px 12px", borderRadius: 8, fontSize: 13, fontFamily: "var(--font-geist-mono), monospace", background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }} />
                </label>

                {/* SQL preview */}
                <div style={{ borderRadius: 8, padding: 12, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: "var(--dim-foreground)", marginBottom: 4 }}>SQL Preview:</div>
                  <code style={{ fontSize: 12, fontFamily: "var(--font-geist-mono), monospace", color: "var(--brand-primary)" }}>
                    {grantForm.action} {grantForm.privilege} ON {grantForm.objectType} {grantForm.objectName || "..."} {grantForm.action === "GRANT" ? "TO" : "FROM"} ROLE {grantForm.roleName || "..."}
                  </code>
                </div>

                {confirmRevoke && (
                  <div style={{ borderRadius: 8, padding: 12, display: "flex", alignItems: "flex-start", gap: 8, background: "rgba(248,81,73,0.08)", border: "1px solid rgba(248,81,73,0.3)" }}>
                    <AlertTriangle size={14} style={{ color: "#F85149", marginTop: 1, flexShrink: 0 }} />
                    <div style={{ fontSize: 12, color: "#F85149" }}>
                      <strong>Confirm REVOKE:</strong> This will immediately remove {grantForm.privilege} on {grantForm.objectType} {grantForm.objectName} from role {grantForm.roleName}. Click again to confirm.
                    </div>
                  </div>
                )}

                {grantResult && (
                  <div style={{ borderRadius: 8, padding: 12, display: "flex", alignItems: "flex-start", gap: 8, background: grantResult.success ? "rgba(63,185,80,0.1)" : "rgba(248,81,73,0.1)", border: `1px solid ${grantResult.success ? "rgba(63,185,80,0.3)" : "rgba(248,81,73,0.3)"}` }}>
                    {grantResult.success ? <Check size={14} style={{ color: "#3FB950", marginTop: 1 }} /> : <AlertCircle size={14} style={{ color: "#F85149", marginTop: 1 }} />}
                    <div style={{ fontSize: 12, color: grantResult.success ? "#3FB950" : "#F85149" }}>
                      {grantResult.success ? "Executed successfully" : grantResult.error}
                    </div>
                  </div>
                )}

                <button onClick={executeGrant} disabled={granting || !grantForm.objectName || !grantForm.roleName}
                  style={{ width: "100%", padding: "10px 0", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", border: "none", background: grantForm.action === "GRANT" ? "#3FB950" : (confirmRevoke ? "#F85149" : "#D29922"), color: "white", opacity: (!grantForm.objectName || !grantForm.roleName) ? 0.5 : 1 }}>
                  {granting ? "Executing..." : confirmRevoke ? "Confirm REVOKE" : `${grantForm.action} Privilege`}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
