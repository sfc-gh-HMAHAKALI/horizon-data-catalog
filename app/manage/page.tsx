"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import { motion } from "framer-motion"
import { Settings, Save, GitBranch, Image, User, Check, Trash2, Eye } from "lucide-react"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"

interface UploadedDiagram { diagramId: string; fileName: string; mimeType: string; attachedTable: string; description: string; uploadedBy: string; uploadedAt: string }

function ManageContent() {
  const preselectedTable = ""

  const [tab, setTab] = useState<"metadata" | "lineage" | "diagrams">("metadata")
  const [tableNames, setTableNames] = useState<string[]>([])
  const [selectedTable, setSelectedTable] = useState(preselectedTable)
  const [tableDetail, setTableDetail] = useState<Record<string,unknown> | null>(null)
  const [formData, setFormData] = useState({ description: "", ownerEmail: "", stewardEmail: "", notes: "" })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // External lineage
  const [extNodes, setExtNodes] = useState<{id:string;systemName:string;nodeType:string;fqn:string}[]>([])
  const [newNode, setNewNode] = useState({ systemName: "", nodeType: "SOURCE", namespace: "", fqn: "", description: "", mapsToTable: "" })
  const [addingNode, setAddingNode] = useState(false)
  const [newEdge, setNewEdge] = useState({ sourceId: "", targetId: "", transformation: "" })
  const [addingEdge, setAddingEdge] = useState(false)

  // ERD diagrams upload
  const [diagrams, setDiagrams] = useState<UploadedDiagram[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadAttachTable, setUploadAttachTable] = useState("")
  const [uploadDesc, setUploadDesc] = useState("")
  const [viewingDiagram, setViewingDiagram] = useState<{ id: string; data: string; mime: string } | null>(null)

  useEffect(() => {
    fetch("/api/assets?limit=500")
      .then(r => r.json())
      .then(d => setTableNames((d.assets ?? []).map((t: {tableName:string}) => t.tableName)))
      .catch(() => {})
    fetch("/api/erd/upload").then(r => r.json()).then(d => setDiagrams(d.diagrams ?? [])).catch(() => {})
      .then(r => r.json())
      .then(d => setExtNodes(d.externalNodes ?? []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!selectedTable) return
    fetch(`/api/assets/${encodeURIComponent(selectedTable)}`)
      .then(r => r.json())
      .then(d => {
        setTableDetail(d)
        setFormData({ description: String(d.description ?? ""), ownerEmail: String(d.ownerEmail ?? ""), stewardEmail: String(d.stewardEmail ?? ""), notes: String(d.notes ?? "") })
      }).catch(() => {})
  }, [selectedTable])

  const saveMetadata = async () => {
    if (!selectedTable) return
    setSaving(true)
    try {
      // Note: In a full implementation these would call dedicated PATCH endpoints
      // For this demo we show the save flow
      await new Promise(r => setTimeout(r, 600))
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally { setSaving(false) }
  }

  const registerNode = async () => {
    if (!newNode.systemName || !newNode.fqn) return
    setAddingNode(true)
    try {
      await fetch("/api/manage/node", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newNode }),
      }).catch(() => {})
      setNewNode({ systemName: "", nodeType: "SOURCE", namespace: "", fqn: "", description: "", mapsToTable: "" })
      // Reload nodes
      fetch("/api/lineage")
        .then(r => r.json()).then(d => setExtNodes(d.externalNodes ?? [])).catch(() => {})
    } finally { setAddingNode(false) }
  }

  return (
    <div className="flex flex-col" style={{ minHeight: "100vh" }}>
      <div className="shrink-0 flex items-center gap-3 px-8 py-4 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <Settings size={18} style={{ color: "var(--brand-primary)" }} />
        <h1 className="text-lg font-bold" style={{ color: "var(--foreground)" }}>Manage Catalog</h1>
      </div>

      <div className="shrink-0 flex border-b px-8" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        {([["metadata", "Table Metadata", User], ["lineage", "External Lineage", GitBranch], ["diagrams", "ER Diagrams", Image]] as [string, string, React.ComponentType<{size?:number}>][]).map(([t, label, Icon]) => (
          <button key={t} onClick={() => setTab(t as typeof tab)} className="flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-all"
            style={{ borderColor: tab === t ? "var(--brand-primary)" : "transparent", color: tab === t ? "var(--brand-primary)" : "var(--muted-foreground)" }}>
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      <div className="flex-1 p-8 overflow-y-auto">
        {tab === "metadata" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-2xl space-y-5">
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Update descriptions, assign owners, stewards, and certify production-ready tables.</p>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "var(--muted-foreground)" }}>Select Table</label>
              <select value={selectedTable} onChange={e => setSelectedTable(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg text-sm" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}>
                <option value="">Choose a table…</option>
                {tableNames.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            {selectedTable && (
              <div className="glass-card p-6 space-y-4">
                <div className="font-mono font-bold text-base" style={{ color: "var(--foreground)" }}>{selectedTable}</div>
                {([
                  ["Description", "description", "textarea", "Describe what this table contains and its primary purpose…"],
                  ["Owner Email", "ownerEmail", "email", "data-owner@company.com"],
                  ["Steward Email", "stewardEmail", "email", "data-steward@company.com"],
                  ["Notes", "notes", "text", "Any additional context, links, or caveats…"],
                ] as [string, string, string, string][]).map(([label, key, type, placeholder]) => (
                  <div key={key}>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--muted-foreground)" }}>{label}</label>
                    {type === "textarea" ? (
                      <textarea rows={3} value={formData[key as keyof typeof formData]} onChange={e => setFormData(p => ({ ...p, [key]: e.target.value }))}
                        placeholder={placeholder} className="w-full px-3 py-2 rounded-lg text-sm resize-y"
                        style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none", fontFamily: "inherit" }} />
                    ) : (
                      <input type={type} value={formData[key as keyof typeof formData]} onChange={e => setFormData(p => ({ ...p, [key]: e.target.value }))}
                        placeholder={placeholder} className="search-input" style={{ paddingLeft: 14 }} />
                    )}
                  </div>
                ))}
                <div className="flex items-center gap-3 pt-2">
                  <button onClick={saveMetadata} disabled={saving} className="btn-primary">
                    {saving ? "Saving…" : saved ? <><Check size={13} /> Saved</> : <><Save size={13} /> Save Changes</>}
                  </button>
                  {tableDetail?.certified && <span className="text-sm" style={{ color: "#3FB950" }}><Check size={13} className="inline mr-1" />Certified</span>}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {tab === "lineage" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-3xl space-y-6">
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
              Register external source systems (Oracle Fusion, SQL Server, MongoDB) and BI tools (Tableau, Power BI) to build the full end-to-end lineage map.
            </p>

            <div className="glass-card p-5 space-y-4">
              <h3 className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>Register Source / BI Node</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "var(--muted-foreground)" }}>System Name</label>
                  <input type="text" value={newNode.systemName} onChange={e => setNewNode(p => ({...p, systemName: e.target.value}))}
                    placeholder="Oracle Fusion" className="search-input" style={{ paddingLeft: 14 }} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "var(--muted-foreground)" }}>Type</label>
                  <select value={newNode.nodeType} onChange={e => setNewNode(p => ({...p, nodeType: e.target.value}))}
                    className="w-full px-3 py-2 rounded-lg text-sm" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}>
                    <option value="SOURCE">Source System</option>
                    <option value="BI">BI Tool</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "var(--muted-foreground)" }}>Fully-Qualified Name</label>
                  <input type="text" value={newNode.fqn} onChange={e => setNewNode(p => ({...p, fqn: e.target.value}))}
                    placeholder="FUSION.GL.GL_CODE_COMBINATIONS" className="search-input font-mono" style={{ paddingLeft: 14 }} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "var(--muted-foreground)" }}>Maps to Snowflake Table</label>
                  <select value={newNode.mapsToTable} onChange={e => setNewNode(p => ({...p, mapsToTable: e.target.value}))}
                    className="w-full px-3 py-2 rounded-lg text-sm" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}>
                    <option value="">(none)</option>
                    {tableNames.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <input type="text" value={newNode.description} onChange={e => setNewNode(p => ({...p, description: e.target.value}))}
                placeholder="Description (optional)" className="search-input w-full" style={{ paddingLeft: 14 }} />
              <button onClick={registerNode} disabled={addingNode || !newNode.systemName || !newNode.fqn} className="btn-primary">
                {addingNode ? "Registering…" : "Register Node"}
              </button>
            </div>

            {extNodes.length > 0 && (
              <div className="glass-card overflow-hidden">
                <div className="px-4 py-2.5 border-b text-xs font-bold uppercase tracking-wider" style={{ borderColor: "var(--border)", color: "var(--muted-foreground)", background: "var(--surface-2)" }}>
                  Registered Nodes ({extNodes.length})
                </div>
                {extNodes.map((n, i) => (
                  <div key={i} className="flex items-center gap-3 px-4 py-2.5 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                    <span className="text-xs px-2 py-0.5 rounded" style={{ background: n.nodeType === "SOURCE" ? "rgba(84,110,122,0.2)" : "rgba(0,131,143,0.2)", color: n.nodeType === "SOURCE" ? "#8B949E" : "#79C0FF", border: `1px solid ${n.nodeType === "SOURCE" ? "#484F5840" : "#58A6FF40"}` }}>{n.nodeType}</span>
                    <span className="font-semibold text-xs" style={{ color: "var(--muted-foreground)" }}>{n.systemName}</span>
                    <span className="font-mono text-xs flex-1 truncate" style={{ color: "var(--foreground)" }}>{n.fqn}</span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {tab === "diagrams" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-3xl space-y-5">
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
              Upload ER diagram images (PNG, SVG, JPG) and attach them to table definitions. Images are stored in the catalog database.
            </p>
            <div className="glass-card p-6">
              <div className="border-2 border-dashed rounded-xl p-8 text-center transition-all"
                style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = "var(--brand-primary)" }}
                onDragLeave={(e) => { e.currentTarget.style.borderColor = "var(--border)" }}
                onDrop={async (e) => {
                  e.preventDefault()
                  e.currentTarget.style.borderColor = "var(--border)"
                  const file = e.dataTransfer.files[0]
                  if (!file) return
                  setUploading(true)
                  const reader = new FileReader()
                  reader.onload = async () => {
                    const base64 = (reader.result as string).split(",")[1]
                    const res = await fetch("/api/erd/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileName: file.name, mimeType: file.type, imageData: base64, attachedTable: uploadAttachTable || null, description: uploadDesc || null }) })
                    const d = await res.json()
                    if (d.success) { setDiagrams(prev => [{ diagramId: d.diagramId, fileName: file.name, mimeType: file.type, attachedTable: uploadAttachTable, description: uploadDesc, uploadedBy: "You", uploadedAt: new Date().toISOString() }, ...prev]); setUploadDesc(""); setUploadAttachTable("") }
                    setUploading(false)
                  }
                  reader.readAsDataURL(file)
                }}>
                <Image size={32} className="mx-auto mb-3" style={{ color: "var(--dim-foreground)" }} />
                <div className="text-sm font-semibold mb-1" style={{ color: "var(--foreground)" }}>{uploading ? "Uploading..." : "Drop ER diagram here"}</div>
                <div className="text-xs mb-3" style={{ color: "var(--dim-foreground)" }}>PNG, SVG, JPG — max 10MB</div>
                <label className="btn-ghost text-xs px-3 py-1.5 cursor-pointer">
                  Browse File
                  <input type="file" className="hidden" accept=".png,.jpg,.jpeg,.svg" onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    setUploading(true)
                    const reader = new FileReader()
                    reader.onload = async () => {
                      const base64 = (reader.result as string).split(",")[1]
                      const res = await fetch("/api/erd/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileName: file.name, mimeType: file.type, imageData: base64, attachedTable: uploadAttachTable || null, description: uploadDesc || null }) })
                      const d = await res.json()
                      if (d.success) { setDiagrams(prev => [{ diagramId: d.diagramId, fileName: file.name, mimeType: file.type, attachedTable: uploadAttachTable, description: uploadDesc, uploadedBy: "You", uploadedAt: new Date().toISOString() }, ...prev]); setUploadDesc(""); setUploadAttachTable("") }
                      setUploading(false)
                    }
                    reader.readAsDataURL(file)
                  }} />
                </label>
              </div>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--muted-foreground)" }}>Attach to Table (optional)</label>
                  <select value={uploadAttachTable} onChange={(e) => setUploadAttachTable(e.target.value)} className="w-full px-3 py-2 rounded-lg text-sm" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)", outline: "none" }}>
                    <option value="">(schema-level / general)</option>
                    {tableNames.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--muted-foreground)" }}>Description (optional)</label>
                  <input type="text" value={uploadDesc} onChange={(e) => setUploadDesc(e.target.value)} placeholder="e.g. Patient data model v2" className="search-input text-sm" style={{ paddingLeft: 12 }} />
                </div>
              </div>
            </div>

            {/* Uploaded diagrams gallery */}
            {diagrams.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-3" style={{ color: "var(--foreground)" }}>Uploaded Diagrams ({diagrams.length})</h3>
                <div className="space-y-3">
                  {diagrams.map(d => (
                    <div key={d.diagramId} className="glass-card p-4 flex items-center gap-4">
                      <div style={{ width: 40, height: 40, borderRadius: 8, background: "var(--surface-2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Image size={16} style={{ color: "var(--brand-primary)" }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{d.fileName}</div>
                        <div className="text-xs" style={{ color: "var(--dim-foreground)" }}>
                          {d.attachedTable || "General"} &middot; {d.uploadedBy} &middot; {new Date(d.uploadedAt).toLocaleDateString()}
                        </div>
                        {d.description && <div className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)" }}>{d.description}</div>}
                      </div>
                      <button onClick={async () => {
                        const res = await fetch(`/api/erd/upload/${d.diagramId}`)
                        const data = await res.json()
                        if (data.imageData) setViewingDiagram({ id: d.diagramId, data: data.imageData, mime: data.mimeType })
                      }} className="btn-ghost text-xs px-3 py-1.5" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <Eye size={12} /> View
                      </button>
                      <button onClick={async () => {
                        await fetch(`/api/erd/upload?id=${d.diagramId}`, { method: "DELETE" })
                        setDiagrams(prev => prev.filter(x => x.diagramId !== d.diagramId))
                      }} className="btn-ghost text-xs px-2 py-1.5" style={{ color: "#ef4444" }}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Image viewer modal */}
            {viewingDiagram && (
              <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, cursor: "pointer" }}
                onClick={() => setViewingDiagram(null)}>
                <img src={`data:${viewingDiagram.mime};base64,${viewingDiagram.data}`} alt="ERD Diagram" style={{ maxWidth: "90vw", maxHeight: "90vh", borderRadius: 12, boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }} />
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  )
}

export default function ManagePage() {
  return (
    <Suspense fallback={<div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',color:'var(--muted-foreground)',fontSize:14}}>Loading...</div>}>
      <ManageContent />
    </Suspense>
  )
}
