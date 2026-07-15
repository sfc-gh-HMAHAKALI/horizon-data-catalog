"use client"

import { useEffect, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Shield, ShieldCheck, AlertTriangle, Lock, Eye, Tag, CheckCircle, ChevronRight, ChevronLeft, HelpCircle } from "lucide-react"

interface Control {
  id: string; section: string; name: string; description: string
  measurable: "auto" | "manual"; result?: string; value?: string
}

interface Framework {
  id: string; name: string; description: string; controls: Control[]; coverage: number
}

interface ComplianceSummary {
  totalTables: number; taggedTables: number; maskedColumns: number; totalColumns: number
}

export default function CompliancePage() {
  const [frameworks, setFrameworks] = useState<Framework[]>([])
  const [summary, setSummary] = useState<ComplianceSummary>({ totalTables: 0, taggedTables: 0, maskedColumns: 0, totalColumns: 0 })
  const [loading, setLoading] = useState(true)
  const [selectedFw, setSelectedFw] = useState<string | null>(null)
  const [filterStatus, setFilterStatus] = useState<string>("")

  useEffect(() => {
    fetch("/api/compliance")
      .then(r => r.json())
      .then(d => { setFrameworks(d.frameworks ?? []); setSummary(d.summary ?? {}) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: "var(--background)" }}>
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }}
          style={{ width: 40, height: 40, border: "3px solid var(--border)", borderTopColor: "#6366f1", borderRadius: "50%" }} />
      </div>
    )
  }

  const activeFw = frameworks.find(f => f.id === selectedFw)

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: "var(--background)", overflow: "hidden" }}>
      {/* Header */}
      <div style={{ padding: "16px 32px", borderBottom: "1px solid var(--border)", background: "var(--surface)", display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
        <Shield size={20} style={{ color: "#6366f1" }} />
        <h1 style={{ fontSize: 18, fontWeight: 700, color: "var(--foreground)" }}>Privacy & Compliance</h1>
        {activeFw && (
          <>
            <ChevronRight size={14} style={{ color: "var(--dim-foreground)" }} />
            <span style={{ fontSize: 14, fontWeight: 600, color: "var(--brand-primary)" }}>{activeFw.name}</span>
          </>
        )}
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: 32 }}>
        <AnimatePresence mode="wait">
          {!activeFw ? (
            /* ═══ FRAMEWORK LIST VIEW ═══ */
            <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <p style={{ color: "var(--muted-foreground)", marginBottom: 24, fontSize: 14 }}>
                Compliance posture measured from Snowflake metadata: tag coverage, masking policies, classification, access controls, and audit logs.
                Click a framework to see individual control status.
              </p>

              {/* Quick stats */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 32 }}>
                <MiniStat label="Tables Tagged" value={`${summary.taggedTables} / ${summary.totalTables}`} icon={<Tag size={14} />} />
                <MiniStat label="Masking Policies" value={String(summary.maskedColumns)} icon={<Lock size={14} />} />
                <MiniStat label="Total Columns" value={String(summary.totalColumns)} icon={<Eye size={14} />} />
              </div>

              {/* Framework cards */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                {frameworks.map(fw => {
                  const metCount = fw.controls.filter(c => c.result === "met").length
                  const gapCount = fw.controls.filter(c => c.result === "gap").length
                  const manualCount = fw.controls.filter(c => c.result === "unknown").length
                  const coverageColor = fw.coverage >= 70 ? "#22c55e" : fw.coverage >= 40 ? "#eab308" : "#ef4444"
                  return (
                    <motion.div key={fw.id} whileHover={{ scale: 1.01 }}
                      onClick={() => setSelectedFw(fw.id)}
                      style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, padding: 28, cursor: "pointer", position: "relative", overflow: "hidden" }}>
                      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, background: `linear-gradient(90deg, ${coverageColor}, transparent)` }} />
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                        <h3 style={{ fontSize: 20, fontWeight: 700, color: "var(--foreground)" }}>{fw.name}</h3>
                        <div style={{ fontSize: 28, fontWeight: 800, color: coverageColor }}>{fw.coverage}%</div>
                      </div>
                      <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginBottom: 16, lineHeight: 1.5 }}>{fw.description}</p>
                      {/* Progress bar */}
                      <div style={{ height: 8, borderRadius: 4, background: "var(--surface-2)", overflow: "hidden", marginBottom: 12 }}>
                        <div style={{ width: `${fw.coverage}%`, height: "100%", borderRadius: 4, background: coverageColor, transition: "width 0.5s" }} />
                      </div>
                      {/* Control summary chips */}
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <Chip color="#22c55e" label={`${metCount} met`} />
                        {gapCount > 0 && <Chip color="#ef4444" label={`${gapCount} gaps`} />}
                        {manualCount > 0 && <Chip color="#6b7280" label={`${manualCount} manual`} />}
                        <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--dim-foreground)", display: "flex", alignItems: "center", gap: 4 }}>
                          {fw.controls.length} controls <ChevronRight size={12} />
                        </span>
                      </div>
                    </motion.div>
                  )
                })}
              </div>

              {/* Add custom framework hint */}
              <div style={{ marginTop: 24, padding: 16, background: "var(--surface)", border: "1px dashed var(--border)", borderRadius: 10, textAlign: "center" }}>
                <p style={{ fontSize: 12, color: "var(--dim-foreground)" }}>
                  Additional frameworks (SOC 2, PCI-DSS, custom) can be configured by adding controls to the compliance engine. Contact your admin or extend the API.
                </p>
              </div>
            </motion.div>
          ) : (
            /* ═══ FRAMEWORK DETAIL VIEW ═══ */
            <motion.div key="detail" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <button onClick={() => { setSelectedFw(null); setFilterStatus("") }}
                style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--brand-primary)", background: "none", border: "none", cursor: "pointer", marginBottom: 16, fontWeight: 500 }}>
                <ChevronLeft size={14} /> Back to all frameworks
              </button>

              <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 24 }}>
                <div>
                  <h2 style={{ fontSize: 22, fontWeight: 700, color: "var(--foreground)" }}>{activeFw.name}</h2>
                  <p style={{ fontSize: 13, color: "var(--muted-foreground)", marginTop: 4 }}>{activeFw.description}</p>
                </div>
                <div style={{ marginLeft: "auto", textAlign: "center" }}>
                  <div style={{ fontSize: 36, fontWeight: 800, color: activeFw.coverage >= 70 ? "#22c55e" : activeFw.coverage >= 40 ? "#eab308" : "#ef4444" }}>{activeFw.coverage}%</div>
                  <div style={{ fontSize: 10, color: "var(--muted-foreground)" }}>Coverage</div>
                </div>
              </div>

              {/* Filter chips */}
              <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
                {[{ key: "", label: "All" }, { key: "met", label: "Met" }, { key: "gap", label: "Gaps" }, { key: "unknown", label: "Manual" }].map(f => (
                  <button key={f.key} onClick={() => setFilterStatus(f.key)}
                    style={{ padding: "5px 12px", fontSize: 11, fontWeight: 500, borderRadius: 6, cursor: "pointer", border: `1px solid ${filterStatus === f.key ? "rgba(56,139,253,0.3)" : "var(--border)"}`, background: filterStatus === f.key ? "rgba(56,139,253,0.08)" : "var(--surface)", color: filterStatus === f.key ? "var(--brand-primary)" : "var(--muted-foreground)" }}>
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Controls list */}
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {activeFw.controls
                  .filter(c => !filterStatus || c.result === filterStatus)
                  .map(control => (
                  <div key={control.id}
                    style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: 16, display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <StatusIcon status={control.result ?? "unknown"} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--foreground)" }}>{control.name}</span>
                        <span style={{ fontSize: 10, fontFamily: "monospace", color: "var(--dim-foreground)", background: "var(--surface-2)", padding: "1px 6px", borderRadius: 4 }}>{control.section}</span>
                        {control.measurable === "manual" && (
                          <span style={{ fontSize: 9, color: "#6b7280", background: "rgba(107,114,128,0.1)", padding: "1px 6px", borderRadius: 4, display: "flex", alignItems: "center", gap: 3 }}>
                            <HelpCircle size={8} /> Manual
                          </span>
                        )}
                      </div>
                      <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginBottom: 4, lineHeight: 1.4 }}>{control.description}</p>
                      {control.value && (
                        <p style={{ fontSize: 11, color: control.result === "met" ? "#22c55e" : control.result === "gap" ? "#ef4444" : "var(--dim-foreground)", fontStyle: "italic" }}>
                          {control.value}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function StatusIcon({ status }: { status: string }) {
  if (status === "met") return <CheckCircle size={18} style={{ color: "#22c55e", flexShrink: 0, marginTop: 2 }} />
  if (status === "gap") return <AlertTriangle size={18} style={{ color: "#ef4444", flexShrink: 0, marginTop: 2 }} />
  if (status === "partial") return <ShieldCheck size={18} style={{ color: "#eab308", flexShrink: 0, marginTop: 2 }} />
  return <HelpCircle size={18} style={{ color: "#6b7280", flexShrink: 0, marginTop: 2 }} />
}

function Chip({ color, label }: { color: string; label: string }) {
  return <span style={{ fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 4, background: `${color}15`, color, border: `1px solid ${color}30` }}>{label}</span>
}

function MiniStat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "14px 16px", display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ color: "#6366f1" }}>{icon}</div>
      <div>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--foreground)" }}>{value}</div>
        <div style={{ fontSize: 10, color: "var(--muted-foreground)" }}>{label}</div>
      </div>
    </div>
  )
}
