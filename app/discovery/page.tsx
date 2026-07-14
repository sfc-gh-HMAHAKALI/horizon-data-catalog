"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Search, Filter, Star, User, Tag, X, ChevronRight, Database, Eye, Key, Shield, ExternalLink } from "lucide-react"
import { truncate } from "@/lib/utils"

interface Asset {
  tableName: string; db: string; schema: string; notes: string
  domainName: string; domainIcon: string; domainColor: string
  ownerEmail: string; stewardEmail: string; certified: boolean; domainId: string
}

interface Domain {
  id: string; name: string; description: string; icon: string; color: string
  ownerEmail: string; tableCount?: number; certifiedTables?: number
}

function DiscoveryContent() {

  const [keyword, setKeyword] = useState("")
  const [selectedDomain, setSelectedDomain] = useState("")
  const [filterCertified, setFilterCertified] = useState(false)
  const [filterHasDesc, setFilterHasDesc] = useState<string>("")
  const [domains, setDomains] = useState<Domain[]>([])
  const [assets, setAssets] = useState<Asset[]>([])
  const [loadingAssets, setLoadingAssets] = useState(false)
  const [selectedAsset, setSelectedAsset] = useState<string | null>(null)
  const [assetDetail, setAssetDetail] = useState<Record<string,unknown> | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // Load domains
  useEffect(() => {
    fetch("/api/domains")
      .then(r => r.json()).then(d => setDomains(d.domains ?? []))
      .catch(() => {})
  }, [])

  // Load assets
  const loadAssets = useCallback(() => {
    setLoadingAssets(true)
    const params = new URLSearchParams({
      ...(keyword && { q: keyword }),
      ...(selectedDomain && { domain: selectedDomain }),
      ...(filterCertified && { certified: "true" }),
      ...(filterHasDesc && { hasDesc: filterHasDesc }),
    })
    fetch(`/api/assets?${params}`)
      .then(r => r.json())
      .then(d => { setAssets(d.assets ?? []); setLoadingAssets(false) })
      .catch(() => setLoadingAssets(false))
  }, [keyword, selectedDomain, filterCertified, filterHasDesc])

  useEffect(() => { loadAssets() }, [loadAssets])

  // Load asset detail
  useEffect(() => {
    if (!selectedAsset) return
    setLoadingDetail(true)
    fetch(`/api/assets/${encodeURIComponent(selectedAsset)}`)
      .then(r => r.json()).then(d => { setAssetDetail(d); setLoadingDetail(false) })
      .catch(() => setLoadingDetail(false))
  }, [selectedAsset])


  return (
    <div className="flex" style={{ height: "100vh", overflow: "hidden" }}>
      {/* Domain sidebar */}
      <aside className="shrink-0 border-r overflow-y-auto" style={{ width: 260, borderColor: "var(--border)", background: "var(--surface)" }}>
        <div className="p-4">
          <h2 className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: "var(--muted-foreground)" }}>Domains</h2>
          <button
            onClick={() => setSelectedDomain("")}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all mb-1"
            style={{ background: !selectedDomain ? "rgba(41,181,232,0.1)" : "transparent", color: !selectedDomain ? "var(--brand-accent)" : "var(--muted-foreground)", borderLeft: !selectedDomain ? "3px solid var(--brand-primary)" : "3px solid transparent" }}
          >
            <Database size={14} /> All Assets
            <span className="ml-auto text-xs" style={{ color: "var(--dim-foreground)" }}>{assets.length}</span>
          </button>
          {domains.map((d) => (
            <button
              key={d.id}
              onClick={() => setSelectedDomain(d.id === selectedDomain ? "" : d.id)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all mb-1"
              style={{
                background: d.id === selectedDomain ? `${d.color}18` : "transparent",
                color: d.id === selectedDomain ? "var(--foreground)" : "var(--muted-foreground)",
                borderLeft: d.id === selectedDomain ? `3px solid ${d.color}` : "3px solid transparent",
              }}
            >
              <span>{d.icon}</span>
              <span className="flex-1 text-left truncate">{d.name}</span>
              {d.tableCount !== undefined && (
                <span className="text-xs shrink-0" style={{ color: "var(--dim-foreground)" }}>{d.tableCount}</span>
              )}
            </button>
          ))}
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Search + filters */}
        <div className="shrink-0 px-6 py-4 border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--dim-foreground)" }} />
              <input
                type="text" placeholder="Search tables and views…"
                value={keyword} onChange={(e) => setKeyword(e.target.value)}
                className="search-input"
              />
              {keyword && (
                <button className="absolute right-3 top-1/2 -translate-y-1/2" onClick={() => setKeyword("")}>
                  <X size={12} style={{ color: "var(--dim-foreground)" }} />
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <FilterChip active={filterCertified} onClick={() => setFilterCertified(!filterCertified)} icon={<Star size={11} />} label="Certified" />
              <FilterChip active={filterHasDesc === "true"} onClick={() => setFilterHasDesc(filterHasDesc === "true" ? "" : "true")} icon={<Tag size={11} />} label="Has Desc" />
              <FilterChip active={filterHasDesc === "false"} onClick={() => setFilterHasDesc(filterHasDesc === "false" ? "" : "false")} icon={<Filter size={11} />} label="No Desc" />
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xs" style={{ color: "var(--dim-foreground)" }}>
              {loadingAssets ? "Loading…" : `${assets.length} assets`}
            </span>
          </div>
        </div>

        {/* Asset grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {loadingAssets ? (
            <SkeletonGrid />
          ) : assets.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="grid grid-cols-3 gap-4">
              {assets.map((asset, i) => (
                <motion.div
                  key={asset.tableName}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.02, duration: 0.25 }}
                  className="glass-card p-4 cursor-pointer group"
                  onClick={() => setSelectedAsset(asset.tableName === selectedAsset ? null : asset.tableName)}
                  style={{ borderColor: selectedAsset === asset.tableName ? "rgba(41,181,232,0.4)" : undefined }}
                >
                  {/* Header row */}
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs px-1.5 py-0.5 rounded font-mono font-semibold shrink-0"
                        style={{ background: "rgba(41,181,232,0.12)", color: "var(--brand-primary)", border: "1px solid rgba(41,181,232,0.3)" }}>
                        TABLE
                      </span>
                      {asset.certified && (
                        <Star size={12} style={{ color: "#22C55E", fill: "#22C55E" }} />
                      )}
                    </div>
                    <ChevronRight size={12} style={{ color: "var(--dim-foreground)" }} className="shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>

                  <div className="font-mono text-sm font-semibold mb-1.5 truncate" style={{ color: "var(--foreground)" }}>
                    {asset.tableName}
                  </div>

                  <div className="text-xs mb-3 line-clamp-2" style={{ color: "var(--muted-foreground)", minHeight: 32 }}>
                    {asset.notes || <span style={{ color: "var(--dim-foreground)", fontStyle: "italic" }}>No description</span>}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <DomainChip name={asset.domainName} icon={asset.domainIcon} color={asset.domainColor} />
                    {asset.ownerEmail && (
                      <span className="flex items-center gap-1 text-xs" style={{ color: "var(--dim-foreground)" }}>
                        <User size={10} /> {asset.ownerEmail.split("@")[0]}
                      </span>
                    )}
                    {asset.db && (
                      <span className="text-xs ml-auto font-mono" style={{ color: "var(--dim-foreground)" }}>
                        {asset.db}
                      </span>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Asset detail drawer */}
      <AnimatePresence>
        {selectedAsset && (
          <motion.aside
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="shrink-0 border-l overflow-y-auto"
            style={{ width: 380, borderColor: "var(--border)", background: "var(--surface)" }}
          >
            <div className="p-5">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="font-mono font-bold text-base" style={{ color: "var(--foreground)" }}>{selectedAsset}</div>
                  <div className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)" }}>Asset Detail</div>
                </div>
                <button onClick={() => setSelectedAsset(null)} className="btn-ghost p-1.5">
                  <X size={14} />
                </button>
              </div>

              {loadingDetail ? (
                <div className="space-y-3">
                  {[...Array(4)].map((_, i) => <div key={i} className="skeleton h-8 rounded" />)}
                </div>
              ) : assetDetail ? (
                <AssetDetailPanel detail={assetDetail} />
              ) : null}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  )
}

function AssetDetailPanel({ detail }: { detail: Record<string,unknown> }) {
  const columns = (detail.columns as Record<string,unknown>[]) ?? []
  const terms = (detail.glossaryTerms as Record<string,unknown>[]) ?? []
  const grants = (detail.grants as Record<string,unknown>[]) ?? []
  const selectRoles = grants.filter((g) => g.privilege === "SELECT")

  return (
    <div className="space-y-5">
      {/* Description */}
      {detail.description && (
        <div>
          <SectionLabel>Description</SectionLabel>
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>{String(detail.description)}</p>
        </div>
      )}

      {/* Metadata grid */}
      <div className="grid grid-cols-2 gap-3">
        {detail.domainName && <MetaItem label="Domain" value={`${detail.domainIcon} ${detail.domainName}`} />}
        {detail.ownerEmail && <MetaItem label="Owner" value={String(detail.ownerEmail)} />}
        {detail.stewardEmail && <MetaItem label="Steward" value={String(detail.stewardEmail)} />}
        {detail.rowCount != null && <MetaItem label="Row Count" value={formatNumber(Number(detail.rowCount))} />}
        <MetaItem label="Certified" value={detail.certified ? "✓ Yes" : "No"} />
      </div>

      {/* Columns */}
      {columns.length > 0 && (
        <div>
          <SectionLabel>Columns ({columns.length})</SectionLabel>
          <div className="rounded-lg overflow-hidden" style={{ border: "1px solid var(--border)" }}>
            {columns.slice(0, 12).map((c, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                <Key size={10} style={{ color: "var(--dim-foreground)", flexShrink: 0 }} />
                <span className="font-mono text-xs flex-1 truncate" style={{ color: "var(--foreground)" }}>{String(c.name)}</span>
                <span className="text-xs shrink-0" style={{ color: "var(--muted-foreground)" }}>{String(c.type)}</span>
              </div>
            ))}
            {columns.length > 12 && (
              <div className="px-3 py-2 text-xs text-center" style={{ color: "var(--dim-foreground)" }}>+{columns.length - 12} more</div>
            )}
          </div>
        </div>
      )}

      {/* Glossary terms */}
      {terms.length > 0 && (
        <div>
          <SectionLabel>Linked Glossary Terms</SectionLabel>
          <div className="space-y-1.5">
            {terms.map((t, i) => (
              <div key={i} className="rounded-lg px-3 py-2" style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                <div className="text-sm font-semibold" style={{ color: "var(--brand-primary)" }}>{String(t.term)}</div>
                <div className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)" }}>{truncate(String(t.definition), 80)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Access roles */}
      {selectRoles.length > 0 && (
        <div>
          <SectionLabel>Roles with SELECT Access</SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {selectRoles.map((g, i) => (
              <span key={i} className="flex items-center gap-1 px-2 py-1 rounded text-xs" style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--muted-foreground)" }}>
                <Shield size={10} style={{ color: "var(--brand-primary)" }} /> {String(g.roleName)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "var(--muted-foreground)" }}>{children}</div>
}
function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs" style={{ color: "var(--dim-foreground)" }}>{label}</div>
      <div className="text-sm font-medium truncate" style={{ color: "var(--foreground)" }}>{value}</div>
    </div>
  )
}
function DomainChip({ name, icon, color }: { name: string; icon: string; color: string }) {
  return (
    <span className="domain-chip text-xs" style={{ color, borderColor: `${color}40`, background: `${color}14` }}>
      {icon} {name}
    </span>
  )
}
function FilterChip({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
      style={{
        background: active ? "rgba(41,181,232,0.15)" : "var(--surface-2)",
        color: active ? "var(--brand-accent)" : "var(--muted-foreground)",
        border: `1px solid ${active ? "rgba(41,181,232,0.3)" : "var(--border)"}`,
      }}
    >
      {icon} {label}
    </button>
  )
}
function SkeletonGrid() {
  return (
    <div className="grid grid-cols-3 gap-4">
      {[...Array(9)].map((_, i) => <div key={i} className="skeleton rounded-xl h-36" />)}
    </div>
  )
}
function EmptyState() {
  return (
    <div className="empty-state">
      <div className="empty-state-icon"><Search size={20} /></div>
      <div className="text-sm font-semibold" style={{ color: "var(--muted-foreground)" }}>No assets found</div>
      <div className="text-xs" style={{ color: "var(--dim-foreground)" }}>Try adjusting your search or filters</div>
    </div>
  )
}

export default function DiscoveryPage() {
  return (
    <Suspense fallback={<div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',color:'var(--muted-foreground)',fontSize:14}}>Loading...</div>}>
      <DiscoveryContent />
    </Suspense>
  )
}
