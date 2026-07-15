"use client"

import { Suspense, useState, useEffect, useCallback, useRef } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import {
  ReactFlow, Background, Controls, MiniMap, useNodesState,
  useEdgesState, addEdge, Handle, Position,
  type Node, type Edge, BackgroundVariant, MarkerType,
  type Connection, type NodeChange, type XYPosition,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { motion, AnimatePresence } from "framer-motion"
import {
  Network, Eye, EyeOff, Filter, RefreshCw, Key, ArrowRight,
  Save, FolderOpen, Plus, Trash2, X, Link2, ChevronLeft, ChevronRight,
} from "lucide-react"

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Edge style constants (from graph_builder.py EDGE_STYLES)
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
const EDGE_COLORS = {
  fk: "#2196F3",
  dependency: "#FF9800",
  user: "#9C27B0",
  popularJoin: "#009688",
}

/* Sensitivity border colors (from graph_builder.py) */
const SENSITIVITY_COLORS: Record<string, string> = {
  PHI: "#D32F2F",
  PII: "#F57C00",
  FINANCIAL: "#FBC02D",
  SENSITIVE: "#7B1FA2",
  NONE: "var(--border)",
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Custom Node: Table with columns, PK/FK indicators, sensitivity, popularity
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
interface ColData { name: string; type: string; isPk?: boolean; isFk?: boolean }
interface TableNodeData {
  label: string
  tableType: string
  columns: ColData[]
  sensitivity: string
  certified: boolean
  popularityRank: number | null
}

function TableNode({ data }: { data: TableNodeData }) {
  const sensitivity = data.sensitivity ?? "NONE"
  const borderColor = SENSITIVITY_COLORS[sensitivity] ?? "var(--border)"
  const typeColor = data.tableType === "VIEW" ? "#A371F7" : "var(--brand-primary)"

  return (
    <div style={{
      background: "var(--surface)",
      border: `1.5px solid ${borderColor}`,
      borderRadius: 8,
      minWidth: 180,
      maxWidth: 240,
      overflow: "hidden",
      boxShadow: sensitivity !== "NONE" ? `0 0 12px ${borderColor}40` : "none",
      fontFamily: "monospace",
      position: "relative",
    }}>
      <Handle type="target" position={Position.Left} style={{ background: borderColor, width: 8, height: 8 }} />
      <Handle type="source" position={Position.Right} style={{ background: borderColor, width: 8, height: 8 }} />
      {/* Header */}
      <div className="px-3 py-2 flex items-center gap-1.5"
        style={{ background: "var(--surface-2)", borderBottom: "1px solid var(--border)" }}>
        <span style={{ fontSize: 10, color: typeColor, fontWeight: 700 }}>
          {data.tableType === "VIEW" ? "[V]" : "[T]"}
        </span>
        <span style={{ fontSize: 11, color: "var(--foreground)", fontWeight: 600, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {data.label}
        </span>
        {data.certified && <span style={{ color: "#558B2F", fontSize: 11 }} title="Certified">★</span>}
        {data.popularityRank != null && data.popularityRank <= 10 && (
          <span style={{ fontSize: 9, color: "#009688", fontWeight: 700, padding: "1px 4px", borderRadius: 3, background: "#00968820", border: "1px solid #00968840" }}
            title={`#${data.popularityRank} most queried`}>
            #{data.popularityRank}
          </span>
        )}
        {sensitivity !== "NONE" && (
          <span style={{ fontSize: 9, color: borderColor, fontWeight: 700, padding: "1px 4px", borderRadius: 3, background: `${borderColor}20`, border: `1px solid ${borderColor}40` }}>
            {sensitivity.slice(0, 3)}
          </span>
        )}
      </div>
      {/* Columns */}
      {(data.columns ?? []).slice(0, 8).map((col, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 10px", fontSize: 11, borderBottom: "1px solid var(--border-subtle)" }}>
          {col.isPk && <Key size={9} style={{ color: "#D29922", flexShrink: 0 }} />}
          {col.isFk && <ArrowRight size={9} style={{ color: "var(--brand-primary)", flexShrink: 0 }} />}
          <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: col.isPk ? "#D29922" : "var(--foreground)" }}>
            {col.name}
          </span>
          <span style={{ color: "var(--dim-foreground)", flexShrink: 0 }}>{col.type.split("(")[0].toLowerCase()}</span>
        </div>
      ))}
      {(data.columns ?? []).length > 8 && (
        <div style={{ padding: "3px 10px", fontSize: 10, color: "var(--dim-foreground)", textAlign: "center" }}>
          +{data.columns.length - 8} more
        </div>
      )}
    </div>
  )
}

const NODE_TYPES = { tableNode: TableNode }

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Types
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
interface DiagramMeta {
  DIAGRAM_ID: string
  DIAGRAM_NAME: string
  TARGET_DATABASE: string
  TARGET_SCHEMA: string
  CREATED_BY?: string
  UPDATED_AT?: string
}

interface UserRelationship {
  source: string
  target: string
  label: string
}

interface DiagramState {
  diagramName: string
  targetDatabase: string
  targetSchema: string
  userRelationships: UserRelationship[]
  annotations: Record<string, string>
  nodePositions: Record<string, { x: number; y: number }>
  displayOptions: Record<string, boolean>
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Main ERD Content Component
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
function ErdContent() {
  const sp = useSearchParams()
  const router = useRouter()
  const db = sp.get("db") ?? ""
  const schema = sp.get("schema") ?? ""
  const loadId = sp.get("load") ?? ""

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Display toggles
  const [showFk, setShowFk] = useState(true)
  const [showDeps, setShowDeps] = useState(false)
  const [showPopularJoins, setShowPopularJoins] = useState(false)
  const [showUserEdges, setShowUserEdges] = useState(true)
  const [searchFilter, setSearchFilter] = useState("")

  // Diagram state
  const [diagramName, setDiagramName] = useState("")
  const [userRelationships, setUserRelationships] = useState<UserRelationship[]>([])
  const [savedDiagrams, setSavedDiagrams] = useState<DiagramMeta[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [popularity, setPopularity] = useState<Record<string, number>>({})
  const [popularJoins, setPopularJoins] = useState<{ tableA: string; tableB: string; coQueryCount: number }[]>([])

  // User edge drawing mode
  const [addEdgeMode, setAddEdgeMode] = useState(false)
  const [edgeSource, setEdgeSource] = useState<string | null>(null)
  const [edgeLabelInput, setEdgeLabelInput] = useState("")
  const [showEdgeDialog, setShowEdgeDialog] = useState(false)
  const pendingTarget = useRef<string | null>(null)

  // Load saved diagrams list
  useEffect(() => {
    fetch("/api/erd/diagrams").then(r => r.json())
      .then(d => setSavedDiagrams(d.diagrams ?? []))
      .catch(() => {})
  }, [])

  // Handle user-drawn connection (Add Edge mode)
  const onConnect = useCallback((params: Connection) => {
    if (addEdgeMode && params.source && params.target) {
      setEdgeSource(params.source)
      pendingTarget.current = params.target
      setShowEdgeDialog(true)
    }
  }, [addEdgeMode])

  // Confirm user edge
  const confirmUserEdge = () => {
    if (edgeSource && pendingTarget.current) {
      const newRel: UserRelationship = { source: edgeSource, target: pendingTarget.current, label: edgeLabelInput || "related" }
      setUserRelationships(prev => [...prev, newRel])
      // Add edge to canvas immediately
      setEdges(prev => [...prev, {
        id: `user-${edgeSource}-${pendingTarget.current}-${Date.now()}`,
        source: edgeSource,
        target: pendingTarget.current,
        label: `Custom: ${newRel.label}`,
        style: { stroke: EDGE_COLORS.user, strokeWidth: 2 },
        markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLORS.user },
      }])
    }
    setShowEdgeDialog(false)
    setEdgeLabelInput("")
    setEdgeSource(null)
    pendingTarget.current = null
  }

  // Load ERD graph from Snowflake metadata
  const loadGraph = useCallback(async (savedPositions?: Record<string, { x: number; y: number }>) => {
    if (!db || !schema) return
    setLoading(true)
    try {
      const [erdRes, popRes] = await Promise.all([
        fetch(`/api/erd?db=${encodeURIComponent(db)}&schema=${encodeURIComponent(schema)}`).then(r => r.json()),
        fetch(`/api/erd/popularity?db=${encodeURIComponent(db)}&schema=${encodeURIComponent(schema)}`).then(r => r.json()).catch(() => ({ popularity: [], popularJoins: [] })),
      ])

      // Build popularity rank map
      const popMap: Record<string, number> = {}
      ;(popRes.popularity ?? []).forEach((p: { table: string }, i: number) => { popMap[p.table] = i + 1 })
      setPopularity(popMap)
      setPopularJoins(popRes.popularJoins ?? [])

      // Build PK/FK maps
      const pkMap: Record<string, Set<string>> = {}
      const fkMap: Record<string, Set<string>> = {}
      for (const pk of erdRes.primaryKeys ?? []) {
        if (!pkMap[pk.tableName]) pkMap[pk.tableName] = new Set()
        pkMap[pk.tableName].add(pk.columnName)
      }
      for (const fk of erdRes.foreignKeys ?? []) {
        if (!fkMap[fk.fkTable]) fkMap[fk.fkTable] = new Set()
        fkMap[fk.fkTable].add(fk.fkColumn)
      }

      // Build columns by table
      const colsByTable: Record<string, ColData[]> = {}
      for (const c of erdRes.columns ?? []) {
        if (!colsByTable[c.tableName]) colsByTable[c.tableName] = []
        colsByTable[c.tableName].push({
          name: c.columnName, type: c.dataType,
          isPk: pkMap[c.tableName]?.has(c.columnName),
          isFk: fkMap[c.tableName]?.has(c.columnName),
        })
      }

      // Create nodes with saved positions or grid layout
      const tables = (erdRes.tables ?? []) as { tableName: string; tableType: string }[]
      const cols = Math.ceil(Math.sqrt(tables.length)) || 1
      const newNodes: Node[] = tables.map((t, i) => ({
        id: t.tableName,
        type: "tableNode",
        position: savedPositions?.[t.tableName] ?? { x: (i % cols) * 300, y: Math.floor(i / cols) * 340 },
        data: {
          label: t.tableName,
          tableType: t.tableType,
          columns: colsByTable[t.tableName] ?? [],
          sensitivity: "NONE",
          certified: false,
          popularityRank: popMap[t.tableName] ?? null,
        } satisfies TableNodeData,
      }))

      // Build edges
      const newEdges: Edge[] = []

      // FK edges
      if (showFk) {
        for (const fk of erdRes.foreignKeys ?? []) {
          newEdges.push({
            id: `fk-${fk.fkTable}-${fk.fkColumn}-${fk.pkTable}`,
            source: fk.fkTable, target: fk.pkTable,
            label: `FK: ${fk.fkColumn} → ${fk.pkColumn}`,
            type: "smoothstep",
            style: { stroke: EDGE_COLORS.fk, strokeWidth: 1.5 },
            markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLORS.fk },
          })
        }
      }

      // Popular join edges
      if (showPopularJoins) {
        const tableSet = new Set(tables.map(t => t.tableName))
        for (const pj of popRes.popularJoins ?? []) {
          if (tableSet.has(pj.tableA) && tableSet.has(pj.tableB)) {
            newEdges.push({
              id: `pj-${pj.tableA}-${pj.tableB}`,
              source: pj.tableA, target: pj.tableB,
              label: `Freq: ${pj.coQueryCount}x`,
              type: "smoothstep",
              style: { stroke: EDGE_COLORS.popularJoin, strokeWidth: 2, strokeDasharray: "8 4" },
            })
          }
        }
      }

      // User-defined edges
      if (showUserEdges) {
        for (const rel of userRelationships) {
          newEdges.push({
            id: `user-${rel.source}-${rel.target}-${rel.label}`,
            source: rel.source, target: rel.target,
            label: `Custom: ${rel.label}`,
            type: "smoothstep",
            style: { stroke: EDGE_COLORS.user, strokeWidth: 2 },
            markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLORS.user },
          })
        }
      }

      setNodes(newNodes)
      setEdges(newEdges)
    } finally {
      setLoading(false)
    }
  }, [db, schema, showFk, showDeps, showPopularJoins, showUserEdges, userRelationships, setNodes, setEdges])

  // Load a saved diagram
  const loadSavedDiagram = useCallback(async (diagram: DiagramMeta) => {
    // Navigate to the diagram's schema
    const params = new URLSearchParams({
      db: diagram.TARGET_DATABASE,
      schema: diagram.TARGET_SCHEMA,
      load: diagram.DIAGRAM_ID,
    })
    router.push(`/erd?${params.toString()}`)
  }, [router])

  // On mount or param change, load the graph
  useEffect(() => {
    if (!db || !schema) return

    if (loadId) {
      // Load saved diagram state then render graph with saved positions
      fetch(`/api/erd/diagrams`).then(r => r.json()).then(async (d) => {
        // Find full diagram data (we need to query the full state including positions)
        // For now re-fetch all diagrams and find matching one
        const allDiagrams = d.diagrams ?? []
        const match = allDiagrams.find((diag: DiagramMeta) => diag.DIAGRAM_ID === loadId)
        if (match) {
          setDiagramName(match.DIAGRAM_NAME ?? "")
        }
      }).catch(() => {})

      // Load the diagram's full state
      fetch(`/api/erd/diagrams/state?id=${encodeURIComponent(loadId)}`).then(r => r.json()).then((state) => {
        if (state.nodePositions) {
          const positions = typeof state.nodePositions === "string" ? JSON.parse(state.nodePositions) : state.nodePositions
          const userRels = typeof state.userRelationships === "string" ? JSON.parse(state.userRelationships) : (state.userRelationships ?? [])
          const displayOpts = typeof state.displayOptions === "string" ? JSON.parse(state.displayOptions) : (state.displayOptions ?? {})

          setUserRelationships(userRels)
          if (displayOpts.showFk !== undefined) setShowFk(displayOpts.showFk)
          if (displayOpts.showDeps !== undefined) setShowDeps(displayOpts.showDeps)
          if (displayOpts.showPopularJoins !== undefined) setShowPopularJoins(displayOpts.showPopularJoins)
          if (displayOpts.showUserEdges !== undefined) setShowUserEdges(displayOpts.showUserEdges)

          loadGraph(positions)
        } else {
          loadGraph()
        }
      }).catch(() => loadGraph())
    } else {
      if (!diagramName) setDiagramName(`${schema} ERD`)
      loadGraph()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, schema, loadId])

  // Re-render edges when toggles change (but don't re-fetch)
  useEffect(() => {
    if (db && schema && nodes.length > 0) loadGraph()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showFk, showDeps, showPopularJoins, showUserEdges])

  // Save diagram
  const saveDiagram = async () => {
    if (!db || !schema || !diagramName) return
    setSaving(true)
    try {
      // Capture current node positions
      const nodePositions: Record<string, XYPosition> = {}
      for (const n of nodes) {
        nodePositions[n.id] = n.position
      }

      await fetch("/api/erd/diagrams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diagramName,
          targetDatabase: db,
          targetSchema: schema,
          userRelationships,
          annotations: {},
          nodePositions,
          displayOptions: { showFk, showDeps, showPopularJoins, showUserEdges },
        }),
      })

      // Refresh saved diagrams list
      const res = await fetch("/api/erd/diagrams").then(r => r.json())
      setSavedDiagrams(res.diagrams ?? [])
    } finally {
      setSaving(false)
    }
  }

  // Delete diagram
  const deleteDiagram = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm("Delete this diagram?")) return
    await fetch(`/api/erd/diagrams?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    setSavedDiagrams(prev => prev.filter(d => d.DIAGRAM_ID !== id))
  }

  // Delete a user relationship
  const deleteUserEdge = (idx: number) => {
    setUserRelationships(prev => prev.filter((_, i) => i !== idx))
  }

  // Filter nodes by search
  const filteredNodeIds = searchFilter
    ? new Set(nodes.filter(n => n.id.toLowerCase().includes(searchFilter.toLowerCase())).map(n => n.id))
    : null
  const displayNodes = filteredNodeIds
    ? nodes.map(n => ({ ...n, style: { ...n.style, opacity: filteredNodeIds.has(n.id) ? 1 : 0.2 } }))
    : nodes

  // Show schema selector if no db/schema
  if (!db || !schema) {
    return (
      <div style={{ display: "flex", height: "100vh" }}>
        <DiagramSidebar
          diagrams={savedDiagrams}
          onLoad={loadSavedDiagram}
          onDelete={deleteDiagram}
          open={sidebarOpen}
          onToggle={() => setSidebarOpen(!sidebarOpen)}
        />
        <div className="flex-1 flex items-center justify-center">
          <ErdSchemaSelector />
        </div>
      </div>
    )
  }

  return (
    <div style={{ height: "100vh", display: "flex" }}>
      {/* Saved Diagrams Sidebar */}
      <DiagramSidebar
        diagrams={savedDiagrams}
        onLoad={loadSavedDiagram}
        onDelete={deleteDiagram}
        open={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
        currentId={loadId || undefined}
      />

      {/* Main content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        {/* Toolbar */}
        <div className="shrink-0 flex items-center gap-3 px-5 py-3 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
          <Network size={16} style={{ color: "var(--brand-primary)" }} />
          {/* Editable diagram name */}
          <input
            value={diagramName}
            onChange={e => setDiagramName(e.target.value)}
            className="text-sm font-semibold bg-transparent border-none outline-none"
            style={{ color: "var(--foreground)", width: Math.max(120, diagramName.length * 8) }}
            placeholder="Diagram name…"
          />
          <span className="text-xs" style={{ color: "var(--dim-foreground)" }}>{db}.{schema}</span>

          <div className="flex items-center gap-2 ml-auto">
            {/* Add Edge mode */}
            <button
              onClick={() => setAddEdgeMode(!addEdgeMode)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
              style={{
                background: addEdgeMode ? `${EDGE_COLORS.user}18` : "var(--surface-2)",
                color: addEdgeMode ? EDGE_COLORS.user : "var(--muted-foreground)",
                border: `1px solid ${addEdgeMode ? `${EDGE_COLORS.user}40` : "var(--border)"}`,
              }}
            >
              <Link2 size={11} /> {addEdgeMode ? "Drawing…" : "Add Edge"}
            </button>

            {/* Save */}
            <button
              onClick={saveDiagram}
              disabled={saving || !diagramName}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
              style={{ background: "var(--brand-primary)", color: "white", opacity: saving ? 0.6 : 1 }}
            >
              <Save size={11} /> {saving ? "Saving…" : "Save"}
            </button>

            {/* Refresh */}
            <button
              onClick={() => loadGraph()}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
              style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}
            >
              <RefreshCw size={11} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
        </div>

        {/* Toggle bar + Legend */}
        <div className="shrink-0 flex items-center gap-3 px-5 py-2 border-b flex-wrap" style={{ borderColor: "var(--border-subtle)", background: "var(--background)" }}>
          <div className="relative">
            <Filter size={12} className="absolute left-2 top-1/2 -translate-y-1/2" style={{ color: "var(--dim-foreground)" }} />
            <input
              type="text" placeholder="Filter tables…"
              value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)}
              className="text-xs pl-6 pr-3 py-1.5 rounded-lg"
              style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none", width: 150 }}
            />
          </div>
          <ToggleBtn active={showFk} onClick={() => setShowFk(!showFk)} label="Foreign Keys" color={EDGE_COLORS.fk} />
          <ToggleBtn active={showPopularJoins} onClick={() => setShowPopularJoins(!showPopularJoins)} label="Popular Joins" color={EDGE_COLORS.popularJoin} />
          <ToggleBtn active={showUserEdges} onClick={() => setShowUserEdges(!showUserEdges)} label="Custom" color={EDGE_COLORS.user} />

          {/* Legend */}
          <div className="flex items-center gap-3 ml-auto text-xs" style={{ color: "var(--dim-foreground)" }}>
            {[
              ["FK", EDGE_COLORS.fk, false],
              ["Freq Join", EDGE_COLORS.popularJoin, true],
              ["Custom", EDGE_COLORS.user, false],
            ].map(([label, color, dashed]) => (
              <div key={String(label)} className="flex items-center gap-1.5">
                <div style={{ width: 16, height: 2, background: color as string, borderRadius: 1, ...(dashed ? { backgroundImage: `repeating-linear-gradient(90deg, ${color} 0, ${color} 6px, transparent 6px, transparent 10px)`, background: "none" } : {}) }} />
                {String(label)}
              </div>
            ))}
            <div className="flex items-center gap-1">
              <Key size={9} style={{ color: "#D29922" }} /> PK
              <ArrowRight size={9} style={{ color: "var(--brand-primary)" }} className="ml-1" /> FK
            </div>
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

          {/* Add-edge mode indicator */}
          {addEdgeMode && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg text-xs font-medium z-20"
              style={{ background: `${EDGE_COLORS.user}20`, border: `1px solid ${EDGE_COLORS.user}40`, color: EDGE_COLORS.user }}>
              Drag from one table to another to create a custom relationship
            </div>
          )}
        </div>

        {/* User edges list (if any) */}
        {userRelationships.length > 0 && showUserEdges && (
          <div className="shrink-0 px-5 py-2 border-t flex items-center gap-2 flex-wrap" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
            <span className="text-xs font-medium" style={{ color: EDGE_COLORS.user }}>Custom edges:</span>
            {userRelationships.map((rel, i) => (
              <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs"
                style={{ background: `${EDGE_COLORS.user}15`, border: `1px solid ${EDGE_COLORS.user}30`, color: EDGE_COLORS.user }}>
                {rel.source} → {rel.target} ({rel.label})
                <button onClick={() => deleteUserEdge(i)} className="hover:opacity-70"><X size={10} /></button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Edge label dialog */}
      <AnimatePresence>
        {showEdgeDialog && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 flex items-center justify-center z-50"
            style={{ background: "rgba(0,0,0,0.5)" }}
            onClick={() => setShowEdgeDialog(false)}
          >
            <motion.div
              initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              onClick={e => e.stopPropagation()}
              className="p-6 rounded-xl shadow-2xl space-y-4"
              style={{ background: "var(--surface)", border: "1px solid var(--border)", minWidth: 320 }}
            >
              <h3 className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>Name this relationship</h3>
              <p className="text-xs" style={{ color: "var(--dim-foreground)" }}>
                {edgeSource} → {pendingTarget.current}
              </p>
              <input
                autoFocus
                type="text"
                value={edgeLabelInput}
                onChange={e => setEdgeLabelInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && confirmUserEdge()}
                placeholder="e.g. feeds, joins on patient_id"
                className="w-full px-3 py-2 rounded-lg text-sm"
                style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}
              />
              <div className="flex gap-2 justify-end">
                <button onClick={() => setShowEdgeDialog(false)} className="px-3 py-1.5 rounded-lg text-xs"
                  style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>Cancel</button>
                <button onClick={confirmUserEdge} className="px-3 py-1.5 rounded-lg text-xs font-medium"
                  style={{ background: EDGE_COLORS.user, color: "white" }}>Add</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Saved Diagrams Sidebar
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
function DiagramSidebar({
  diagrams, onLoad, onDelete, open, onToggle, currentId,
}: {
  diagrams: DiagramMeta[]
  onLoad: (d: DiagramMeta) => void
  onDelete: (id: string, e: React.MouseEvent) => void
  open: boolean
  onToggle: () => void
  currentId?: string
}) {
  return (
    <div style={{
      width: open ? 240 : 40,
      transition: "width 0.2s",
      borderRight: "1px solid var(--border)",
      background: "var(--surface)",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
      flexShrink: 0,
    }}>
      {/* Toggle button */}
      <button onClick={onToggle} className="p-2 self-end" style={{ color: "var(--muted-foreground)" }}>
        {open ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
      </button>

      {open && (
        <>
          <div className="px-3 pb-2 flex items-center gap-2">
            <FolderOpen size={13} style={{ color: "var(--brand-primary)" }} />
            <span className="text-xs font-semibold" style={{ color: "var(--foreground)" }}>Saved Diagrams</span>
          </div>

          <div className="flex-1 overflow-y-auto px-2 space-y-1">
            {diagrams.length === 0 && (
              <p className="text-xs px-2 py-4 text-center" style={{ color: "var(--dim-foreground)" }}>
                No saved diagrams yet. Create one and click Save.
              </p>
            )}
            {diagrams.map(d => (
              <button
                key={d.DIAGRAM_ID}
                onClick={() => onLoad(d)}
                className="w-full text-left px-3 py-2 rounded-lg text-xs transition-all group"
                style={{
                  background: currentId === d.DIAGRAM_ID ? "var(--brand-primary-light, rgba(88,166,255,0.1))" : "transparent",
                  color: "var(--foreground)",
                  border: currentId === d.DIAGRAM_ID ? "1px solid rgba(88,166,255,0.3)" : "1px solid transparent",
                }}
              >
                <div className="font-medium truncate">{d.DIAGRAM_NAME}</div>
                <div className="flex items-center justify-between mt-0.5">
                  <span style={{ color: "var(--dim-foreground)", fontSize: 10 }}>
                    {d.TARGET_DATABASE}.{d.TARGET_SCHEMA}
                  </span>
                  <button
                    onClick={(e) => onDelete(d.DIAGRAM_ID, e)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ color: "#F85149" }}
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              </button>
            ))}
          </div>

          {/* New diagram button */}
          <div className="px-3 py-3 border-t" style={{ borderColor: "var(--border)" }}>
            <a href="/erd"
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium w-full"
              style={{ background: "var(--surface-2)", color: "var(--brand-primary)", border: "1px solid var(--border)" }}>
              <Plus size={11} /> New Diagram
            </a>
          </div>
        </>
      )}
    </div>
  )
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Toggle button
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
function ToggleBtn({ active, onClick, label, color }: { active: boolean; onClick: () => void; label: string; color: string }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
      style={{ background: active ? `${color}18` : "var(--surface-2)", color: active ? color : "var(--muted-foreground)", border: `1px solid ${active ? `${color}40` : "var(--border)"}` }}>
      {active ? <Eye size={11} /> : <EyeOff size={11} />} {label}
    </button>
  )
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Schema selector (for creating new diagrams)
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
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
    <div className="glass-card p-8 space-y-4 text-center" style={{ maxWidth: 380 }}>
      <Network size={32} style={{ color: "var(--brand-primary)", margin: "0 auto" }} />
      <h2 className="text-lg font-bold" style={{ color: "var(--foreground)" }}>New ERD Diagram</h2>
      <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
        Select a database and schema to build an Entity Relationship Diagram from live Snowflake metadata.
      </p>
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
        Build ERD
      </button>
    </div>
  )
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Page export
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
export default function ErdPage() {
  return (
    <Suspense fallback={<div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", color: "var(--muted-foreground)", fontSize: 14 }}>Loading…</div>}>
      <ErdContent />
    </Suspense>
  )
}
