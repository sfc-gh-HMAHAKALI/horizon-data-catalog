import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
import { OverviewClient } from "./overview-client"

export const dynamic = "force-dynamic"

export default async function OverviewPage() {
  let tableCount = 0
  let certifiedCount = 0
  let pendingApprovals = 0
  let domainsCount = 0
  let ownedCount = 0
  let needsAttention: { tableName: string; db: string; schema: string }[] = []
  let domainBreakdown: { name: string; icon: string; color: string; total: number; certified: number; owned: number }[] = []
  let recentActivity: { action: string; target: string; actor: string; time: string }[] = []
  let userRole = "UNKNOWN"
  let pendingTerms: { term: string; owner: string }[] = []

  try {
    const [ownersRaw, pendingRaw, domainsRaw, unownedRaw, domainStatsRaw, recentRaw, roleRaw, pendingTermsRaw] = await Promise.all([
      querySnowflake(
        `SELECT COUNT(*) AS TOTAL,
           SUM(CASE WHEN CERTIFIED=TRUE THEN 1 ELSE 0 END) AS CERTIFIED,
           SUM(CASE WHEN OWNER_EMAIL IS NOT NULL THEN 1 ELSE 0 END) AS OWNED
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS`, {}
      ).catch(() => [{ TOTAL: 0, CERTIFIED: 0, OWNED: 0 }]),

      querySnowflake(
        `SELECT COUNT(*) AS CNT FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         WHERE STATUS='PENDING_APPROVAL'`, {}
      ).catch(() => [{ CNT: 0 }]),

      querySnowflake(
        `SELECT COUNT(*) AS CNT FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS`, {}
      ).catch(() => [{ CNT: 0 }]),

      querySnowflake(
        `SELECT DB, SCHEMA_NAME, TABLE_NAME
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS
         WHERE OWNER_EMAIL IS NULL ORDER BY TABLE_NAME LIMIT 10`, {}
      ).catch(() => []),

      // Domain breakdown
      querySnowflake(
        `SELECT d.NAME, d.ICON, d.COLOR_HEX,
           COUNT(o.TABLE_NAME) AS TOTAL,
           SUM(CASE WHEN o.CERTIFIED=TRUE THEN 1 ELSE 0 END) AS CERTIFIED,
           SUM(CASE WHEN o.OWNER_EMAIL IS NOT NULL THEN 1 ELSE 0 END) AS OWNED
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS d
         LEFT JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS o ON o.DOMAIN_ID = d.DOMAIN_ID
         WHERE d.NAME != 'Uncategorized'
         GROUP BY d.NAME, d.ICON, d.COLOR_HEX, d.SORT_ORDER
         ORDER BY d.SORT_ORDER`, {}
      ).catch(() => []),

      // Recent activity from glossary updates + asset changes
      querySnowflake(
        `SELECT 'Glossary term updated' AS ACTION, TERM AS TARGET, COALESCE(REVIEWER, CREATED_BY, 'system') AS ACTOR,
           TO_CHAR(UPDATED_AT, 'YYYY-MM-DD HH24:MI') AS TIME_STR
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         ORDER BY UPDATED_AT DESC LIMIT 5`, {}
      ).catch(() => []),

      // Current user's role
      querySnowflake(`SELECT CURRENT_ROLE() AS ROLE_NAME`, {}).catch(() => [{ ROLE_NAME: "UNKNOWN" }]),

      // Pending terms for governors
      querySnowflake(
        `SELECT TERM, OWNER_EMAIL FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         WHERE STATUS='PENDING_APPROVAL' ORDER BY UPDATED_AT DESC LIMIT 5`, {}
      ).catch(() => []),
    ])

    const ow = (ownersRaw as Record<string, unknown>[])[0] ?? {}
    tableCount = Number(ow.TOTAL ?? 0)
    certifiedCount = Number(ow.CERTIFIED ?? 0)
    ownedCount = Number(ow.OWNED ?? 0)
    pendingApprovals = Number((pendingRaw as Record<string, unknown>[])[0]?.CNT ?? 0)
    domainsCount = Number((domainsRaw as Record<string, unknown>[])[0]?.CNT ?? 0)
    needsAttention = (unownedRaw as Record<string, unknown>[]).map((r) => ({
      tableName: String(r.TABLE_NAME ?? ""), db: String(r.DB ?? ""), schema: String(r.SCHEMA_NAME ?? ""),
    }))
    domainBreakdown = (domainStatsRaw as Record<string, unknown>[]).map((r) => ({
      name: String(r.NAME ?? ""), icon: String(r.ICON ?? "📁"), color: String(r.COLOR_HEX ?? "#58A6FF"),
      total: Number(r.TOTAL ?? 0), certified: Number(r.CERTIFIED ?? 0), owned: Number(r.OWNED ?? 0),
    }))
    recentActivity = (recentRaw as Record<string, unknown>[]).map((r) => ({
      action: String(r.ACTION ?? ""), target: String(r.TARGET ?? ""),
      actor: String(r.ACTOR ?? ""), time: String(r.TIME_STR ?? ""),
    }))
    userRole = String((roleRaw as Record<string, unknown>[])[0]?.ROLE_NAME ?? "UNKNOWN")
    pendingTerms = (pendingTermsRaw as Record<string, unknown>[]).map((r) => ({
      term: String(r.TERM ?? ""), owner: String(r.OWNER_EMAIL ?? ""),
    }))
  } catch { /* non-blocking */ }

  return (
    <OverviewClient
      tableCount={tableCount}
      certifiedCount={certifiedCount}
      ownedCount={ownedCount}
      pendingApprovals={pendingApprovals}
      domainsCount={domainsCount}
      needsAttention={needsAttention}
      domainBreakdown={domainBreakdown}
      recentActivity={recentActivity}
      userRole={userRole}
      pendingTerms={pendingTerms}
    />
  )
}
