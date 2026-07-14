import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const [domainsRaw, statsRaw] = await Promise.all([
      querySnowflake(
        `SELECT DOMAIN_ID, NAME, DESCRIPTION, ICON, COLOR_HEX, OWNER_EMAIL, SAILPOINT_ROLE, SORT_ORDER
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS
         ORDER BY SORT_ORDER, NAME`,
        {}
      ),
      querySnowflake(
        `SELECT
           COALESCE(o.DOMAIN_ID, 'uncategorized') AS DOMAIN_ID,
           COUNT(*) AS TABLE_COUNT,
           SUM(CASE WHEN o.OWNER_EMAIL IS NOT NULL THEN 1 ELSE 0 END) AS TABLES_WITH_OWNER,
           SUM(CASE WHEN o.CERTIFIED = TRUE THEN 1 ELSE 0 END) AS CERTIFIED_TABLES
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS o
         GROUP BY 1`,
        {}
      ).catch(() => []),
    ])

    const statsMap: Record<string, Record<string, number>> = {}
    for (const r of statsRaw as Record<string, unknown>[]) {
      const id = String(r.DOMAIN_ID ?? "uncategorized").toLowerCase()
      statsMap[id] = {
        tableCount: Number(r.TABLE_COUNT ?? 0),
        tablesWithOwner: Number(r.TABLES_WITH_OWNER ?? 0),
        certifiedTables: Number(r.CERTIFIED_TABLES ?? 0),
      }
    }

    const domains = (domainsRaw as Record<string, unknown>[]).map((d) => {
      const id = String(d.DOMAIN_ID ?? "").toLowerCase()
      const stats = statsMap[id] ?? {}
      return {
        id: String(d.DOMAIN_ID ?? ""),
        name: String(d.NAME ?? ""),
        description: String(d.DESCRIPTION ?? ""),
        icon: String(d.ICON ?? "📁"),
        color: String(d.COLOR_HEX ?? "#29B5E8"),
        ownerEmail: String(d.OWNER_EMAIL ?? ""),
        sailpointRole: String(d.SAILPOINT_ROLE ?? ""),
        ...stats,
      }
    })

    return Response.json({ domains })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/domains]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
