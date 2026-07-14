import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const [completenessRaw, glossaryStatusRaw, stewardshipRaw] = await Promise.all([
      // Per-asset completeness from CATALOG_ASSET_OWNERS
      querySnowflake(
        `SELECT
           o.TABLE_NAME, o.DB, o.SCHEMA_NAME,
           COALESCE(o.DOMAIN_ID, 'uncategorized') AS DOMAIN_ID,
           CASE WHEN o.OWNER_EMAIL IS NOT NULL THEN TRUE ELSE FALSE END AS has_owner,
           CASE WHEN o.STEWARD_EMAIL IS NOT NULL THEN TRUE ELSE FALSE END AS has_steward,
           COALESCE(o.CERTIFIED, FALSE) AS certified,
           CASE WHEN o.NOTES IS NOT NULL AND TRIM(o.NOTES) != '' THEN TRUE ELSE FALSE END AS has_description
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS o
         ORDER BY o.TABLE_NAME`,
        {}
      ).catch(() => []),

      // Glossary status counts
      querySnowflake(
        `SELECT STATUS, COUNT(*) AS CNT
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         GROUP BY STATUS`,
        {}
      ).catch(() => []),

      // Stewardship by domain
      querySnowflake(
        `SELECT
           COALESCE(o.DOMAIN_ID, 'uncategorized') AS DOMAIN_ID,
           COALESCE(d.NAME, 'Uncategorized') AS DOMAIN_NAME,
           COALESCE(d.ICON, '📁') AS ICON,
           COUNT(*) AS TOTAL_TABLES,
           SUM(CASE WHEN o.OWNER_EMAIL IS NOT NULL THEN 1 ELSE 0 END) AS OWNED_TABLES,
           SUM(CASE WHEN o.CERTIFIED = TRUE THEN 1 ELSE 0 END) AS CERTIFIED_TABLES
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS o
         LEFT JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS d ON d.DOMAIN_ID = o.DOMAIN_ID
         GROUP BY 1, 2, 3
         ORDER BY TOTAL_TABLES DESC`,
        {}
      ).catch(() => []),
    ])

    const glossaryStatus: Record<string, number> = {}
    for (const r of glossaryStatusRaw as Record<string, unknown>[]) {
      glossaryStatus[String(r.STATUS ?? "")] = Number(r.CNT ?? 0)
    }

    return Response.json({
      completeness: (completenessRaw as Record<string, unknown>[]).map((r) => ({
        tableName: String(r.TABLE_NAME ?? ""),
        db: String(r.DB ?? ""),
        schema: String(r.SCHEMA_NAME ?? ""),
        domainId: String(r.DOMAIN_ID ?? ""),
        hasOwner: Boolean(r.HAS_OWNER ?? r.has_owner),
        hasSteward: Boolean(r.HAS_STEWARD ?? r.has_steward),
        certified: Boolean(r.CERTIFIED ?? r.certified),
        hasDescription: Boolean(r.HAS_DESCRIPTION ?? r.has_description),
        score: (Boolean(r.has_owner) ? 33 : 0) + (Boolean(r.certified) ? 34 : 0) + (Boolean(r.has_description) ? 33 : 0),
      })),
      glossaryStatus,
      stewardship: (stewardshipRaw as Record<string, unknown>[]).map((r) => ({
        domainId: String(r.DOMAIN_ID ?? ""),
        domainName: String(r.DOMAIN_NAME ?? ""),
        icon: String(r.ICON ?? "📁"),
        totalTables: Number(r.TOTAL_TABLES ?? 0),
        ownedTables: Number(r.OWNED_TABLES ?? 0),
        certifiedTables: Number(r.CERTIFIED_TABLES ?? 0),
      })),
      popularity: [], // Popularity requires schema-scoped ACCESS_HISTORY — deferred
    })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/governance]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
