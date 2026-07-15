"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import {
  ReactFlow, Background, Controls, MiniMap, useNodesState,
  useEdgesState, Handle, Position, type Node, type Edge, BackgroundVariant, MarkerType,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { motion, AnimatePresence } from "framer-motion"
import { GitBranch, Database, BarChart3, RefreshCw, ArrowRight, Info, X, AlertTriangle, Layers, BookOpen, Copy, Check, ChevronDown, ChevronRight } from "lucide-react"
import { layoutGraph } from "@/lib/graph-layout"

/* ── Custom node types ── */
function SnowflakeTableNode({ data }: { data: Record<string,unknown> }) {
  const isHighlighted = data.highlighted as boolean | undefined
  const borderColor = isHighlighted ? "#58A6FF" : "var(--brand-primary)"
  const opacity = data.dimmed ? 0.3 : 1
  return (
    <div style={{ background: "var(--surface)", border: `2px solid ${borderColor}`, borderRadius: 10, padding: "10px 16px", minWidth: 160, boxShadow: isHighlighted ? "0 0 20px rgba(56,139,253,0.4)" : "0 2px 12px rgba(56,139,253,0.15)", position: "relative", opacity }}>
      <Handle type="target" position={Position.Left} style={{ background: borderColor, width: 8, height: 8 }} />
      <Handle type="source" position={Position.Right} style={{ background: borderColor, width: 8, height: 8 }} />
      <div style={{ fontSize: 9, color: "var(--brand-primary)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 3 }}>❄️ Snowflake</div>
      <div style={{ fontFamily: "var(--font-geist-mono), monospace", fontWeight: 700, fontSize: 12, color: "var(--foreground)" }}>{String(data.label)}</div>
      {data.upstreamCount != null && (
        <div style={{ fontSize: 9, color: "var(--dim-foreground)", marginTop: 3, display: "flex", gap: 8 }}>
          <span>↑ {String(data.upstreamCount)} upstream</span>
          <span>↓ {String(data.downstreamCount)} downstream</span>
        </div>
      )}
    </div>
  )
}
function ExternalSourceNode({ data }: { data: Record<string,unknown> }) {
  const icons: Record<string,string> = { "oracle": "🟠", "oracle fusion": "🟠", "sql server": "🔵", "mongodb": "🟢", "postgres": "🐘", "salesforce": "☁️", "github": "🐙" }
  const icon = Object.entries(icons).find(([k]) => String(data.system ?? "").toLowerCase().includes(k))?.[1] ?? "⬛"
  const opacity = data.dimmed ? 0.3 : 1
  return (
    <div style={{ background: "var(--surface-2)", border: "2px solid #D29922", borderRadius: 10, padding: "10px 16px", minWidth: 160, boxShadow: "0 2px 12px rgba(210,153,34,0.15)", position: "relative", opacity }}>
      <Handle type="target" position={Position.Left} style={{ background: "#D29922", width: 8, height: 8 }} />
      <Handle type="source" position={Position.Right} style={{ background: "#D29922", width: 8, height: 8 }} />
      <div style={{ fontSize: 9, color: "#D29922", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 3 }}>{icon} {String(data.system ?? "Source")}</div>
      <div style={{ fontFamily: "var(--font-geist-mono), monospace", fontWeight: 600, fontSize: 11, color: "var(--foreground)" }}>{String(data.label)}</div>
    </div>
  )
}
function BiToolNode({ data }: { data: Record<string,unknown> }) {
  const icons: Record<string,string> = { tableau: "📊", "power bi": "📊", looker: "👁" }
  const icon = Object.entries(icons).find(([k]) => String(data.system ?? "").toLowerCase().includes(k))?.[1] ?? "📊"
  const opacity = data.dimmed ? 0.3 : 1
  return (
    <div style={{ background: "var(--surface-2)", border: "2px solid #3FB950", borderRadius: 10, padding: "10px 16px", minWidth: 160, boxShadow: "0 2px 12px rgba(63,185,80,0.15)", position: "relative", opacity }}>
      <Handle type="target" position={Position.Left} style={{ background: "#3FB950", width: 8, height: 8 }} />
      <Handle type="source" position={Position.Right} style={{ background: "#3FB950", width: 8, height: 8 }} />
      <div style={{ fontSize: 9, color: "#3FB950", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 3 }}>{icon} {String(data.system ?? "BI")}</div>
      <div style={{ fontFamily: "var(--font-geist-mono), monospace", fontWeight: 600, fontSize: 11, color: "var(--foreground)" }}>{String(data.label)}</div>
    </div>
  )
}

const NODE_TYPES = { sfTable: SnowflakeTableNode, extSource: ExternalSourceNode, biTool: BiToolNode }

/* ── Impact Analysis Panel ── */
interface ImpactInfo {
  nodeId: string
  label: string
  type: string
  upstream: string[]
  downstream: string[]
}

function ImpactPanel({ info, onClose }: { info: ImpactInfo; onClose: () => void }) {
  return (
    <motion.div
      initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 20, opacity: 0 }}
      className="absolute top-4 right-4 z-20 rounded-xl shadow-2xl"
      style={{ width: 280, background: "var(--surface)", border: "1px solid var(--border)" }}
    >
      <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: "var(--border)" }}>
        <div className="flex items-center gap-2">
          <AlertTriangle size={13} style={{ color: "#D29922" }} />
          <span className="text-xs font-semibold" style={{ color: "var(--foreground)" }}>Impact Analysis</span>
        </div>
        <button onClick={onClose} style={{ color: "var(--dim-foreground)" }}><X size={13} /></button>
      </div>
      <div className="p-4 space-y-3">
        <div className="font-mono text-sm font-bold" style={{ color: "var(--foreground)" }}>{info.label}</div>
        <div className="text-xs" style={{ color: "var(--dim-foreground)" }}>
          If this {info.type === "sfTable" ? "table" : "node"} changes:
        </div>
        <div>
          <div className="text-xs font-semibold mb-1" style={{ color: "#D29922" }}>
            ↑ {info.upstream.length} upstream source{info.upstream.length !== 1 ? "s" : ""}
          </div>
          {info.upstream.slice(0, 5).map(n => (
            <div key={n} className="text-xs font-mono pl-3 py-0.5" style={{ color: "var(--muted-foreground)" }}>• {n}</div>
          ))}
          {info.upstream.length > 5 && <div className="text-xs pl-3" style={{ color: "var(--dim-foreground)" }}>+{info.upstream.length - 5} more</div>}
        </div>
        <div>
          <div className="text-xs font-semibold mb-1" style={{ color: "#F85149" }}>
            ↓ {info.downstream.length} downstream dependent{info.downstream.length !== 1 ? "s" : ""} affected
          </div>
          {info.downstream.slice(0, 5).map(n => (
            <div key={n} className="text-xs font-mono pl-3 py-0.5" style={{ color: "var(--muted-foreground)" }}>• {n}</div>
          ))}
          {info.downstream.length > 5 && <div className="text-xs pl-3" style={{ color: "var(--dim-foreground)" }}>+{info.downstream.length - 5} more</div>}
        </div>
        {info.downstream.length > 0 && (
          <div className="rounded-lg p-2 mt-2" style={{ background: "rgba(248,81,73,0.08)", border: "1px solid rgba(248,81,73,0.2)" }}>
            <div className="text-xs" style={{ color: "#F85149" }}>
              Changes to this table may break {info.downstream.length} downstream asset{info.downstream.length !== 1 ? "s" : ""}.
            </div>
          </div>
        )}
      </div>
    </motion.div>
  )
}

/* ── OpenLineage Setup Guide ── */
function CodeBlock({ code, language = "sql" }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <div className="relative group rounded-lg" style={{ background: "var(--background)", border: "1px solid var(--border)" }}>
      <button onClick={handleCopy} className="absolute top-2 right-2 p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ background: "var(--surface-2)", color: "var(--muted-foreground)" }}>
        {copied ? <Check size={12} /> : <Copy size={12} />}
      </button>
      <pre className="p-3 overflow-x-auto text-xs leading-relaxed" style={{ color: "var(--foreground)", fontFamily: "var(--font-geist-mono), monospace" }}>
        <code>{code}</code>
      </pre>
    </div>
  )
}

function GuideStep({ num, title, children }: { num: number; title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(num <= 2)
  return (
    <div className="border-b" style={{ borderColor: "var(--border)" }}>
      <button onClick={() => setOpen(!open)} className="w-full flex items-center gap-3 py-3 px-4 text-left hover:opacity-80 transition-opacity">
        <span className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold"
          style={{ background: "rgba(56,139,253,0.12)", color: "#58A6FF", border: "1px solid rgba(56,139,253,0.3)" }}>
          {num}
        </span>
        <span className="text-sm font-semibold flex-1" style={{ color: "var(--foreground)" }}>{title}</span>
        {open ? <ChevronDown size={14} style={{ color: "var(--dim-foreground)" }} /> : <ChevronRight size={14} style={{ color: "var(--dim-foreground)" }} />}
      </button>
      {open && <div className="px-4 pb-4 space-y-3">{children}</div>}
    </div>
  )
}

function OpenLineageGuide({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="shrink-0 overflow-hidden border-b"
      style={{ borderColor: "var(--border)", background: "var(--surface)" }}
    >
      <div style={{ maxHeight: "60vh", overflowY: "auto" }}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: "var(--border)" }}>
          <div className="flex items-center gap-2">
            <BookOpen size={14} style={{ color: "#58A6FF" }} />
            <span className="text-sm font-bold" style={{ color: "var(--foreground)" }}>How to Connect External Lineage with OpenLineage</span>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:opacity-70" style={{ color: "var(--dim-foreground)" }}><X size={14} /></button>
        </div>

        {/* Intro */}
        <div className="px-5 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
          <p className="text-xs leading-relaxed" style={{ color: "var(--muted-foreground)" }}>
            <a href="https://openlineage.io" target="_blank" rel="noopener noreferrer" style={{ color: "#58A6FF", textDecoration: "underline" }}>OpenLineage</a> is an open standard for runtime lineage collection. Connect any system that produces OpenLineage events to see cross-platform data flow visualized here automatically.
          </p>
          <div className="mt-3 p-3 rounded-lg text-xs font-mono leading-relaxed" style={{ background: "var(--background)", border: "1px solid var(--border)", color: "var(--dim-foreground)" }}>
            <span style={{ color: "#D29922" }}>[Spark / Airflow / dbt]</span>{" → OpenLineage Events → "}<span style={{ color: "#58A6FF" }}>[Listener / Direct SQL]</span>{" → "}<span style={{ color: "#3FB950" }}>CATALOG_OPENLINEAGE tables</span>{" → "}<span style={{ color: "var(--foreground)" }}>This Graph</span>
          </div>
        </div>

        {/* Steps */}
        <GuideStep num={1} title="Understand the Table Schema">
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            Two tables store external lineage. The graph reads from these automatically:
          </p>
          <div className="text-xs space-y-1 mt-2" style={{ color: "var(--dim-foreground)" }}>
            <div><code className="font-mono px-1 py-0.5 rounded" style={{ background: "var(--background)", color: "#58A6FF" }}>CATALOG_OPENLINEAGE_NODES</code> — Each external system, table, or BI tool</div>
            <div><code className="font-mono px-1 py-0.5 rounded" style={{ background: "var(--background)", color: "#58A6FF" }}>CATALOG_OPENLINEAGE_EDGES</code> — Data flow connections between nodes</div>
          </div>
          <div className="mt-3 text-xs" style={{ color: "var(--muted-foreground)" }}>
            <strong style={{ color: "var(--foreground)" }}>NODE_TYPE values:</strong>
          </div>
          <div className="mt-1 grid grid-cols-3 gap-2 text-xs">
            <div className="px-2 py-1 rounded" style={{ background: "rgba(210,153,34,0.08)", color: "#D29922", border: "1px solid rgba(210,153,34,0.2)" }}>SOURCE — External data source</div>
            <div className="px-2 py-1 rounded" style={{ background: "rgba(56,139,253,0.08)", color: "#58A6FF", border: "1px solid rgba(56,139,253,0.2)" }}>SNOWFLAKE — Internal table/view</div>
            <div className="px-2 py-1 rounded" style={{ background: "rgba(63,185,80,0.08)", color: "#3FB950", border: "1px solid rgba(63,185,80,0.2)" }}>BI — Downstream BI tool</div>
          </div>
        </GuideStep>

        <GuideStep num={2} title="Register External Source Nodes">
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            Insert a row for each external system or dataset that feeds into (or reads from) Snowflake. The <code style={{ color: "#58A6FF" }}>MAPS_TO_SNOWFLAKE_*</code> columns link the external node to a Snowflake table in the graph.
          </p>
          <CodeBlock code={`INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA}.CATALOG_OPENLINEAGE_NODES
  (NODE_ID, SYSTEM_NAME, NODE_TYPE, NAMESPACE, FQN, DESCRIPTION,
   MAPS_TO_SNOWFLAKE_DB, MAPS_TO_SNOWFLAKE_SCHEMA, MAPS_TO_SNOWFLAKE_TABLE)
VALUES
  -- Example: Kafka topic feeding into Snowflake
  ('kafka-customer-events',
   'Apache Kafka',
   'SOURCE',
   'kafka://broker.company.com:9092',
   'prod.customer_events',
   'Raw customer clickstream events from Kafka',
   'ANALYTICS_DB', 'RAW', 'CUSTOMER_EVENTS'),

  -- Example: Tableau dashboard consuming from Snowflake
  ('tableau-revenue-dash',
   'Tableau',
   'BI',
   'tableau://analytics.company.com',
   'Finance / Revenue Dashboard',
   'Monthly revenue executive dashboard',
   NULL, NULL, NULL);  -- BI nodes don't map TO a table`} />
        </GuideStep>

        <GuideStep num={3} title="Register Edges (Data Flow Connections)">
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            Create edges between nodes to show data flow direction. The <code style={{ color: "#58A6FF" }}>SOURCE_NODE_ID</code> → <code style={{ color: "#58A6FF" }}>TARGET_NODE_ID</code> defines which direction data flows.
          </p>
          <CodeBlock code={`INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA}.CATALOG_OPENLINEAGE_EDGES
  (SOURCE_NODE_ID, TARGET_NODE_ID, TRANSFORMATION, COLUMN_MAPPINGS)
VALUES
  -- Kafka topic → Snowflake table
  ('kafka-customer-events',
   'sf-raw-customer-events',  -- A Snowflake node ID
   'Snowpipe Streaming ingest + schema validation',
   PARSE_JSON('{"event_id": "EVENT_ID", "user_id": "USER_ID", "ts": "EVENT_TIMESTAMP"}')),

  -- Snowflake table → Tableau dashboard
  ('sf-revenue-summary',      -- A Snowflake node
   'tableau-revenue-dash',    -- BI node from Step 2
   'Live connection via Tableau connector',
   NULL);`} />
        </GuideStep>

        <GuideStep num={4} title="Configure OpenLineage Producers (Automatic Collection)">
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            Instead of manual INSERTs, configure your data tools to emit OpenLineage events automatically. These events can be captured by a listener that INSERTs into the catalog tables.
          </p>
          <div className="text-xs font-semibold mt-2 mb-1" style={{ color: "#D29922" }}>Apache Spark</div>
          <CodeBlock language="bash" code={`spark-submit \\
  --packages io.openlineage:openlineage-spark_2.12:1.25.0 \\
  --conf spark.extraListeners=io.openlineage.spark.agent.OpenLineageSparkListener \\
  --conf spark.openlineage.transport.type=http \\
  --conf spark.openlineage.transport.url=https://<your-listener>/api/v1/lineage \\
  --conf spark.openlineage.namespace=spark://cluster.company.com/prod \\
  your_etl_job.py`} />
          <div className="text-xs font-semibold mt-3 mb-1" style={{ color: "#D29922" }}>Apache Airflow</div>
          <CodeBlock language="ini" code={`# In airflow.cfg or via environment variables:
[openlineage]
transport = {"type": "http", "url": "https://<listener>/api/v1/lineage"}
namespace = airflow://prod-dag-server

# Or via env vars:
# OPENLINEAGE_URL=https://<listener>/api/v1/lineage
# OPENLINEAGE_NAMESPACE=airflow://prod-dag-server`} />
          <div className="text-xs font-semibold mt-3 mb-1" style={{ color: "#D29922" }}>dbt</div>
          <CodeBlock language="bash" code={`# Install the OpenLineage dbt integration:
pip install openlineage-dbt

# Set environment variables before running dbt:
export OPENLINEAGE_URL=https://<your-listener>/api/v1/lineage
export OPENLINEAGE_NAMESPACE=dbt://analytics-project

# Then run dbt as normal — lineage events emit automatically:
dbt run`} />
        </GuideStep>

        <GuideStep num={5} title="Build a Listener (Receives OpenLineage Events)">
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            Choose how to receive OpenLineage events and write them to the catalog tables:
          </p>
          <div className="mt-2 space-y-2">
            <div className="p-2 rounded-lg text-xs" style={{ background: "rgba(63,185,80,0.06)", border: "1px solid rgba(63,185,80,0.2)" }}>
              <strong style={{ color: "#3FB950" }}>Option A: Direct SQL (Simplest)</strong>
              <p style={{ color: "var(--muted-foreground)" }} className="mt-1">Parse OpenLineage JSON in your orchestrator (Airflow DAG, cron job) and INSERT directly. Best for small-scale or batch scenarios.</p>
            </div>
            <div className="p-2 rounded-lg text-xs" style={{ background: "rgba(56,139,253,0.06)", border: "1px solid rgba(56,139,253,0.2)" }}>
              <strong style={{ color: "#58A6FF" }}>Option B: Snowflake External Function</strong>
              <p style={{ color: "var(--muted-foreground)" }} className="mt-1">Create an API Gateway + Lambda that accepts OpenLineage HTTP POST, transforms to SQL, and calls Snowflake. Good for serverless architectures.</p>
            </div>
            <div className="p-2 rounded-lg text-xs" style={{ background: "rgba(210,153,34,0.06)", border: "1px solid rgba(210,153,34,0.2)" }}>
              <strong style={{ color: "#D29922" }}>Option C: SPCS Microservice (Recommended)</strong>
              <p style={{ color: "var(--muted-foreground)" }} className="mt-1">Deploy a small container on SPCS that exposes <code>/api/v1/lineage</code>, parses RunEvent JSON, and INSERTs into the catalog tables. Runs inside Snowflake — no egress needed.</p>
            </div>
          </div>
          <CodeBlock code={`-- Example: Parsing an OpenLineage RunEvent in a Snowflake procedure
CREATE OR REPLACE PROCEDURE ${CATALOG_DB}.${CATALOG_SCHEMA}.INGEST_OPENLINEAGE_EVENT(EVENT VARIANT)
RETURNS VARCHAR
LANGUAGE SQL
AS
BEGIN
  -- Extract input datasets (sources)
  FOR input IN (SELECT VALUE FROM TABLE(FLATTEN(:EVENT, 'run.facets.inputDatasets'))) DO
    INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA}.CATALOG_OPENLINEAGE_NODES
      (NODE_ID, SYSTEM_NAME, NODE_TYPE, NAMESPACE, FQN)
    SELECT
      :input:namespace || '.' || :input:name,
      SPLIT_PART(:input:namespace, '://', 1),
      'SOURCE',
      :input:namespace,
      :input:name
    WHERE NOT EXISTS (
      SELECT 1 FROM ${CATALOG_DB}.${CATALOG_SCHEMA}.CATALOG_OPENLINEAGE_NODES
      WHERE NODE_ID = :input:namespace || '.' || :input:name
    );
  END FOR;
  RETURN 'OK';
END;`} />
        </GuideStep>

        <GuideStep num={6} title="Verify in the Lineage Explorer">
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            After inserting nodes and edges, your lineage appears immediately:
          </p>
          <ol className="mt-2 space-y-2 text-xs list-decimal list-inside" style={{ color: "var(--muted-foreground)" }}>
            <li>Make sure <strong style={{ color: "var(--foreground)" }}>"External Sources"</strong> is toggled ON in the toolbar above</li>
            <li>Click <strong style={{ color: "var(--foreground)" }}>Refresh</strong> to reload the graph</li>
            <li>New nodes appear as colored cards — orange for sources, green for BI tools</li>
            <li>Click any node for <strong style={{ color: "var(--foreground)" }}>Impact Analysis</strong> — see upstream dependencies and downstream consumers</li>
            <li>Filter to a specific table using the dropdown to trace its full cross-system lineage</li>
          </ol>
          <div className="mt-3 p-3 rounded-lg text-xs" style={{ background: "rgba(56,139,253,0.06)", border: "1px solid rgba(56,139,253,0.2)" }}>
            <strong style={{ color: "#58A6FF" }}>Tips:</strong>
            <ul className="mt-1 space-y-1" style={{ color: "var(--muted-foreground)" }}>
              <li>• Use consistent <code>NODE_ID</code> values so re-runs update (not duplicate) lineage</li>
              <li>• The <code>NAMESPACE</code> should follow URI format: <code>system://host/context</code></li>
              <li>• <code>MAPS_TO_SNOWFLAKE_TABLE</code> links external nodes to Snowflake tables in the graph</li>
              <li>• <code>COLUMN_MAPPINGS</code> (VARIANT) enables column-level lineage tracking</li>
            </ul>
          </div>
        </GuideStep>
      </div>
    </motion.div>
  )
}

function LineageContent() {

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [loading, setLoading] = useState(false)
  const [selectedTable, setSelectedTable] = useState<string>("")
  const [tableNames, setTableNames] = useState<string[]>([])
  const [showInternal, setShowInternal] = useState(true)
  const [showExternal, setShowExternal] = useState(true)
  const [impactInfo, setImpactInfo] = useState<ImpactInfo | null>(null)
  const [showGuide, setShowGuide] = useState(false)

  // Stats
  const [stats, setStats] = useState({ sources: 0, snowflake: 0, biTools: 0, totalEdges: 0 })

  // Load table list from catalog
  useEffect(() => {
    fetch("/api/assets?limit=500")
      .then(r => r.json())
      .then(d => setTableNames((d.assets ?? []).map((t: { tableName: string }) => t.tableName)))
      .catch(() => {})
  }, [])

  // Compute impact analysis when a node is clicked
  const onNodeClick = useCallback((_: unknown, node: Node) => {
    // Find all edges to compute upstream/downstream
    const upstream: string[] = []
    const downstream: string[] = []
    const visited = new Set<string>()

    // BFS upstream: who feeds into this node?
    const findUpstream = (nodeId: string) => {
      const queue = [nodeId]
      while (queue.length) {
        const current = queue.shift()!
        for (const e of edges) {
          if (e.target === current && !visited.has(e.source)) {
            visited.add(e.source)
            upstream.push(e.source)
            queue.push(e.source)
          }
        }
      }
    }

    // BFS downstream: what depends on this node?
    const findDownstream = (nodeId: string) => {
      const queue = [nodeId]
      while (queue.length) {
        const current = queue.shift()!
        for (const e of edges) {
          if (e.source === current && !visited.has(e.target)) {
            visited.add(e.target)
            downstream.push(e.target)
            queue.push(e.target)
          }
        }
      }
    }

    findUpstream(node.id)
    visited.clear()
    visited.add(node.id)
    findDownstream(node.id)

    setImpactInfo({
      nodeId: node.id,
      label: String(node.data?.label ?? node.id),
      type: node.type ?? "sfTable",
      upstream,
      downstream,
    })

    // Highlight the connected path, dim everything else
    const connectedIds = new Set([node.id, ...upstream, ...downstream])
    setNodes(nds => nds.map(n => ({
      ...n,
      data: { ...n.data, highlighted: n.id === node.id, dimmed: !connectedIds.has(n.id) },
    })))
  }, [edges, setNodes])

  // Clear impact highlighting
  const clearImpact = () => {
    setImpactInfo(null)
    setNodes(nds => nds.map(n => ({ ...n, data: { ...n.data, highlighted: false, dimmed: false } })))
  }

  const loadLineage = useCallback(async () => {
    setLoading(true)
    try {
      const d = await fetch("/api/lineage").then(r => r.json())

      const newNodes: Node[] = []
      const newEdges: Edge[] = []
      const nodeSet = new Set<string>()
      let sourceCount = 0, sfCount = 0, biCount = 0

      // Add SF table nodes from internal edges
      const internalEdges = d.edges ?? []
      if (showInternal) {
        const sfTables = new Set<string>()
        for (const e of internalEdges) {
          if (!selectedTable || e.source === selectedTable || e.target === selectedTable) {
            sfTables.add(e.source); sfTables.add(e.target)
          }
        }
        for (const t of sfTables) {
          if (!nodeSet.has(t)) {
            newNodes.push({ id: t, type: "sfTable", position: { x: 0, y: 0 }, data: { label: t } })
            nodeSet.add(t); sfCount++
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

        for (const n of extNodes) {
          if (nodeSet.has(n.id)) continue
          const isSource = n.nodeType === "SOURCE"
          const isBI = n.nodeType === "BI"
          const nodeType = isSource ? "extSource" : isBI ? "biTool" : "sfTable"
          const label = isSource || isBI ? (n.fqn.split(".").pop() ?? n.fqn) : (n.mapsToTable || (n.fqn.split(".").pop() ?? n.fqn))
          newNodes.push({
            id: n.id, type: nodeType,
            position: { x: 0, y: 0 },
            data: { label, system: n.systemName, fqn: n.fqn },
          })
          nodeSet.add(n.id)
          if (isSource) sourceCount++
          else if (isBI) biCount++
          else sfCount++
        }

        for (const e of extEdges) {
          const source = e.sourceId
          const target = e.targetId
          if (!nodeSet.has(source) || !nodeSet.has(target)) continue
          if (selectedTable) {
            const sourceNode = extNodes.find((n: Record<string,string>) => n.id === source)
            const targetNode = extNodes.find((n: Record<string,string>) => n.id === target)
            const sourceTable = sourceNode?.mapsToTable || ""
            const targetTable = targetNode?.mapsToTable || ""
            if (sourceTable !== selectedTable && targetTable !== selectedTable) continue
          }
          const isExternal = e.sourceType === "SOURCE" || e.targetType === "BI"
          newEdges.push({
            id: `ext-${e.edgeId}`, source, target,
            style: { stroke: isExternal ? "#8B949E" : "#D29922", strokeWidth: 1.5 },
            markerEnd: { type: MarkerType.ArrowClosed, color: isExternal ? "#8B949E" : "#D29922" },
            animated: true,
          })
        }
      }

      setStats({ sources: sourceCount, snowflake: sfCount, biTools: biCount, totalEdges: newEdges.length })

      // Apply dagre layout
      const { nodes: layoutedNodes, edges: layoutedEdges } = layoutGraph(newNodes, newEdges, {
        direction: "LR",
        nodeWidth: 200,
        nodeHeight: 70,
        rankSep: 120,
        nodeSep: 50,
      })
      setNodes(layoutedNodes); setEdges(layoutedEdges.map(e => ({ ...e, type: "smoothstep" })))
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
          onChange={(e) => { setSelectedTable(e.target.value); clearImpact() }}
          className="ml-2 text-xs px-3 py-1.5 rounded-lg"
          style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}
        >
          <option value="">All tables</option>
          {tableNames.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>

        {/* Stats pills */}
        <div className="flex items-center gap-2 ml-3">
          {stats.sources > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(210,153,34,0.12)", color: "#D29922", border: "1px solid rgba(210,153,34,0.3)" }}>
              {stats.sources} source{stats.sources !== 1 ? "s" : ""}
            </span>
          )}
          {stats.snowflake > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(56,139,253,0.12)", color: "#58A6FF", border: "1px solid rgba(56,139,253,0.3)" }}>
              {stats.snowflake} table{stats.snowflake !== 1 ? "s" : ""}
            </span>
          )}
          {stats.biTools > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(63,185,80,0.12)", color: "#3FB950", border: "1px solid rgba(63,185,80,0.3)" }}>
              {stats.biTools} BI output{stats.biTools !== 1 ? "s" : ""}
            </span>
          )}
          {stats.totalEdges > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(139,148,158,0.12)", color: "#8B949E", border: "1px solid rgba(139,148,158,0.3)" }}>
              {stats.totalEdges} edge{stats.totalEdges !== 1 ? "s" : ""}
            </span>
          )}
        </div>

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
          <button onClick={() => setShowGuide(!showGuide)} className="text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5"
            style={{ background: showGuide ? "rgba(56,139,253,0.12)" : "var(--surface-2)", color: showGuide ? "#58A6FF" : "var(--muted-foreground)", border: `1px solid ${showGuide ? "rgba(56,139,253,0.3)" : "var(--border)"}` }}>
            <BookOpen size={11} /> Setup Guide
          </button>
          <button onClick={() => { loadLineage(); clearImpact() }} disabled={loading} className="text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5"
            style={{ background: "var(--surface-2)", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>
            <RefreshCw size={11} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      {/* Legend + tip */}
      <div className="shrink-0 flex items-center gap-6 px-5 py-2 border-b" style={{ borderColor: "var(--border-subtle)", background: "var(--background)" }}>
        {[
          { label: "Source System", color: "#D29922", dash: false },
          { label: "Snowflake Table", color: "#58A6FF", dash: false },
          { label: "BI Output", color: "#3FB950", dash: false },
          { label: "Internal Dep.", color: "#D29922", dash: true },
          { label: "External Flow", color: "#8B949E", dash: true },
        ].map((l) => (
          <div key={l.label} className="flex items-center gap-1.5 text-xs" style={{ color: "var(--dim-foreground)" }}>
            <div style={{ width: 20, height: 2, background: l.dash ? undefined : l.color, borderRadius: 1, backgroundImage: l.dash ? `repeating-linear-gradient(90deg, ${l.color} 0 4px, transparent 4px 7px)` : undefined }} />
            {l.label}
          </div>
        ))}
        <span className="text-xs ml-auto flex items-center gap-1" style={{ color: "var(--dim-foreground)" }}>
          <Info size={10} /> Click a node for impact analysis
        </span>
      </div>

      {/* OpenLineage Setup Guide */}
      <AnimatePresence>
        {showGuide && <OpenLineageGuide onClose={() => setShowGuide(false)} />}
      </AnimatePresence>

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
          onNodeClick={onNodeClick}
          nodeTypes={NODE_TYPES}
          fitView attributionPosition="bottom-right"
          style={{ background: "var(--background)" }}
          defaultEdgeOptions={{ type: "smoothstep" }}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="var(--border-subtle)" />
          <Controls style={{ background: "var(--surface)", border: "1px solid var(--border)" }} />
          <MiniMap style={{ background: "var(--surface-2)" }} maskColor="rgba(5,13,26,0.7)" nodeColor="var(--brand-primary)" />
        </ReactFlow>

        {/* Impact analysis panel */}
        <AnimatePresence>
          {impactInfo && <ImpactPanel info={impactInfo} onClose={clearImpact} />}
        </AnimatePresence>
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
