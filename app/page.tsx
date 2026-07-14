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

  try {
    const [ownersRaw, pendingRaw, domainsRaw, unownedRaw] = await Promise.all([
      querySnowflake(
        `SELECT
           COUNT(*) AS TOTAL,
           SUM(CASE WHEN CERTIFIED=TRUE THEN 1 ELSE 0 END) AS CERTIFIED,
           SUM(CASE WHEN OWNER_EMAIL IS NOT NULL THEN 1 ELSE 0 END) AS OWNED
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS`,
        {}
      ).catch(() => [{ TOTAL: 0, CERTIFIED: 0, OWNED: 0 }]),

      querySnowflake(
        `SELECT COUNT(*) AS CNT FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         WHERE STATUS='PENDING_APPROVAL'`,
        {}
      ).catch(() => [{ CNT: 0 }]),

      querySnowflake(
        `SELECT COUNT(*) AS CNT FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS`,
        {}
      ).catch(() => [{ CNT: 0 }]),

      querySnowflake(
        `SELECT DB, SCHEMA_NAME, TABLE_NAME
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS
         WHERE OWNER_EMAIL IS NULL
         ORDER BY TABLE_NAME LIMIT 10`,
        {}
      ).catch(() => []),
    ])

    const ow = (ownersRaw as Record<string, unknown>[])[0] ?? {}
    tableCount = Number(ow.TOTAL ?? 0)
    certifiedCount = Number(ow.CERTIFIED ?? 0)
    ownedCount = Number(ow.OWNED ?? 0)
    pendingApprovals = Number((pendingRaw as Record<string, unknown>[])[0]?.CNT ?? 0)
    domainsCount = Number((domainsRaw as Record<string, unknown>[])[0]?.CNT ?? 0)
    needsAttention = (unownedRaw as Record<string, unknown>[]).map((r) => ({
      tableName: String(r.TABLE_NAME ?? ""),
      db: String(r.DB ?? ""),
      schema: String(r.SCHEMA_NAME ?? ""),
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
    />
  )
}
