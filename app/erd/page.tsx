"use client"

import { Suspense, useState, useEffect, useCallback, useRef } from "react"
import { useSearchParams } from "next/navigation"
import {
  ReactFlow, Background, Controls, MiniMap, useNodesState,
  useEdgesState, addEdge, type Node, type Edge, BackgroundVariant,
  type Connection,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { motion } from "framer-motion"
import { Network, Eye, EyeOff, Filter, RefreshCw, Key, ArrowRight } from "lucide-react"

/* ── Node rendering ── */
function TableNode({ data }: { data: Record<string, unknown> }) {
  const sensitivity = String(data.sensitivity ?? "NONE")
  const borderColor = { PHI: "#EF4444", PII: "#F97316", FINANCIAL: "#EAB308", SENSITIVE: "#A855F7" }[sensitivity] ?? "var(--border)"
  const typeColor = data.tableType === "VIEW" ? "#A78BFA" : "var(--brand-primary)"

  return (
    <div
      style={{
        background: "var(--surface)",
        border: `1.5px solid ${borderColor}`,
        borderRadius: 8,
        minWidth: 180,
        maxWidth: 240,
        overflow: "hidden",
        boxShadow: sensitivity !== "NONE" ? `0 0 12px ${borderColor}40` : "none",
        fontFamily: "monospace",
      }}
    >
      {/* Header */}
      <div
        className="px-3 py-2 flex items-center gap-1.5"
        style={{ background: "var(--surface-2)", borderBottom: "1px solid var(--border)" }}
      >
        <span style={{ fontSize: 10, color: typeColor, fontWeight: 700 }}>
          {data.tableType === "VIEW" ? "[V]" : "[T]"}
        </span>
        <span style={{ fontSize: 11, color: "var(--foreground)", fontWeight: 600, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {String(data.label)}
        </span>
        {data.certified && <span style={{ color: "#22C55E", fontSize: 11 }}>★</span>}
        {sensitivity !== "NONE" && (
          <span style={{ fontSize: 9, color: borderColor, fontWeight: 700, padding: "1px 4px", borderRadius: 3, background: `${borderColor}20`, border: `1px solid ${borderColor}40` }}>
            {sensitivity.slice(0, 3)}
          </span>
        )}
      </div>
      {/* Columns */}
      {(data.columns as { name: string; type: string; isPk?: boolean; isFk?: boolean }[] ?? []).slice(0, 8).map((col, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 10px", fontSize: 11, borderBottom: "1px solid var(--border-subtle)" }}>
          {col.isPk && <Key size={9} style={{ color: "#F59E0B", flexShrink: 0 }} />}
          {col.isFk && <ArrowRight size={9} style={{ color: "var(--brand-primary)", flexShrink: 0 }} />}
          <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: col.isPk ? "#F59E0B" : "var(--foreground)" }}>
            {col.name}
          </span>
          <span style={{ color: "var(--dim-foreground)", flexShrink: 0 }}>{col.type.split("(")[0].toLowerCase()}</span>
        </div>
      ))}
      {(data.columns as unknown[])?.length > 8 && (
        <div style={{ padding: "3px 10px", fontSize: 10, color: "var(--dim-foreground)", textAlign: "center" }}>
          +{(data.columns as unknown[]).length - 8} more
        </div>
      )}
    </div>
  )
}

const NODE_TYPES = { tableNode: TableNode }

function ErdContent() {
  const sp = useSearchParams()
  const db = sp.get("db") ?? ""; const schema = sp.get("schema") ?? ""

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [loading, setLoading] = useState(false)
  const [showFk, setShowFk] = useState(true)
  const [showDeps, setShowDeps] = useState(false)
  const [showClassification, setShowClassification] = useState(true)
  const [searchFilter, setSearchFilter] = useState("")

  const onConnect = useCallback((params: Connection) => setEdges((eds) => addEdge(params, eds)), [setEdges])

  const loadGraph = useCallback(async () => {
    if (!db || !schema) return
    setLoading(true)
    try {
      const [erdRes, linRes] = await Promise.all([
        fetch(`/api/erd?db=${encodeURIComponent(db)}&schema=${encodeURIComponent(schema)}`).then(r => r.json()),
        showDeps
          ? fetch(`/api/lineage?db=${encodeURIComponent(db)}&schema=${encodeURIComponent(schema)}`).then(r => r.json())
          : Promise.resolve({ edges: [] }),
      ])

      const pkMap: Record<string, Set<string>> = {}
      const fkMap: Record<string, Set<string>> = {}
      for (const pk of erdRes.primaryKeys ?? []) { if (!pkMap[pk.tableName]) pkMap[pk.tableName] = new Set(); pkMap[pk.tableName].add(pk.columnName) }
      for (const fk of erdRes.foreignKeys ?? []) { if (!fkMap[fk.fkTable]) fkMap[fk.fkTable] = new Set(); fkMap[fk.fkTable].add(fk.fkColumn) }

      const colsByTable: Record<string, { name: string; type: string; isPk?: boolean; isFk?: boolean }[]> = {}
      for (const c of erdRes.columns ?? []) {
        if (!colsByTable[c.tableName]) colsByTable[c.tableName] = []
        colsByTable[c.tableName].push({
          name: c.columnName, type: c.dataType,
          isPk: pkMap[c.tableName]?.has(c.columnName),
          isFk: fkMap[c.tableName]?.has(c.columnName),
        })
      }

      const tables = (erdRes.tables ?? []) as { tableName: string; tableType: string; rowCount?: number }[]
      const cols = Math.ceil(Math.sqrt(tables.length)) || 1
      const newNodes: Node[] = tables.map((t, i) => ({
        id: t.tableName,
        type: "tableNode",
        position: { x: (i % cols) * 280, y: Math.floor(i / cols) * 320 },
        data: {
          label: t.tableName,
          tableType: t.tableType,
          columns: colsByTable[t.tableName] ?? [],
          sensitivity: showClassification ? "NONE" : "NONE",
          certified: false,
        },
      }))

      const newEdges: Edge[] = []
      if (showFk) {
        for (const fk of erdRes.foreignKeys ?? []) {
          newEdges.push({
            id: `fk-${fk.fkTable}-${fk.fkColumn}-${fk.pkTable}`,
            source: fk.fkTable, target: fk.pkTable,
            label: `${fk.fkColumn} → ${fk.pkColumn}`,
            style: { stroke: "#29B5E8", strokeWidth: 1.5 },
            markerEnd: { type: "arrowclosed" as const, color: "#29B5E8" },
            animated: false,
          })
        }
      }
      if (showDeps) {
        const tableSet = new Set(tables.map(t => t.tableName))
        for (const e of linRes.edges ?? []) {
          if (tableSet.has(e.source) && tableSet.has(e.target)) {
            newEdges.push({
              id: `dep-${e.source}-${e.target}`,
              source: e.source, target: e.target,
              style: { stroke: "#F59E0B", strokeWidth: 1.5, strokeDasharray: "5 4" },
              label: e.depType,
            })
          }
        }
      }

      setNodes(newNodes)
      setEdges(newEdges)
    } finally {
      setLoading(false)
    }
  }, [db, schema, showFk, showDeps, showClassification, setNodes, setEdges])

  useEffect(() => { loadGraph() }, [loadGraph])

  const filteredNodeIds = searchFilter
    ? new Set(nodes.filter(n => n.id.toLowerCase().includes(searchFilter.toLowerCase())).map(n => n.id))
    : null

  const displayNodes = filteredNodeIds
    ? nodes.map(n => ({ ...n, style: { ...n.style, opacity: filteredNodeIds.has(n.id) ? 1 : 0.2 } }))
    : nodes

  if (!db || !schema) {
    return <ErdSchemaSelector />
  }

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Toolbar */}
      <div className="shrink-0 flex items-center gap-3 px-5 py-3 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <Network size={16} style={{ color: "var(--brand-primary)" }} />
        <span className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>ERD Graph</span>
        <div className="relative ml-2">
          <Filter size={12} className="absolute left-2 top-1/2 -translate-y-1/2" style={{ color: "var(--dim-foreground)" }} />
          <input
            type="text" placeholder="Filter tables…"
            value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)}
            className="text-xs pl-6 pr-3 py-1.5 rounded-lg"
            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none", width: 160 }}
          />
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <ToggleBtn active={showFk} onClick={() => setShowFk(!showFk)} label="Foreign Keys" color="#29B5E8" />
          <ToggleBtn active={showDeps} onClick={() => setShowDeps(!showDeps)} label="Dependencies" color="#F59E0B" />
          <ToggleBtn active={showClassification} onClick={() => setShowClassification(!showClassification)} label="Classification" color="#EF4444" />
          <button
            onClick={loadGraph}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
            style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}
          >
            <RefreshCw size={11} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="shrink-0 flex items-center gap-4 px-5 py-2 border-b" style={{ borderColor: "var(--border-subtle)", background: "var(--background)" }}>
        {[["FK", "#29B5E8"], ["Dependency", "#F59E0B"]].map(([label, color]) => (
          <div key={label} className="flex items-center gap-1.5 text-xs" style={{ color: "var(--dim-foreground)" }}>
            <div style={{ width: 20, height: 2, background: color, borderRadius: 1 }} /> {label}
          </div>
        ))}
        {[["PHI", "#EF4444"], ["PII", "#F97316"], ["Financial", "#EAB308"], ["Sensitive", "#A855F7"]].map(([label, color]) => (
          <div key={label} className="flex items-center gap-1.5 text-xs" style={{ color: "var(--dim-foreground)" }}>
            <div style={{ width: 10, height: 10, borderRadius: 2, border: `2px solid ${color}` }} /> {label}
          </div>
        ))}
        <div className="flex items-center gap-1.5 text-xs ml-auto" style={{ color: "var(--dim-foreground)" }}>
          <Key size={10} style={{ color: "#F59E0B" }} /> PK &nbsp; <ArrowRight size={10} style={{ color: "var(--brand-primary)" }} /> FK
        </div>
      </div>

      {/* Graph canvas */}
      <div style={{ flex: 1, position: "relative" }}>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center z-10" style={{ background: "rgba(5,13,26,0.7)" }}>
            <motion.div className="text-sm flex items-center gap-2" style={{ color: "var(--brand-primary)" }}
              animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.5 }}>
              <RefreshCw size={14} className="animate-spin" /> Building graph…
            </motion.div>
          </div>
        )}
        <ReactFlow
          nodes={displayNodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={NODE_TYPES}
          fitView
          attributionPosition="bottom-right"
          style={{ background: "var(--background)" }}
          defaultEdgeOptions={{ type: "smoothstep" }}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="var(--border-subtle)" />
          <Controls style={{ background: "var(--surface)", border: "1px solid var(--border)" }} />
          <MiniMap
            style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
            maskColor="rgba(5,13,26,0.7)"
            nodeColor="var(--brand-primary)"
          />
        </ReactFlow>
      </div>
    </div>
  )
}

function ToggleBtn({ active, onClick, label, color }: { active: boolean; onClick: () => void; label: string; color: string }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
      style={{ background: active ? `${color}18` : "var(--surface-2)", color: active ? color : "var(--muted-foreground)", border: `1px solid ${active ? `${color}40` : "var(--border)"}` }}>
      {active ? <Eye size={11} /> : <EyeOff size={11} />} {label}
    </button>
  )
}

function ErdSchemaSelector() {
  const [databases, setDatabases] = useState<string[]>([])
  const [schemas, setSchemas] = useState<string[]>([])
  const [selectedDb, setSelectedDb] = useState("")
  const [selectedSchema, setSelectedSchema] = useState("")

  useEffect(() => {
    fetch("/api/schema").then(r => r.json()).then(d => setDatabases(d.databases ?? [])).catch(() => {})
  }, [])

  useEffect(() => {
    if (!selectedDb) { setSchemas([]); return }
    fetch(`/api/schema?db=${encodeURIComponent(selectedDb)}`).then(r => r.json()).then(d => setSchemas(d.schemas ?? [])).catch(() => {})
  }, [selectedDb])

  const go = () => {
    if (selectedDb && selectedSchema) {
      window.location.href = `/erd?db=${encodeURIComponent(selectedDb)}&schema=${encodeURIComponent(selectedSchema)}`
    }
  }

  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="glass-card p-8 space-y-4 text-center" style={{ maxWidth: 380 }}>
        <Network size={32} style={{ color: "var(--brand-primary)", margin: "0 auto" }} />
        <h2 className="text-lg font-bold" style={{ color: "var(--foreground)" }}>Entity Relationship Diagram</h2>
        <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Select a database and schema to visualize its table relationships.</p>
        <select value={selectedDb} onChange={(e) => { setSelectedDb(e.target.value); setSelectedSchema("") }}
          className="w-full px-3 py-2 rounded-lg text-sm" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
          <option value="">Select database...</option>
          {databases.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        {selectedDb && (
          <select value={selectedSchema} onChange={(e) => setSelectedSchema(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
            <option value="">Select schema...</option>
            {schemas.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
        <button onClick={go} disabled={!selectedDb || !selectedSchema}
          className="w-full py-2 rounded-lg text-sm font-semibold" style={{ background: "var(--brand-primary)", color: "white", opacity: (!selectedDb || !selectedSchema) ? 0.5 : 1 }}>
          View ERD
        </button>
      </div>
    </div>
  )
}

export default function ErdPage() {
  return (
    <Suspense fallback={<div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',color:'var(--muted-foreground)',fontSize:14}}>Loading...</div>}>
      <ErdContent />
    </Suspense>
  )
}
