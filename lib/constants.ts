/** App-wide constants — edit these to rebrand or point at a different catalog DB. */

export const APP_TITLE = "Horizon"
export const APP_SUBTITLE = "Data Catalog"
export const LOGO_SRC = "/icon.svg"

/** Catalog backing-table database and schema (set in SPCS env vars or default here) */
export const CATALOG_DB = process.env.CATALOG_DB ?? "HORIZON_CATALOG_DB"
export const CATALOG_SCHEMA_NAME = process.env.CATALOG_SCHEMA ?? "APP"

/** SailPoint base URL — override via SAILPOINT_BASE_URL env var */
export const SAILPOINT_BASE_URL = process.env.SAILPOINT_BASE_URL ?? ""

/** Cortex model used for the AI chat assistant */
export const CORTEX_MODEL = process.env.CORTEX_MODEL ?? "llama3.1-70b"

/** Sensitivity level ordering and colors */
export const SENSITIVITY_LEVELS = ["PHI", "PII", "FINANCIAL", "SENSITIVE", "TAGGED", "NONE"] as const
export type SensitivityLevel = (typeof SENSITIVITY_LEVELS)[number]

export const SENSITIVITY_COLORS: Record<SensitivityLevel, string> = {
  PHI:       "#EF4444",
  PII:       "#F97316",
  FINANCIAL: "#EAB308",
  SENSITIVE: "#A855F7",
  TAGGED:    "#6B7280",
  NONE:      "#22C55E",
}

export const SENSITIVITY_LABELS: Record<SensitivityLevel, string> = {
  PHI:       "PHI",
  PII:       "PII",
  FINANCIAL: "Financial",
  SENSITIVE: "Sensitive",
  TAGGED:    "Tagged",
  NONE:      "None",
}

/** Glossary workflow status */
export const GLOSSARY_STATUSES = ["DRAFT", "PENDING_APPROVAL", "PUBLISHED"] as const
export type GlossaryStatus = (typeof GLOSSARY_STATUSES)[number]

export const STATUS_COLORS: Record<GlossaryStatus, { bg: string; text: string; border: string }> = {
  DRAFT:            { bg: "#1E293B", text: "#94A3B8", border: "#334155" },
  PENDING_APPROVAL: { bg: "#431407", text: "#FED7AA", border: "#9A3412" },
  PUBLISHED:        { bg: "#052E16", text: "#BBF7D0", border: "#166534" },
}

/** Nav items */
export const NAV_ITEMS = [
  { href: "/",           label: "Overview",       icon: "LayoutDashboard" },
  { href: "/discovery",  label: "Discovery",      icon: "Search" },
  { href: "/quality",    label: "Data Quality",   icon: "ShieldCheck" },
  { href: "/compliance", label: "Compliance",     icon: "Shield" },
  { href: "/workflows",  label: "Workflows",      icon: "GitPullRequest" },
  { href: "/erd",        label: "ERD Graph",      icon: "Network" },
  { href: "/lineage",    label: "Lineage",        icon: "GitBranch" },
  { href: "/glossary",   label: "Glossary",       icon: "BookOpen" },
  { href: "/rbac",       label: "Access Control", icon: "Lock" },
  { href: "/roles",      label: "Role Explorer",  icon: "Users" },
  { href: "/governance", label: "Governance",     icon: "BarChart3" },
  { href: "/manage",     label: "Manage",         icon: "Settings" },
] as const
