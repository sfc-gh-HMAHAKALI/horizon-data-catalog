"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield,
  Database,
  FolderTree,
  ChevronDown,
  ChevronRight,
  Users,
  AlertTriangle,
  Warehouse,
  Eye,
  Lock,
  Layers,
} from "lucide-react";

// --- Types ---

interface RolePrivSummary {
  databases: number;
  tables: number;
  apps: number;
  inheritedRoles: number;
  warehouses: number;
}

interface PrivilegeEntry {
  name: string;
  type: string;
  privilege: string;
}

interface WarehouseEntry {
  name: string;
  privilege: string;
}

interface RoleHierarchyResponse {
  tree: Record<string, Record<string, PrivilegeEntry[]>>;
  inheritedRoles: string[];
  warehouses: WarehouseEntry[];
  summary: RolePrivSummary;
}

interface OnboardSimResponse {
  databases: string[];
  schemaCount: number;
  tableCount: number;
  sensitiveObjects: { table: string; db: string; schema: string; sensitivity: string }[];
}

interface TableGrant {
  role: string;
  privilege: string;
}

interface TableWithGrants {
  name: string;
  grants: TableGrant[];
}

// --- Constants ---

const TABS = [
  { id: "privileges", label: "Role Privileges", icon: Shield },
  { id: "onboard", label: "Onboard Simulator", icon: Users },
  { id: "lookup", label: "Object Lookup", icon: FolderTree },
] as const;

type TabId = (typeof TABS)[number]["id"];

const PRIVILEGE_COLORS: Record<string, { bg: string; text: string }> = {
  SELECT: { bg: "rgba(59,130,246,0.15)", text: "#60a5fa" },
  INSERT: { bg: "rgba(249,115,22,0.15)", text: "#fb923c" },
  UPDATE: { bg: "rgba(234,179,8,0.15)", text: "#facc15" },
  DELETE: { bg: "rgba(239,68,68,0.15)", text: "#f87171" },
  ALL: { bg: "rgba(239,68,68,0.2)", text: "#ef4444" },
  "ALL PRIVILEGES": { bg: "rgba(239,68,68,0.2)", text: "#ef4444" },
  USAGE: { bg: "rgba(148,163,184,0.15)", text: "#94a3b8" },
  OWNERSHIP: { bg: "rgba(168,85,247,0.15)", text: "#a855f7" },
};

// --- Utility Components ---

function PrivilegeBadge({ privilege }: { privilege: string }) {
  const colors = PRIVILEGE_COLORS[privilege.toUpperCase()] ?? {
    bg: "rgba(148,163,184,0.1)",
    text: "var(--muted-foreground)",
  };
  return (
    <span
      style={{
        background: colors.bg,
        color: colors.text,
        padding: "2px 8px",
        borderRadius: "4px",
        fontSize: "11px",
        fontWeight: 500,
        letterSpacing: "0.02em",
      }}
    >
      {privilege}
    </span>
  );
}

function EmptyState({ message, icon: Icon }: { message: string; icon: React.ElementType }) {
  return (
    <div style={{ textAlign: "center", padding: "48px 24px", color: "var(--muted-foreground)" }}>
      <Icon size={32} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
      <p style={{ fontSize: "14px" }}>{message}</p>
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div style={{ textAlign: "center", padding: "32px" }}>
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        style={{
          width: 24,
          height: 24,
          border: "2px solid var(--border)",
          borderTopColor: "var(--brand-primary)",
          borderRadius: "50%",
          margin: "0 auto",
        }}
      />
    </div>
  );
}

function SummaryCard({ label, value, icon: Icon }: { label: string; value: number; icon: React.ElementType }) {
  return (
    <div
      style={{
        background: "var(--surface-2)",
        border: "1px solid var(--border)",
        borderRadius: "8px",
        padding: "16px 20px",
        flex: "1 1 0",
        minWidth: "120px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
        <Icon size={14} style={{ color: "var(--brand-primary)" }} />
        <span style={{ fontSize: "12px", color: "var(--muted-foreground)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
          {label}
        </span>
      </div>
      <div style={{ fontSize: "24px", fontWeight: 600, color: "var(--foreground)" }}>{value}</div>
    </div>
  );
}

function RoleDropdown({
  roles,
  selected,
  onSelect,
  placeholder,
}: {
  roles: string[];
  selected: string;
  onSelect: (role: string) => void;
  placeholder: string;
}) {
  return (
    <div style={{ position: "relative" }}>
      <select
        value={selected}
        onChange={(e) => onSelect(e.target.value)}
        style={{
          width: "100%",
          maxWidth: "360px",
          padding: "10px 14px",
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
          borderRadius: "6px",
          color: selected ? "var(--foreground)" : "var(--muted-foreground)",
          fontSize: "14px",
          cursor: "pointer",
          appearance: "none",
          outline: "none",
        }}
      >
        <option value="">{placeholder}</option>
        {roles.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      <ChevronDown
        size={14}
        style={{ position: "absolute", right: "14px", top: "50%", transform: "translateY(-50%)", color: "var(--muted-foreground)", pointerEvents: "none" }}
      />
    </div>
  );
}

// --- Tab 1: Role Privileges ---

function RolePrivilegesTab({ roles }: { roles: string[] }) {
  const [selected, setSelected] = useState("");
  const [data, setData] = useState<RoleHierarchyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedDbs, setExpandedDbs] = useState<Set<string>>(new Set());
  const [expandedSchemas, setExpandedSchemas] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!selected) {
      setData(null);
      return;
    }
    setLoading(true);
    fetch(`/api/roles?mode=role_hierarchy&role=${encodeURIComponent(selected)}`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [selected]);

  const toggleDb = (db: string) => {
    setExpandedDbs((prev) => {
      const next = new Set(prev);
      next.has(db) ? next.delete(db) : next.add(db);
      return next;
    });
  };

  const toggleSchema = (key: string) => {
    setExpandedSchemas((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  return (
    <div>
      <RoleDropdown roles={roles} selected={selected} onSelect={setSelected} placeholder="Select a role to inspect..." />

      {loading && <LoadingSpinner />}

      {!loading && !selected && <EmptyState message="Select a role to view its privileges and hierarchy" icon={Shield} />}

      {!loading && data && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", margin: "24px 0" }}>
            <SummaryCard label="Databases" value={data.summary.databases} icon={Database} />
            <SummaryCard label="Tables" value={data.summary.tables} icon={Layers} />
            <SummaryCard label="Warehouses" value={data.summary.warehouses} icon={Warehouse} />
            <SummaryCard label="Inherited Roles" value={data.summary.inheritedRoles} icon={Users} />
          </div>

          {data.warehouses.length > 0 && (
            <div style={{ marginBottom: "20px" }}>
              <h4 style={{ fontSize: "12px", color: "var(--muted-foreground)", textTransform: "uppercase", marginBottom: "8px", letterSpacing: "0.04em" }}>
                Warehouses
              </h4>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {data.warehouses.map((w) => (
                  <span
                    key={w.name}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      background: "var(--surface-2)",
                      border: "1px solid var(--border)",
                      borderRadius: "6px",
                      padding: "6px 12px",
                      fontSize: "13px",
                      color: "var(--foreground)",
                    }}
                  >
                    <Warehouse size={12} style={{ color: "var(--brand-primary)" }} />
                    {w.name}
                    <PrivilegeBadge privilege={w.privilege} />
                  </span>
                ))}
              </div>
            </div>
          )}

          {Object.keys(data.tree).length === 0 && (
            <EmptyState message="No object-level privileges found for this role" icon={Database} />
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {Object.entries(data.tree).map(([db, schemas]) => (
              <div key={db} style={{ border: "1px solid var(--border)", borderRadius: "8px", overflow: "hidden" }}>
                <button
                  onClick={() => toggleDb(db)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "12px 16px",
                    background: "var(--surface-2)",
                    border: "none",
                    cursor: "pointer",
                    color: "var(--foreground)",
                    fontSize: "14px",
                    fontWeight: 500,
                  }}
                >
                  {expandedDbs.has(db) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  <Database size={14} style={{ color: "var(--brand-primary)" }} />
                  {db}
                  <span style={{ marginLeft: "auto", fontSize: "12px", color: "var(--muted-foreground)" }}>
                    {Object.keys(schemas).length} schema{Object.keys(schemas).length !== 1 ? "s" : ""}
                  </span>
                </button>

                <AnimatePresence>
                  {expandedDbs.has(db) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      style={{ overflow: "hidden" }}
                    >
                      {Object.entries(schemas).map(([schema, objects]) => {
                        const schemaKey = `${db}.${schema}`;
                        return (
                          <div key={schemaKey} style={{ borderTop: "1px solid var(--border)" }}>
                            <button
                              onClick={() => toggleSchema(schemaKey)}
                              style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                padding: "10px 16px 10px 36px",
                                background: "var(--surface)",
                                border: "none",
                                cursor: "pointer",
                                color: "var(--foreground)",
                                fontSize: "13px",
                              }}
                            >
                              {expandedSchemas.has(schemaKey) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                              <FolderTree size={12} style={{ color: "var(--dim-foreground)" }} />
                              {schema}
                              <span style={{ marginLeft: "auto", fontSize: "11px", color: "var(--muted-foreground)" }}>
                                {objects.length} object{objects.length !== 1 ? "s" : ""}
                              </span>
                            </button>

                            <AnimatePresence>
                              {expandedSchemas.has(schemaKey) && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.12 }}
                                  style={{ overflow: "hidden" }}
                                >
                                  <div style={{ padding: "4px 16px 12px 56px" }}>
                                    {objects.map((obj, idx) => (
                                      <div
                                        key={idx}
                                        style={{
                                          display: "flex",
                                          alignItems: "center",
                                          gap: "8px",
                                          padding: "6px 0",
                                          borderBottom: idx < objects.length - 1 ? "1px solid var(--border)" : "none",
                                          fontSize: "13px",
                                          color: "var(--dim-foreground)",
                                        }}
                                      >
                                        <Layers size={11} style={{ opacity: 0.5 }} />
                                        <span style={{ flex: 1 }}>{obj.name}</span>
                                        <span style={{ fontSize: "11px", color: "var(--muted-foreground)", marginRight: "8px" }}>{obj.type}</span>
                                        <PrivilegeBadge privilege={obj.privilege} />
                                      </div>
                                    ))}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
}

// --- Tab 2: Onboard Simulator ---

function OnboardSimulatorTab({ roles }: { roles: string[] }) {
  const [selected, setSelected] = useState("");
  const [data, setData] = useState<OnboardSimResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selected) {
      setData(null);
      return;
    }
    setLoading(true);
    fetch(`/api/roles?mode=onboard_sim&role=${encodeURIComponent(selected)}`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [selected]);

  return (
    <div>
      <div
        style={{
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
          borderRadius: "8px",
          padding: "20px",
          marginBottom: "24px",
        }}
      >
        <p style={{ fontSize: "14px", color: "var(--dim-foreground)", marginBottom: "16px" }}>
          <Eye size={14} style={{ display: "inline", verticalAlign: "middle", marginRight: "6px" }} />
          If I assign <strong style={{ color: "var(--foreground)" }}>____</strong> role to a new user, what would they see?
        </p>
        <RoleDropdown roles={roles} selected={selected} onSelect={setSelected} placeholder="Select a role to simulate..." />
      </div>

      {loading && <LoadingSpinner />}

      {!loading && !selected && <EmptyState message="Select a role to simulate onboarding access" icon={Eye} />}

      {!loading && data && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
          <div
            style={{
              background: "linear-gradient(135deg, rgba(59,130,246,0.08), rgba(168,85,247,0.06))",
              border: "1px solid var(--border)",
              borderRadius: "12px",
              padding: "28px",
              marginBottom: "24px",
              textAlign: "center",
            }}
          >
            <Users size={28} style={{ color: "var(--brand-primary)", margin: "0 auto 12px" }} />
            <h3 style={{ fontSize: "16px", color: "var(--foreground)", marginBottom: "16px", fontWeight: 500 }}>
              This user will have access to:
            </h3>
            <div style={{ display: "flex", justifyContent: "center", gap: "32px", flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: "28px", fontWeight: 700, color: "var(--brand-primary)" }}>{data.databases.length}</div>
                <div style={{ fontSize: "12px", color: "var(--muted-foreground)", marginTop: "2px" }}>Databases</div>
              </div>
              <div>
                <div style={{ fontSize: "28px", fontWeight: 700, color: "var(--brand-primary)" }}>{data.schemaCount}</div>
                <div style={{ fontSize: "12px", color: "var(--muted-foreground)", marginTop: "2px" }}>Schemas</div>
              </div>
              <div>
                <div style={{ fontSize: "28px", fontWeight: 700, color: "var(--brand-primary)" }}>{data.tableCount}</div>
                <div style={{ fontSize: "12px", color: "var(--muted-foreground)", marginTop: "2px" }}>Tables</div>
              </div>
            </div>

            {data.databases.length > 0 && (
              <div style={{ marginTop: "20px", display: "flex", gap: "6px", justifyContent: "center", flexWrap: "wrap" }}>
                {data.databases.map((db) => (
                  <span
                    key={db}
                    style={{
                      background: "var(--surface-2)",
                      border: "1px solid var(--border)",
                      borderRadius: "4px",
                      padding: "4px 10px",
                      fontSize: "12px",
                      color: "var(--dim-foreground)",
                    }}
                  >
                    {db}
                  </span>
                ))}
              </div>
            )}
          </div>

          {data.sensitiveObjects.length > 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{
                background: "rgba(239,68,68,0.05)",
                border: "1px solid rgba(239,68,68,0.2)",
                borderRadius: "10px",
                padding: "20px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                <AlertTriangle size={16} style={{ color: "#ef4444" }} />
                <h4 style={{ fontSize: "14px", fontWeight: 600, color: "#ef4444" }}>
                  Sensitive objects accessible with this role
                </h4>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {data.sensitiveObjects.map((obj, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 14px",
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: "6px",
                      fontSize: "13px",
                    }}
                  >
                    <Lock size={12} style={{ color: obj.sensitivity === "HIGH" ? "#ef4444" : "#f59e0b" }} />
                    <span style={{ color: "var(--foreground)", flex: 1 }}>
                      {obj.db}.{obj.schema}.{obj.table}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: "4px",
                        background: obj.sensitivity === "HIGH" ? "rgba(239,68,68,0.15)" : "rgba(245,158,11,0.15)",
                        color: obj.sensitivity === "HIGH" ? "#ef4444" : "#f59e0b",
                      }}
                    >
                      {obj.sensitivity}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </motion.div>
      )}
    </div>
  );
}

// --- Tab 3: Object Lookup ---

function ObjectLookupTab() {
  const [databases, setDatabases] = useState<string[]>([]);
  const [schemas, setSchemas] = useState<string[]>([]);
  const [tables, setTables] = useState<TableWithGrants[]>([]);
  const [selectedDb, setSelectedDb] = useState("");
  const [selectedSchema, setSelectedSchema] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch("/api/roles?mode=object_tree")
      .then((r) => r.json())
      .then((d) => setDatabases(d.databases ?? []))
      .catch(() => setDatabases([]))
      .finally(() => setLoading(false));
  }, []);

  const selectDb = useCallback((db: string) => {
    setSelectedDb(db);
    setSelectedSchema("");
    setSchemas([]);
    setTables([]);
    setLoading(true);
    fetch(`/api/roles?mode=object_tree&db=${encodeURIComponent(db)}`)
      .then((r) => r.json())
      .then((d) => setSchemas(d.schemas ?? []))
      .catch(() => setSchemas([]))
      .finally(() => setLoading(false));
  }, []);

  const selectSchema = useCallback(
    (schema: string) => {
      setSelectedSchema(schema);
      setTables([]);
      setLoading(true);
      fetch(`/api/roles?mode=object_tree&db=${encodeURIComponent(selectedDb)}&schema=${encodeURIComponent(schema)}`)
        .then((r) => r.json())
        .then((d) => setTables(d.tables ?? []))
        .catch(() => setTables([]))
        .finally(() => setLoading(false));
    },
    [selectedDb]
  );

  const resetToRoot = () => {
    setSelectedDb("");
    setSelectedSchema("");
    setSchemas([]);
    setTables([]);
  };

  const resetToDb = () => {
    setSelectedSchema("");
    setTables([]);
  };

  return (
    <div>
      {/* Breadcrumb */}
      <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "20px", fontSize: "13px" }}>
        <button
          onClick={resetToRoot}
          style={{
            background: "none",
            border: "none",
            color: selectedDb ? "var(--brand-primary)" : "var(--foreground)",
            cursor: selectedDb ? "pointer" : "default",
            padding: 0,
            fontSize: "13px",
            fontWeight: selectedDb ? 400 : 600,
          }}
        >
          All
        </button>
        {selectedDb && (
          <>
            <ChevronRight size={12} style={{ color: "var(--muted-foreground)" }} />
            <button
              onClick={resetToDb}
              style={{
                background: "none",
                border: "none",
                color: selectedSchema ? "var(--brand-primary)" : "var(--foreground)",
                cursor: selectedSchema ? "pointer" : "default",
                padding: 0,
                fontSize: "13px",
                fontWeight: selectedSchema ? 400 : 600,
              }}
            >
              {selectedDb}
            </button>
          </>
        )}
        {selectedSchema && (
          <>
            <ChevronRight size={12} style={{ color: "var(--muted-foreground)" }} />
            <span style={{ color: "var(--foreground)", fontWeight: 600 }}>{selectedSchema}</span>
          </>
        )}
      </div>

      {loading && <LoadingSpinner />}

      {/* Database list */}
      {!loading && !selectedDb && (
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {databases.length === 0 && <EmptyState message="No databases found" icon={Database} />}
          {databases.map((db) => (
            <motion.button
              key={db}
              whileHover={{ x: 4 }}
              onClick={() => selectDb(db)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                width: "100%",
                padding: "12px 16px",
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: "6px",
                cursor: "pointer",
                color: "var(--foreground)",
                fontSize: "14px",
                textAlign: "left",
              }}
            >
              <Database size={14} style={{ color: "var(--brand-primary)" }} />
              {db}
              <ChevronRight size={14} style={{ marginLeft: "auto", color: "var(--muted-foreground)" }} />
            </motion.button>
          ))}
        </div>
      )}

      {/* Schema list */}
      {!loading && selectedDb && !selectedSchema && (
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {schemas.length === 0 && <EmptyState message="No schemas found in this database" icon={FolderTree} />}
          {schemas.map((schema) => (
            <motion.button
              key={schema}
              whileHover={{ x: 4 }}
              onClick={() => selectSchema(schema)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                width: "100%",
                padding: "12px 16px",
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: "6px",
                cursor: "pointer",
                color: "var(--foreground)",
                fontSize: "14px",
                textAlign: "left",
              }}
            >
              <FolderTree size={14} style={{ color: "var(--dim-foreground)" }} />
              {schema}
              <ChevronRight size={14} style={{ marginLeft: "auto", color: "var(--muted-foreground)" }} />
            </motion.button>
          ))}
        </div>
      )}

      {/* Table list with grants */}
      {!loading && selectedSchema && (
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {tables.length === 0 && <EmptyState message="No tables found in this schema" icon={Layers} />}
          {tables.map((table) => (
            <div
              key={table.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "12px 16px",
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: "6px",
                fontSize: "14px",
                color: "var(--foreground)",
                flexWrap: "wrap",
              }}
            >
              <Layers size={14} style={{ color: "var(--dim-foreground)" }} />
              <span style={{ minWidth: "140px" }}>{table.name}</span>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginLeft: "auto" }}>
                {table.grants.map((g, idx) => (
                  <span
                    key={idx}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      fontSize: "11px",
                      color: "var(--dim-foreground)",
                    }}
                  >
                    <span
                      style={{
                        background: "var(--surface)",
                        border: "1px solid var(--border)",
                        borderRadius: "3px",
                        padding: "2px 6px",
                        fontSize: "10px",
                        color: "var(--muted-foreground)",
                      }}
                    >
                      {g.role}
                    </span>
                    <PrivilegeBadge privilege={g.privilege} />
                  </span>
                ))}
                {table.grants.length === 0 && (
                  <span style={{ fontSize: "11px", color: "var(--muted-foreground)", fontStyle: "italic" }}>No grants</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Main Page ---

export default function RolesPage() {
  const [activeTab, setActiveTab] = useState<TabId>("privileges");
  const [roles, setRoles] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/roles")
      .then((r) => r.json())
      .then((d) => setRoles(d.roles ?? []))
      .catch(() => setRoles([]));
  }, []);

  return (
    <div
      style={{
        maxWidth: "900px",
        margin: "0 auto",
        padding: "32px 24px",
        color: "var(--foreground)",
        minHeight: "100vh",
      }}
    >
      {/* Header */}
      <div style={{ marginBottom: "28px" }}>
        <h1 style={{ fontSize: "22px", fontWeight: 600, display: "flex", alignItems: "center", gap: "10px" }}>
          <Shield size={22} style={{ color: "var(--brand-primary)" }} />
          Role Explorer
        </h1>
        <p style={{ fontSize: "14px", color: "var(--muted-foreground)", marginTop: "6px" }}>
          Inspect role privileges, simulate onboarding, and browse object grants
        </p>
      </div>

      {/* Tab Bar */}
      <div
        style={{
          display: "flex",
          gap: "2px",
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
          borderRadius: "8px",
          padding: "4px",
          marginBottom: "28px",
        }}
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                padding: "10px 16px",
                borderRadius: "6px",
                border: "none",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: isActive ? 500 : 400,
                background: isActive ? "var(--surface)" : "transparent",
                color: isActive ? "var(--foreground)" : "var(--muted-foreground)",
                boxShadow: isActive ? "0 1px 3px rgba(0,0,0,0.15)" : "none",
                transition: "all 0.15s ease",
              }}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.15 }}
        >
          {activeTab === "privileges" && <RolePrivilegesTab roles={roles} />}
          {activeTab === "onboard" && <OnboardSimulatorTab roles={roles} />}
          {activeTab === "lookup" && <ObjectLookupTab />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
