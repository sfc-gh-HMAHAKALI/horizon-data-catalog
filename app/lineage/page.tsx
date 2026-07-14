"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import {
  ReactFlow, Background, Controls, MiniMap, useNodesState,
  useEdgesState, type Node, type Edge, BackgroundVariant, MarkerType,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { motion } from "framer-motion"
import { GitBranch, Database, BarChart3, RefreshCw, ArrowRight } from "lucide-react"

/* ── Custom node types ── */
function SnowflakeTableNode({ data }: { data: Record<string,unknown> }) {
  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid var(--brand-primary)", borderRadius: 8, padding: "8px 14px", minWidth: 160, boxShadow: "0 0 12px rgba(56,139,253,0.2)" }}>
      <div style={{ fontSize: 9, color: "var(--brand-primary)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>Snowflake</div>
      <div style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 12, color: "var(--foreground)" }}>{String(data.label)}</div>
      {data.schema && <div style={{ fontSize: 10, color: "var(--muted-foreground)", marginTop: 1 }}>{String(data.schema)}</div>}
    </div>
  )
}
function ExternalSourceNode({ data }: { data: Record<string,unknown> }) {
  const icons: Record<string,string> = { "oracle": "🟠", "oracle fusion": "🟠", "sql server": "🔵", "mongodb": "🟢", "postgres": "🐘", "salesforce": "☁️", "github": "🐙" }
  const icon = Object.entries(icons).find(([k]) => String(data.system ?? "").toLowerCase().includes(k))?.[1] ?? "⬛"
  return (
    <div style={{ background: "#161B22", border: "1.5px solid #484F58", borderRadius: 8, padding: "8px 14px", minWidth: 160 }}>
      <div style={{ fontSize: 9, color: "#8B949E", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>{icon} {String(data.system ?? "Source")}</div>
      <div style={{ fontFamily: "monospace", fontWeight: 600, fontSize: 11, color: "#E6EDF3" }}>{String(data.label)}</div>
    </div>
  )
}
function BiToolNode({ data }: { data: Record<string,unknown> }) {
  const icons: Record<string,string> = { tableau: "📊", "power bi": "📊", looker: "👁" }
  const icon = Object.entries(icons).find(([k]) => String(data.system ?? "").toLowerCase().includes(k))?.[1] ?? "📊"
  return (
    <div style={{ background: "#161B22", border: "1.5px solid #58A6FF", borderRadius: 8, padding: "8px 14px", minWidth: 160 }}>
      <div style={{ fontSize: 9, color: "#79C0FF", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>{icon} {String(data.system ?? "BI")}</div>
      <div style={{ fontFamily: "monospace", fontWeight: 600, fontSize: 11, color: "#E6EDF3" }}>{String(data.label)}</div>
    </div>
  )
}

const NODE_TYPES = { sfTable: SnowflakeTableNode, extSource: ExternalSourceNode, biTool: BiToolNode }

function LineageContent() {

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [loading, setLoading] = useState(false)
  const [selectedTable, setSelectedTable] = useState<string>("")
  const [tableNames, setTableNames] = useState<string[]>([])
  const [showInternal, setShowInternal] = useState(true)
  const [showExternal, setShowExternal] = useState(true)

  // Load table list from catalog
  useEffect(() => {
    fetch("/api/assets?limit=500")
      .then(r => r.json())
      .then(d => setTableNames((d.assets ?? []).map((t: { tableName: string }) => t.tableName)))
      .catch(() => {})
  }, [])

  const loadLineage = useCallback(async () => {
    setLoading(true)
    try {
      const d = await fetch("/api/lineage").then(r => r.json())

      const newNodes: Node[] = []
      const newEdges: Edge[] = []
      const nodeSet = new Set<string>()

      // Add SF table nodes from internal edges
      const internalEdges = d.edges ?? []
      if (showInternal) {
        const sfTables = new Set<string>()
        for (const e of internalEdges) {
          if (!selectedTable || e.source === selectedTable || e.target === selectedTable) {
            sfTables.add(e.source); sfTables.add(e.target)
          }
        }
        let col = 0
        for (const t of sfTables) {
          if (!nodeSet.has(t)) {
            newNodes.push({ id: t, type: "sfTable", position: { x: 300 + col * 240, y: 200 }, data: { label: t } })
            nodeSet.add(t); col++
          }
        }
        for (const e of internalEdges) {
          if (!selectedTable || e.source === selectedTable || e.target === selectedTable) {
            newEdges.push({
              id: `int-${e.source}-${e.target}`,
              source: e.source, target: e.target,
              style: { stroke: "#D29922", strokeWidth: 1.5, strokeDasharray: "5 4" },
              markerEnd: { type: MarkerType.ArrowClosed, color: "#D29922" },
              label: e.depType ?? "",
            })
          }
        }
      }

      // External lineage
      if (showExternal) {
        const extNodes = d.externalNodes ?? []
        const extEdges = d.externalEdges ?? []
        let srcCol = 0; let biCol = 0
        for (const n of extNodes) {
          if (!nodeSet.has(n.id)) {
            const isSource = n.nodeType === "SOURCE"
            newNodes.push({
              id: n.id, type: isSource ? "extSource" : "biTool",
              position: { x: isSource ? srcCol * 240 : 600 + biCol * 240, y: isSource ? 0 : 400 },
              data: { label: n.fqn.split(".").pop() ?? n.fqn, system: n.systemName, fqn: n.fqn },
            })
            nodeSet.add(n.id)
            if (isSource) srcCol++; else biCol++
          }
          // Add mapped SF table node
          if (n.mapsToTable && !nodeSet.has(n.mapsToTable)) {
            newNodes.push({ id: n.mapsToTable, type: "sfTable", position: { x: 300, y: 200 + srcCol * 60 }, data: { label: n.mapsToTable } })
            nodeSet.add(n.mapsToTable)
          }
        }
        for (const e of extEdges) {
          const target = e.mapsToTable ? e.mapsToTable : e.targetId
          const sourceId = e.sourceId
          if (!selectedTable || target === selectedTable || sourceId === selectedTable) {
            newEdges.push({
              id: `ext-${e.edgeId}`, source: sourceId, target,
              style: { stroke: "#8B949E", strokeWidth: 1.5, strokeDasharray: "4 3" },
              markerEnd: { type: MarkerType.ArrowClosed, color: "#8B949E" },
              label: e.transformation ? e.transformation.slice(0, 30) : "",
              animated: true,
            })
          }
        }
      }

      setNodes(newNodes); setEdges(newEdges)
    } finally { setLoading(false) }
  }, [selectedTable, showInternal, showExternal, setNodes, setEdges])

  useEffect(() => { loadLineage() }, [loadLineage])


  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Toolbar */}
      <div className="shrink-0 flex items-center gap-3 px-5 py-3 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <GitBranch size={16} style={{ color: "var(--brand-primary)" }} />
        <span className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>Lineage Explorer</span>
        <select
          value={selectedTable}
          onChange={(e) => setSelectedTable(e.target.value)}
          className="ml-2 text-xs px-3 py-1.5 rounded-lg"
          style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}
        >
          <option value="">All tables</option>
          {tableNames.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <div className="flex items-center gap-2 ml-auto">
          {[
            { label: "Snowflake Internal", active: showInternal, onClick: () => setShowInternal(!showInternal), color: "#D29922" },
            { label: "External Sources", active: showExternal, onClick: () => setShowExternal(!showExternal), color: "#8B949E" },
          ].map((opt) => (
            <button key={opt.label} onClick={opt.onClick} className="text-xs px-3 py-1.5 rounded-lg font-medium"
              style={{ background: opt.active ? `${opt.color}18` : "var(--surface-2)", color: opt.active ? opt.color : "var(--muted-foreground)", border: `1px solid ${opt.active ? `${opt.color}40` : "var(--border)"}` }}>
              {opt.label}
            </button>
          ))}
          <button onClick={loadLineage} disabled={loading} className="text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5"
            style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>
            <RefreshCw size={11} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="shrink-0 flex items-center gap-6 px-5 py-2 border-b" style={{ borderColor: "var(--border-subtle)", background: "var(--background)" }}>
        {[
          { label: "Source System", color: "#484F58", dash: false },
          { label: "Snowflake", color: "#58A6FF", dash: false },
          { label: "BI Tool", color: "#58A6FF", dash: false },
          { label: "Internal Dep.", color: "#D29922", dash: true },
          { label: "External Flow", color: "#8B949E", dash: true },
        ].map((l) => (
          <div key={l.label} className="flex items-center gap-1.5 text-xs" style={{ color: "var(--dim-foreground)" }}>
            <div style={{ width: 20, height: 2, background: l.color, borderRadius: 1, backgroundImage: l.dash ? `repeating-linear-gradient(90deg, ${l.color} 0 4px, transparent 4px 7px)` : undefined }} />
            {l.label}
          </div>
        ))}
        {nodes.length === 0 && !loading && (
          <span className="text-xs ml-auto" style={{ color: "var(--dim-foreground)" }}>No lineage data — register external sources in the Manage tab</span>
        )}
      </div>

      <div style={{ flex: 1, position: "relative" }}>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center z-10" style={{ background: "rgba(5,13,26,0.7)" }}>
            <motion.div className="text-sm flex items-center gap-2" style={{ color: "var(--brand-primary)" }}
              animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.5 }}>
              <RefreshCw size={14} className="animate-spin" /> Tracing lineage…
            </motion.div>
          </div>
        )}
        <ReactFlow
          nodes={nodes} edges={edges}
          onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
          nodeTypes={NODE_TYPES}
          fitView attributionPosition="bottom-right"
          style={{ background: "var(--background)" }}
          defaultEdgeOptions={{ type: "smoothstep" }}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="var(--border-subtle)" />
          <Controls style={{ background: "var(--surface)", border: "1px solid var(--border)" }} />
          <MiniMap style={{ background: "var(--surface-2)" }} maskColor="rgba(5,13,26,0.7)" nodeColor="var(--brand-primary)" />
        </ReactFlow>
      </div>
    </div>
  )
}

export default function LineagePage() {
  return (
    <Suspense fallback={<div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',color:'var(--muted-foreground)',fontSize:14}}>Loading...</div>}>
      <LineageContent />
    </Suspense>
  )
}
