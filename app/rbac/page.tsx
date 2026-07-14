"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import {
  ReactFlow, Background, Controls, MiniMap, useNodesState,
  useEdgesState, type Node, type Edge, BackgroundVariant, MarkerType,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { motion, AnimatePresence } from "framer-motion"
import { Shield, Users, Database, Search, GitBranch, ChevronRight, Check, X, AlertCircle } from "lucide-react"

// Custom node types
function RoleNode({ data }: { data: Record<string, unknown> }) {
  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid #A78BFA", borderRadius: 8, padding: "8px 14px", minWidth: 140, boxShadow: "0 0 10px rgba(167,139,250,0.2)" }}>
      <div style={{ fontSize: 9, color: "#A78BFA", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>Role</div>
      <div style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 11, color: "var(--foreground)" }}>{String(data.label)}</div>
      {data.owner && <div style={{ fontSize: 9, color: "var(--muted-foreground)", marginTop: 1 }}>Owner: {String(data.owner)}</div>}
    </div>
  )
}
function UserNode({ data }: { data: Record<string, unknown> }) {
  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid #22C55E", borderRadius: 8, padding: "8px 14px", minWidth: 140, boxShadow: "0 0 10px rgba(34,197,94,0.2)" }}>
      <div style={{ fontSize: 9, color: "#22C55E", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>User</div>
      <div style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 11, color: "var(--foreground)" }}>{String(data.label)}</div>
      {data.email && <div style={{ fontSize: 9, color: "var(--muted-foreground)", marginTop: 1 }}>{String(data.email)}</div>}
    </div>
  )
}
function ObjectNode({ data }: { data: Record<string, unknown> }) {
  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid #29B5E8", borderRadius: 8, padding: "8px 14px", minWidth: 140, boxShadow: "0 0 10px rgba(41,181,232,0.2)" }}>
      <div style={{ fontSize: 9, color: "#29B5E8", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>{String(data.objectType ?? "Object")}</div>
      <div style={{ fontFamily: "monospace", fontWeight: 600, fontSize: 11, color: "var(--foreground)" }}>{String(data.label)}</div>
      {data.privilege && <div style={{ fontSize: 9, color: "#F59E0B", marginTop: 2 }}>{String(data.privilege)}</div>}
    </div>
  )
}

const NODE_TYPES = { roleNode: RoleNode, userNode: UserNode, objectNode: ObjectNode }

type ViewMode = "by-role" | "by-user" | "by-asset"

function RbacContent() {
  const [viewMode, setViewMode] = useState<ViewMode>("by-role")
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [loading, setLoading] = useState(false)

  // Lists for selectors
  const [roles, setRoles] = useState<{ name: string; owner: string }[]>([])
  const [users, setUsers] = useState<{ name: string; email: string; defaultRole: string }[]>([])
  const [assets, setAssets] = useState<string[]>([])

  // Selection
  const [selectedRole, setSelectedRole] = useState("")
  const [selectedUser, setSelectedUser] = useState("")
  const [selectedAsset, setSelectedAsset] = useState("")
  const [searchFilter, setSearchFilter] = useState("")

  // Grant dialog
  const [showGrant, setShowGrant] = useState(false)
  const [grantForm, setGrantForm] = useState({ action: "GRANT", privilege: "SELECT", objectType: "TABLE", objectName: "", roleName: "" })
  const [grantResult, setGrantResult] = useState<{ success?: boolean; error?: string; sql?: string } | null>(null)
  const [granting, setGranting] = useState(false)

  // Load roles/users/assets on mount
  useEffect(() => {
    fetch("/api/rbac?mode=roles").then(r => r.json()).then(d => setRoles(d.roles ?? [])).catch(() => {})
    fetch("/api/rbac?mode=users").then(r => r.json()).then(d => setUsers(d.users ?? [])).catch(() => {})
    fetch("/api/assets?limit=200").then(r => r.json()).then(d => {
      setAssets((d.assets ?? []).map((a: Record<string, unknown>) => `${a.db}.${a.schema}.${a.tableName}`))
    }).catch(() => {})
  }, [])

  // Load graph based on view mode + selection
  const loadGraph = useCallback(async () => {
    setLoading(true)
    const newNodes: Node[] = []
    const newEdges: Edge[] = []

    try {
      if (viewMode === "by-role" && selectedRole) {
        const d = await fetch(`/api/rbac?mode=role_grants&role=${encodeURIComponent(selectedRole)}`).then(r => r.json())
        // Center role node
        newNodes.push({ id: `role-${selectedRole}`, type: "roleNode", position: { x: 400, y: 50 }, data: { label: selectedRole } })
        // Object nodes below
        const grants = (d.grants ?? []) as { privilege: string; grantedOn: string; name: string }[]
        let col = 0
        for (const g of grants) {
          if (g.grantedOn === "ROLE") continue // skip role-to-role grants from this view
          const nodeId = `obj-${g.name}-${g.privilege}`
          newNodes.push({ id: nodeId, type: "objectNode", position: { x: 80 + (col % 4) * 250, y: 180 + Math.floor(col / 4) * 100 }, data: { label: g.name.split(".").pop() ?? g.name, objectType: g.grantedOn, privilege: g.privilege, fullName: g.name } })
          newEdges.push({ id: `e-${nodeId}`, source: `role-${selectedRole}`, target: nodeId, style: { stroke: "#F59E0B" }, label: g.privilege, markerEnd: { type: MarkerType.ArrowClosed, color: "#F59E0B" } })
          col++
        }
      } else if (viewMode === "by-user" && selectedUser) {
        const d = await fetch(`/api/rbac?mode=user_roles&user=${encodeURIComponent(selectedUser)}`).then(r => r.json())
        // User node
        newNodes.push({ id: `user-${selectedUser}`, type: "userNode", position: { x: 400, y: 50 }, data: { label: selectedUser } })
        // Role nodes
        const userRoles = (d.roles ?? []) as { role: string }[]
        let col = 0
        for (const r of userRoles) {
          const nodeId = `role-${r.role}`
          newNodes.push({ id: nodeId, type: "roleNode", position: { x: 80 + col * 250, y: 200 }, data: { label: r.role } })
          newEdges.push({ id: `e-${nodeId}`, source: `user-${selectedUser}`, target: nodeId, style: { stroke: "#A78BFA" }, label: "MEMBER", markerEnd: { type: MarkerType.ArrowClosed, color: "#A78BFA" } })
          col++
        }
      } else if (viewMode === "by-asset" && selectedAsset) {
        const d = await fetch(`/api/rbac?mode=asset_grants&asset=${encodeURIComponent(selectedAsset)}`).then(r => r.json())
        // Asset node center
        const shortName = selectedAsset.split(".").pop() ?? selectedAsset
        newNodes.push({ id: `asset-${selectedAsset}`, type: "objectNode", position: { x: 400, y: 50 }, data: { label: shortName, objectType: "TABLE" } })
        // Role nodes around it
        const grants = (d.grants ?? []) as { privilege: string; grantedTo: string }[]
        let col = 0
        for (const g of grants) {
          const nodeId = `role-${g.grantedTo}-${g.privilege}`
          newNodes.push({ id: nodeId, type: "roleNode", position: { x: 80 + (col % 4) * 250, y: 200 + Math.floor(col / 4) * 100 }, data: { label: g.grantedTo } })
          newEdges.push({ id: `e-${nodeId}`, source: nodeId, target: `asset-${selectedAsset}`, style: { stroke: "#22C55E" }, label: g.privilege, markerEnd: { type: MarkerType.ArrowClosed, color: "#22C55E" } })
          col++
        }
      }
    } catch { /* non-blocking */ }

    setNodes(newNodes)
    setEdges(newEdges)
    setLoading(false)
  }, [viewMode, selectedRole, selectedUser, selectedAsset, setNodes, setEdges])

  useEffect(() => { loadGraph() }, [loadGraph])

  const executeGrant = async () => {
    setGranting(true)
    setGrantResult(null)
    try {
      const res = await fetch("/api/rbac/grant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(grantForm) })
      const d = await res.json()
      if (res.ok) {
        setGrantResult({ success: true, sql: d.sql })
        setTimeout(() => { setShowGrant(false); loadGraph() }, 1500)
      } else {
        setGrantResult({ error: d.error, sql: d.sql })
      }
    } catch (e) {
      setGrantResult({ error: e instanceof Error ? e.message : "Failed" })
    } finally { setGranting(false) }
  }

  const filteredRoles = searchFilter ? roles.filter(r => r.name.toLowerCase().includes(searchFilter.toLowerCase())) : roles
  const filteredUsers = searchFilter ? users.filter(u => u.name.toLowerCase().includes(searchFilter.toLowerCase())) : users
  const filteredAssets = searchFilter ? assets.filter(a => a.toLowerCase().includes(searchFilter.toLowerCase())) : assets

  return (
    <div className="flex" style={{ height: "100vh", overflow: "hidden" }}>
      {/* Sidebar */}
      <aside className="shrink-0 border-r overflow-y-auto" style={{ width: 280, borderColor: "var(--border)", background: "var(--surface)" }}>
        <div className="p-4">
          {/* View mode tabs */}
          <div className="flex gap-1 mb-4 p-1 rounded-lg" style={{ background: "var(--surface-2)" }}>
            {([["by-role", "By Role", Shield], ["by-user", "By User", Users], ["by-asset", "By Asset", Database]] as const).map(([mode, label, Icon]) => (
              <button key={mode} onClick={() => { setViewMode(mode); setSearchFilter("") }}
                className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium transition-all"
                style={{ background: viewMode === mode ? "rgba(41,181,232,0.15)" : "transparent", color: viewMode === mode ? "var(--brand-accent)" : "var(--muted-foreground)" }}>
                <Icon size={11} /> {label}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative mb-3">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: "var(--dim-foreground)" }} />
            <input type="text" placeholder="Filter..." value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)}
              className="w-full text-xs pl-7 pr-3 py-2 rounded-lg" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }} />
          </div>

          {/* List */}
          <div className="space-y-0.5">
            {viewMode === "by-role" && filteredRoles.slice(0, 50).map((r) => (
              <button key={r.name} onClick={() => setSelectedRole(r.name)}
                className="w-full text-left px-3 py-2 rounded-lg text-xs transition-all"
                style={{ background: selectedRole === r.name ? "rgba(167,139,250,0.12)" : "transparent", color: selectedRole === r.name ? "var(--foreground)" : "var(--muted-foreground)", borderLeft: selectedRole === r.name ? "3px solid #A78BFA" : "3px solid transparent" }}>
                <div className="font-mono font-semibold truncate">{r.name}</div>
                {r.owner && <div className="text-xs mt-0.5" style={{ color: "var(--dim-foreground)" }}>Owner: {r.owner}</div>}
              </button>
            ))}
            {viewMode === "by-user" && filteredUsers.slice(0, 50).map((u) => (
              <button key={u.name} onClick={() => setSelectedUser(u.name)}
                className="w-full text-left px-3 py-2 rounded-lg text-xs transition-all"
                style={{ background: selectedUser === u.name ? "rgba(34,197,94,0.12)" : "transparent", color: selectedUser === u.name ? "var(--foreground)" : "var(--muted-foreground)", borderLeft: selectedUser === u.name ? "3px solid #22C55E" : "3px solid transparent" }}>
                <div className="font-mono font-semibold truncate">{u.name}</div>
                {u.defaultRole && <div className="text-xs mt-0.5" style={{ color: "var(--dim-foreground)" }}>Default: {u.defaultRole}</div>}
              </button>
            ))}
            {viewMode === "by-asset" && filteredAssets.slice(0, 50).map((a) => (
              <button key={a} onClick={() => setSelectedAsset(a)}
                className="w-full text-left px-3 py-2 rounded-lg text-xs transition-all"
                style={{ background: selectedAsset === a ? "rgba(41,181,232,0.12)" : "transparent", color: selectedAsset === a ? "var(--foreground)" : "var(--muted-foreground)", borderLeft: selectedAsset === a ? "3px solid #29B5E8" : "3px solid transparent" }}>
                <div className="font-mono font-semibold truncate">{a.split(".").pop()}</div>
                <div className="text-xs mt-0.5 truncate" style={{ color: "var(--dim-foreground)" }}>{a}</div>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main graph area */}
      <div className="flex-1 flex flex-col">
        {/* Toolbar */}
        <div className="shrink-0 flex items-center gap-3 px-5 py-3 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
          <GitBranch size={16} style={{ color: "var(--brand-primary)" }} />
          <span className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>RBAC Explorer</span>
          <span className="text-xs" style={{ color: "var(--dim-foreground)" }}>
            {viewMode === "by-role" && selectedRole && `Grants for role: ${selectedRole}`}
            {viewMode === "by-user" && selectedUser && `Roles for user: ${selectedUser}`}
            {viewMode === "by-asset" && selectedAsset && `Access to: ${selectedAsset.split(".").pop()}`}
            {!selectedRole && !selectedUser && !selectedAsset && "Select a role, user, or asset to visualize access"}
          </span>
          <button onClick={() => setShowGrant(true)} className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: "rgba(34,197,94,0.15)", color: "#22C55E", border: "1px solid rgba(34,197,94,0.3)" }}>
            <Shield size={11} /> Grant / Revoke
          </button>
        </div>

        {/* Graph */}
        <div className="flex-1">
          {loading ? (
            <div className="flex items-center justify-center h-full"><span className="text-sm" style={{ color: "var(--muted-foreground)" }}>Loading...</span></div>
          ) : nodes.length === 0 ? (
            <div className="flex items-center justify-center h-full flex-col gap-3">
              <Shield size={32} style={{ color: "var(--dim-foreground)" }} />
              <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Select a {viewMode === "by-role" ? "role" : viewMode === "by-user" ? "user" : "asset"} from the sidebar</p>
            </div>
          ) : (
            <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
              nodeTypes={NODE_TYPES} fitView fitViewOptions={{ padding: 0.2 }}
              style={{ background: "var(--background)" }}>
              <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="rgba(41,181,232,0.08)" />
              <Controls style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }} />
              <MiniMap style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }}
                nodeColor={(n) => n.type === "roleNode" ? "#A78BFA" : n.type === "userNode" ? "#22C55E" : "#29B5E8"} />
            </ReactFlow>
          )}
        </div>
      </div>

      {/* Grant Dialog */}
      <AnimatePresence>
        {showGrant && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 flex items-center justify-center z-50"
            style={{ background: "rgba(0,0,0,0.6)" }} onClick={() => setShowGrant(false)}>
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="glass-card p-6 space-y-4" style={{ width: 440, maxHeight: "80vh", overflow: "auto" }}
              onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold" style={{ color: "var(--foreground)" }}>Grant / Revoke Privilege</h3>
                <button onClick={() => setShowGrant(false)} className="btn-ghost p-1.5"><X size={14} /></button>
              </div>

              <div className="space-y-3">
                <div className="flex gap-2">
                  {["GRANT", "REVOKE"].map((a) => (
                    <button key={a} onClick={() => setGrantForm({ ...grantForm, action: a })}
                      className="flex-1 py-2 rounded-lg text-xs font-semibold"
                      style={{ background: grantForm.action === a ? (a === "GRANT" ? "rgba(34,197,94,0.15)" : "rgba(239,68,68,0.15)") : "var(--surface-2)", color: grantForm.action === a ? (a === "GRANT" ? "#22C55E" : "#EF4444") : "var(--muted-foreground)", border: `1px solid ${grantForm.action === a ? (a === "GRANT" ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)") : "var(--border)"}` }}>
                      {a}
                    </button>
                  ))}
                </div>

                <label className="block">
                  <span className="text-xs font-medium" style={{ color: "var(--muted-foreground)" }}>Privilege</span>
                  <select value={grantForm.privilege} onChange={(e) => setGrantForm({ ...grantForm, privilege: e.target.value })}
                    className="w-full mt-1 px-3 py-2 rounded-lg text-sm" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
                    {["SELECT", "INSERT", "UPDATE", "DELETE", "USAGE", "OPERATE", "MONITOR", "OWNERSHIP"].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium" style={{ color: "var(--muted-foreground)" }}>Object Type</span>
                  <select value={grantForm.objectType} onChange={(e) => setGrantForm({ ...grantForm, objectType: e.target.value })}
                    className="w-full mt-1 px-3 py-2 rounded-lg text-sm" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
                    {["TABLE", "VIEW", "DATABASE", "SCHEMA", "WAREHOUSE", "SERVICE", "STAGE"].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium" style={{ color: "var(--muted-foreground)" }}>Object Name (fully qualified)</span>
                  <input type="text" value={grantForm.objectName} onChange={(e) => setGrantForm({ ...grantForm, objectName: e.target.value })}
                    placeholder='e.g. "RESMED_DEMO_DB"."PUBLIC"."PATIENTS"'
                    className="w-full mt-1 px-3 py-2 rounded-lg text-sm font-mono" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }} />
                </label>

                <label className="block">
                  <span className="text-xs font-medium" style={{ color: "var(--muted-foreground)" }}>Role</span>
                  <input type="text" value={grantForm.roleName} onChange={(e) => setGrantForm({ ...grantForm, roleName: e.target.value })}
                    placeholder="e.g. CATALOG_VIEWER"
                    className="w-full mt-1 px-3 py-2 rounded-lg text-sm font-mono" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }} />
                </label>

                {/* SQL preview */}
                <div className="rounded-lg p-3" style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                  <div className="text-xs font-semibold mb-1" style={{ color: "var(--dim-foreground)" }}>SQL Preview:</div>
                  <code className="text-xs font-mono" style={{ color: "var(--brand-primary)" }}>
                    {grantForm.action} {grantForm.privilege} ON {grantForm.objectType} {grantForm.objectName || "..."} {grantForm.action === "GRANT" ? "TO" : "FROM"} ROLE {grantForm.roleName || "..."}
                  </code>
                </div>

                {grantResult && (
                  <div className="rounded-lg p-3 flex items-start gap-2" style={{ background: grantResult.success ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)", border: `1px solid ${grantResult.success ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}` }}>
                    {grantResult.success ? <Check size={14} style={{ color: "#22C55E", marginTop: 1 }} /> : <AlertCircle size={14} style={{ color: "#EF4444", marginTop: 1 }} />}
                    <div className="text-xs" style={{ color: grantResult.success ? "#22C55E" : "#EF4444" }}>
                      {grantResult.success ? "Executed successfully" : grantResult.error}
                    </div>
                  </div>
                )}

                <button onClick={executeGrant} disabled={granting || !grantForm.objectName || !grantForm.roleName}
                  className="w-full py-2.5 rounded-lg text-sm font-semibold"
                  style={{ background: grantForm.action === "GRANT" ? "#22C55E" : "#EF4444", color: "white", opacity: (!grantForm.objectName || !grantForm.roleName) ? 0.5 : 1 }}>
                  {granting ? "Executing..." : `${grantForm.action} Privilege`}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function RbacPage() {
  return (
    <Suspense fallback={<div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", color: "var(--muted-foreground)", fontSize: 14 }}>Loading...</div>}>
      <RbacContent />
    </Suspense>
  )
}
