"use client"

import { useEffect, useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
  GitPullRequest,
  Check,
  X,
  Clock,
  User,
  Shield,
  Plus,
  Database,
  MessageSquare,
} from "lucide-react"

interface AccessRequest {
  requestId: string
  requester: string
  targetObject: string
  requestedRole: string
  privilege: string
  reason: string
  status: string
  approver: string
  approvalNote: string
  createdAt: string
  resolvedAt: string
}

type TabKey = "PENDING" | "APPROVED" | "REJECTED"
type ViewMode = "list" | "board"

export default function WorkflowsPage() {
  const [requests, setRequests] = useState<AccessRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<TabKey>("PENDING")
  const [viewMode, setViewMode] = useState<ViewMode>("board")
  const [showNewForm, setShowNewForm] = useState(false)
  const [formData, setFormData] = useState({
    requester: "",
    targetObject: "",
    requestedRole: "",
    privilege: "SELECT",
    reason: "",
  })
  const [submitting, setSubmitting] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const fetchRequests = useCallback(async () => {
    try {
      const res = await fetch("/api/workflows")
      const data = await res.json()
      if (data.requests) setRequests(data.requests)
    } catch {
      /* silent */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchRequests()
  }, [fetchRequests])

  const filtered = requests.filter((r) => r.status === activeTab)

  const counts: Record<TabKey, number> = {
    PENDING: requests.filter((r) => r.status === "PENDING").length,
    APPROVED: requests.filter((r) => r.status === "APPROVED").length,
    REJECTED: requests.filter((r) => r.status === "REJECTED").length,
  }

  const handleAction = async (
    requestId: string,
    action: "approve" | "reject"
  ) => {
    setActionLoading(requestId)
    try {
      await fetch("/api/workflows", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          action,
          approver: "admin@company.com",
          note: action === "approve" ? "Approved via catalog" : "Rejected",
        }),
      })
      await fetchRequests()
    } catch {
      /* silent */
    } finally {
      setActionLoading(null)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      setShowNewForm(false)
      setFormData({
        requester: "",
        targetObject: "",
        requestedRole: "",
        privilege: "SELECT",
        reason: "",
      })
      await fetchRequests()
    } catch {
      /* silent */
    } finally {
      setSubmitting(false)
    }
  }

  const formatDate = (d: string) => {
    if (!d) return "—"
    try {
      return new Date(d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    } catch {
      return d
    }
  }

  const statusBadgeStyle = (status: string): React.CSSProperties => {
    const base: React.CSSProperties = {
      display: "inline-flex",
      alignItems: "center",
      gap: 4,
      padding: "3px 10px",
      borderRadius: 12,
      fontSize: 11,
      fontWeight: 600,
      textTransform: "uppercase",
      letterSpacing: "0.5px",
    }
    switch (status) {
      case "PENDING":
        return { ...base, background: "rgba(234,179,8,0.15)", color: "#eab308" }
      case "APPROVED":
        return {
          ...base,
          background: "rgba(34,197,94,0.15)",
          color: "#22c55e",
        }
      case "REJECTED":
        return {
          ...base,
          background: "rgba(239,68,68,0.15)",
          color: "#ef4444",
        }
      default:
        return base
    }
  }

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    {
      key: "PENDING",
      label: "Pending",
      icon: <Clock size={14} />,
    },
    {
      key: "APPROVED",
      label: "Approved",
      icon: <Check size={14} />,
    },
    {
      key: "REJECTED",
      label: "Rejected",
      icon: <X size={14} />,
    },
  ]

  return (
    <div
      style={{
        padding: "32px 40px",
        minHeight: "100vh",
        background: "var(--background)",
        color: "var(--foreground)",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 32,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: "rgba(59,130,246,0.15)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <GitPullRequest size={20} color="var(--brand-primary)" />
          </div>
          <div>
            <h1
              style={{
                fontSize: 22,
                fontWeight: 700,
                margin: 0,
                color: "var(--foreground)",
              }}
            >
              Governance Workflows
            </h1>
            <p
              style={{
                fontSize: 13,
                color: "var(--muted-foreground)",
                margin: 0,
                marginTop: 2,
              }}
            >
              Manage access requests and approval workflows
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowNewForm(true)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "9px 16px",
            background: "var(--brand-primary)",
            color: "#fff",
            border: "none",
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            transition: "opacity 0.15s",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
        >
          <Plus size={14} />
          New Request
        </button>
      </div>

      {/* New Request Modal */}
      <AnimatePresence>
        {showNewForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              backdropFilter: "blur(4px)",
            }}
            onClick={() => setShowNewForm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: 14,
                padding: 28,
                width: 480,
                maxWidth: "90vw",
              }}
            >
              <h2
                style={{
                  margin: "0 0 20px",
                  fontSize: 17,
                  fontWeight: 700,
                  color: "var(--foreground)",
                }}
              >
                New Access Request
              </h2>
              <form onSubmit={handleSubmit}>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                  }}
                >
                  <label style={{ fontSize: 12, color: "var(--dim-foreground)" }}>
                    Requester Email
                    <input
                      type="email"
                      required
                      value={formData.requester}
                      onChange={(e) =>
                        setFormData({ ...formData, requester: e.target.value })
                      }
                      style={inputStyle}
                      placeholder="user@company.com"
                    />
                  </label>
                  <label style={{ fontSize: 12, color: "var(--dim-foreground)" }}>
                    Target Object
                    <input
                      type="text"
                      required
                      value={formData.targetObject}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          targetObject: e.target.value,
                        })
                      }
                      style={inputStyle}
                      placeholder="DB.SCHEMA.TABLE"
                    />
                  </label>
                  <div style={{ display: "flex", gap: 12 }}>
                    <label
                      style={{
                        fontSize: 12,
                        color: "var(--dim-foreground)",
                        flex: 1,
                      }}
                    >
                      Requested Role
                      <input
                        type="text"
                        value={formData.requestedRole}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            requestedRole: e.target.value,
                          })
                        }
                        style={inputStyle}
                        placeholder="ANALYST_ROLE"
                      />
                    </label>
                    <label
                      style={{
                        fontSize: 12,
                        color: "var(--dim-foreground)",
                        flex: 1,
                      }}
                    >
                      Privilege
                      <select
                        value={formData.privilege}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            privilege: e.target.value,
                          })
                        }
                        style={{ ...inputStyle, cursor: "pointer" }}
                      >
                        <option value="SELECT">SELECT</option>
                        <option value="INSERT">INSERT</option>
                        <option value="UPDATE">UPDATE</option>
                        <option value="DELETE">DELETE</option>
                        <option value="ALL">ALL PRIVILEGES</option>
                      </select>
                    </label>
                  </div>
                  <label style={{ fontSize: 12, color: "var(--dim-foreground)" }}>
                    Reason
                    <textarea
                      value={formData.reason}
                      onChange={(e) =>
                        setFormData({ ...formData, reason: e.target.value })
                      }
                      style={{ ...inputStyle, minHeight: 72, resize: "vertical" }}
                      placeholder="Business justification for access..."
                    />
                  </label>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: 10,
                    marginTop: 20,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setShowNewForm(false)}
                    style={{
                      padding: "8px 16px",
                      background: "var(--surface-2)",
                      color: "var(--foreground)",
                      border: "1px solid var(--border)",
                      borderRadius: 7,
                      fontSize: 13,
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{
                      padding: "8px 18px",
                      background: "var(--brand-primary)",
                      color: "#fff",
                      border: "none",
                      borderRadius: 7,
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: submitting ? "not-allowed" : "pointer",
                      opacity: submitting ? 0.6 : 1,
                    }}
                  >
                    {submitting ? "Submitting..." : "Submit Request"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* View Toggle + Tabs */}
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 24 }}>
        <div style={{ display: "flex", gap: 4, background: "var(--surface)", padding: 4, borderRadius: 10, border: "1px solid var(--border)" }}>
          {(["board", "list"] as ViewMode[]).map(v => (
            <button key={v} onClick={() => setViewMode(v)}
              style={{ padding: "6px 14px", borderRadius: 7, border: "none", fontSize: 12, fontWeight: 500, cursor: "pointer", background: viewMode === v ? "var(--surface-2)" : "transparent", color: viewMode === v ? "var(--foreground)" : "var(--muted-foreground)", textTransform: "capitalize" }}>
              {v === "board" ? "Board" : "List"}
            </button>
          ))}
        </div>
      </div>

      {/* ═══ BOARD VIEW (Kanban) ═══ */}
      {viewMode === "board" && !loading && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, minHeight: 400 }}>
          {(["PENDING", "APPROVED", "REJECTED"] as TabKey[]).map(status => {
            const col = requests.filter(r => r.status === status)
            const colColor = status === "PENDING" ? "#eab308" : status === "APPROVED" ? "#22c55e" : "#ef4444"
            return (
              <div key={status} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, display: "flex", flexDirection: "column", overflow: "hidden" }}>
                <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: colColor }} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--foreground)" }}>{status}</span>
                  <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: colColor, background: `${colColor}18`, padding: "2px 8px", borderRadius: 10 }}>{col.length}</span>
                </div>
                <div style={{ flex: 1, overflow: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                  {col.length === 0 && <div style={{ textAlign: "center", padding: 24, color: "var(--dim-foreground)", fontSize: 12 }}>No requests</div>}
                  {col.map(req => (
                    <div key={req.requestId} style={{ background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--foreground)", marginBottom: 4 }}>{req.targetObject}</div>
                      <div style={{ fontSize: 11, color: "var(--muted-foreground)", marginBottom: 6 }}>{req.requester} &middot; {req.privilege}</div>
                      {req.reason && <div style={{ fontSize: 10, color: "var(--dim-foreground)", marginBottom: 6, lineHeight: 1.4 }}>{req.reason.slice(0, 80)}</div>}
                      {status === "PENDING" && (
                        <div style={{ display: "flex", gap: 6 }}>
                          <button onClick={() => handleAction(req.requestId, "approve")} disabled={actionLoading === req.requestId}
                            style={{ flex: 1, padding: "4px 8px", fontSize: 10, fontWeight: 600, borderRadius: 5, border: "none", cursor: "pointer", background: "rgba(34,197,94,0.15)", color: "#22c55e" }}>Approve</button>
                          <button onClick={() => handleAction(req.requestId, "reject")} disabled={actionLoading === req.requestId}
                            style={{ flex: 1, padding: "4px 8px", fontSize: 10, fontWeight: 600, borderRadius: 5, border: "none", cursor: "pointer", background: "rgba(239,68,68,0.15)", color: "#ef4444" }}>Reject</button>
                        </div>
                      )}
                      {req.approver && status !== "PENDING" && <div style={{ fontSize: 10, color: "var(--dim-foreground)", marginTop: 4 }}>by {req.approver}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ═══ LIST VIEW (original tabs) ═══ */}
      {viewMode === "list" && (
        <>
      {/* Tab switcher */}
      <div style={{ display: "flex", gap: 4, marginBottom: 24, background: "var(--surface)", padding: 4, borderRadius: 10, border: "1px solid var(--border)", width: "fit-content" }}>
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setActiveTab(t.key)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 7, border: "none", fontSize: 13, fontWeight: 500, cursor: "pointer", background: activeTab === t.key ? "var(--surface-2)" : "transparent", color: activeTab === t.key ? "var(--foreground)" : "var(--muted-foreground)" }}>
            {t.icon} {t.label}
            <span style={{ background: activeTab === t.key ? "var(--brand-primary)" : "var(--surface-2)", color: activeTab === t.key ? "#fff" : "var(--muted-foreground)", fontSize: 11, fontWeight: 700, padding: "1px 7px", borderRadius: 10, minWidth: 18, textAlign: "center" }}>{counts[t.key]}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div
          style={{
            textAlign: "center",
            padding: 60,
            color: "var(--muted-foreground)",
          }}
        >
          Loading workflows...
        </div>
      ) : filtered.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: 60,
            color: "var(--muted-foreground)",
          }}
        >
          <GitPullRequest
            size={32}
            style={{ opacity: 0.4, marginBottom: 12 }}
          />
          <p style={{ margin: 0, fontSize: 14 }}>
            No {activeTab.toLowerCase()} requests
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <AnimatePresence mode="popLayout">
            {filtered.map((req, idx) => (
              <motion.div
                key={req.requestId}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ delay: idx * 0.03, duration: 0.2 }}
                style={{
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  padding: 20,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        background: "var(--surface-2)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <User size={15} color="var(--dim-foreground)" />
                    </div>
                    <div>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: "var(--foreground)",
                        }}
                      >
                        {req.requester}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: "var(--muted-foreground)",
                          marginTop: 1,
                        }}
                      >
                        <Clock
                          size={10}
                          style={{
                            display: "inline",
                            marginRight: 4,
                            verticalAlign: "middle",
                          }}
                        />
                        {formatDate(req.createdAt)}
                      </div>
                    </div>
                  </div>
                  <span style={statusBadgeStyle(req.status)}>
                    {req.status === "PENDING" && <Clock size={10} />}
                    {req.status === "APPROVED" && <Check size={10} />}
                    {req.status === "REJECTED" && <X size={10} />}
                    {req.status}
                  </span>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1fr",
                    gap: 12,
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      background: "var(--surface-2)",
                      padding: "10px 12px",
                      borderRadius: 8,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: 11,
                        color: "var(--muted-foreground)",
                        marginBottom: 4,
                      }}
                    >
                      <Database size={10} />
                      Target Object
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--foreground)",
                        wordBreak: "break-all",
                      }}
                    >
                      {req.targetObject}
                    </div>
                  </div>
                  <div
                    style={{
                      background: "var(--surface-2)",
                      padding: "10px 12px",
                      borderRadius: 8,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: 11,
                        color: "var(--muted-foreground)",
                        marginBottom: 4,
                      }}
                    >
                      <Shield size={10} />
                      Role / Privilege
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--foreground)",
                      }}
                    >
                      {req.requestedRole || "—"}
                      <span
                        style={{
                          marginLeft: 6,
                          fontSize: 10,
                          padding: "2px 6px",
                          background: "rgba(59,130,246,0.12)",
                          color: "var(--brand-primary)",
                          borderRadius: 4,
                          fontWeight: 600,
                        }}
                      >
                        {req.privilege}
                      </span>
                    </div>
                  </div>
                  <div
                    style={{
                      background: "var(--surface-2)",
                      padding: "10px 12px",
                      borderRadius: 8,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: 11,
                        color: "var(--muted-foreground)",
                        marginBottom: 4,
                      }}
                    >
                      <MessageSquare size={10} />
                      Reason
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--dim-foreground)",
                        lineHeight: 1.4,
                      }}
                    >
                      {req.reason || "No reason provided"}
                    </div>
                  </div>
                </div>

                {req.status !== "PENDING" && req.approver && (
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--muted-foreground)",
                      borderTop: "1px solid var(--border)",
                      paddingTop: 10,
                      marginTop: 4,
                    }}
                  >
                    {req.status === "APPROVED" ? "Approved" : "Rejected"} by{" "}
                    <strong style={{ color: "var(--dim-foreground)" }}>
                      {req.approver}
                    </strong>
                    {req.approvalNote && ` — "${req.approvalNote}"`}
                    {req.resolvedAt && ` on ${formatDate(req.resolvedAt)}`}
                  </div>
                )}

                {req.status === "PENDING" && (
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      marginTop: 8,
                      borderTop: "1px solid var(--border)",
                      paddingTop: 14,
                    }}
                  >
                    <button
                      onClick={() => handleAction(req.requestId, "approve")}
                      disabled={actionLoading === req.requestId}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "7px 14px",
                        background: "rgba(34,197,94,0.12)",
                        color: "#22c55e",
                        border: "1px solid rgba(34,197,94,0.3)",
                        borderRadius: 7,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor:
                          actionLoading === req.requestId
                            ? "not-allowed"
                            : "pointer",
                        opacity: actionLoading === req.requestId ? 0.5 : 1,
                        transition: "all 0.15s",
                      }}
                    >
                      <Check size={13} />
                      Approve
                    </button>
                    <button
                      onClick={() => handleAction(req.requestId, "reject")}
                      disabled={actionLoading === req.requestId}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "7px 14px",
                        background: "rgba(239,68,68,0.1)",
                        color: "#ef4444",
                        border: "1px solid rgba(239,68,68,0.3)",
                        borderRadius: 7,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor:
                          actionLoading === req.requestId
                            ? "not-allowed"
                            : "pointer",
                        opacity: actionLoading === req.requestId ? 0.5 : 1,
                        transition: "all 0.15s",
                      }}
                    >
                      <X size={13} />
                      Reject
                    </button>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
      </>
      )}
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  marginTop: 5,
  padding: "9px 12px",
  background: "var(--surface-2)",
  border: "1px solid var(--border)",
  borderRadius: 7,
  fontSize: 13,
  color: "var(--foreground)",
  outline: "none",
  boxSizing: "border-box",
}
