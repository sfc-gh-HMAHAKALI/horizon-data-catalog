import { querySnowflake } from "@/lib/snowflake"
import { cached } from "@/lib/cache"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const keyword = searchParams.get("q") ?? ""
  const domain = searchParams.get("domain") ?? ""
  const certified = searchParams.get("certified")
  const hasOwner = searchParams.get("hasOwner")
  const assetType = searchParams.get("type") ?? "" // table, view, app, model, stage, all
  const limit = Math.min(Number(searchParams.get("limit") ?? 200), 500)

  try {
    // Fetch registered catalog assets (tables with owners/domains)
    const conditions: string[] = ["1=1"]
    if (keyword) {
      const kw = keyword.toUpperCase().replace(/'/g, "''")
      conditions.push(`(UPPER(o.TABLE_NAME) ILIKE '%${kw}%' OR UPPER(COALESCE(o.NOTES,'')) ILIKE '%${kw}%' OR UPPER(COALESCE(d.NAME,'')) ILIKE '%${kw}%' OR UPPER(COALESCE(o.OWNER_EMAIL,'')) ILIKE '%${kw}%')`)
    }
    if (domain) conditions.push(`o.DOMAIN_ID = '${domain.replace(/'/g, "''")}'`)
    if (certified === "true") conditions.push(`o.CERTIFIED = TRUE`)
    if (hasOwner === "true") conditions.push(`o.OWNER_EMAIL IS NOT NULL`)
    if (hasOwner === "false") conditions.push(`o.OWNER_EMAIL IS NULL`)

    const catalogRows = await querySnowflake(
      `SELECT
         o.DB, o.SCHEMA_NAME, o.TABLE_NAME, o.OWNER_EMAIL, o.STEWARD_EMAIL,
         COALESCE(o.CERTIFIED, FALSE) AS CERTIFIED, o.NOTES,
         COALESCE(d.NAME, 'Uncategorized') AS DOMAIN_NAME,
         COALESCE(d.ICON, '📁') AS DOMAIN_ICON,
         COALESCE(d.COLOR_HEX, '#29B5E8') AS DOMAIN_COLOR,
         o.DOMAIN_ID
       FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS o
       LEFT JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS d
         ON d.DOMAIN_ID = o.DOMAIN_ID
       WHERE ${conditions.join(" AND ")}
       ORDER BY o.TABLE_NAME
       LIMIT ${limit}`, {}
    ).catch(() => [])

    const catalogAssets = (catalogRows as Record<string, unknown>[]).map((r) => ({
      db: String(r.DB ?? ""),
      schema: String(r.SCHEMA_NAME ?? ""),
      tableName: String(r.TABLE_NAME ?? ""),
      ownerEmail: String(r.OWNER_EMAIL ?? ""),
      stewardEmail: String(r.STEWARD_EMAIL ?? ""),
      certified: Boolean(r.CERTIFIED),
      notes: String(r.NOTES ?? ""),
      domainName: String(r.DOMAIN_NAME ?? "Uncategorized"),
      domainIcon: String(r.DOMAIN_ICON ?? "📁"),
      domainColor: String(r.DOMAIN_COLOR ?? "#29B5E8"),
      domainId: String(r.DOMAIN_ID ?? ""),
      assetType: "TABLE" as string,
    }))

    // Also discover views, apps, ML models, stages from account_usage (cached 2 min)
    const shouldIncludeExtras = !domain && !certified && !hasOwner
    let extraAssets: typeof catalogAssets = []

    if (shouldIncludeExtras && (assetType === "" || assetType === "all" || assetType !== "table")) {
      const discoveredRows = await cached(
        `discovery:extras:${keyword}:${assetType}`,
        async () => {
          const queries: Promise<unknown[]>[] = []

          // Views (from account_usage for breadth)
          if (!assetType || assetType === "all" || assetType === "view") {
            queries.push(
              querySnowflake(
                `SELECT TABLE_CATALOG AS DB, TABLE_SCHEMA AS SCHEMA_NAME, TABLE_NAME, TABLE_OWNER AS OWNER,
                        'VIEW' AS ASSET_TYPE, COMMENT
                 FROM SNOWFLAKE.ACCOUNT_USAGE.VIEWS
                 WHERE DELETED IS NULL
                   ${keyword ? `AND (UPPER(TABLE_NAME) ILIKE '%${keyword.toUpperCase().replace(/'/g, "''")}%' OR UPPER(COALESCE(COMMENT,'')) ILIKE '%${keyword.toUpperCase().replace(/'/g, "''")}%')` : ""}
                 ORDER BY TABLE_NAME LIMIT 50`, {}
              ).catch(() => [])
            )
          }

          // Streamlit apps + services
          if (!assetType || assetType === "all" || assetType === "app") {
            queries.push(
              querySnowflake(
                `SELECT DATABASE_NAME AS DB, SCHEMA_NAME, NAME AS TABLE_NAME, OWNER_ROLE_TYPE AS OWNER,
                        'APP' AS ASSET_TYPE, COMMENT
                 FROM SNOWFLAKE.ACCOUNT_USAGE.STREAMLITS
                 WHERE DELETED_ON IS NULL
                   ${keyword ? `AND UPPER(NAME) ILIKE '%${keyword.toUpperCase().replace(/'/g, "''")}%'` : ""}
                 ORDER BY NAME LIMIT 20`, {}
              ).catch(() => [])
            )
          }

          // Stages
          if (!assetType || assetType === "all" || assetType === "stage") {
            queries.push(
              querySnowflake(
                `SELECT STAGE_CATALOG AS DB, STAGE_SCHEMA AS SCHEMA_NAME, STAGE_NAME AS TABLE_NAME, STAGE_OWNER AS OWNER,
                        'STAGE' AS ASSET_TYPE, COMMENT
                 FROM SNOWFLAKE.ACCOUNT_USAGE.STAGES
                 WHERE DELETED_ON IS NULL
                   ${keyword ? `AND UPPER(STAGE_NAME) ILIKE '%${keyword.toUpperCase().replace(/'/g, "''")}%'` : ""}
                 ORDER BY STAGE_NAME LIMIT 30`, {}
              ).catch(() => [])
            )
          }

          // ML Models (functions used as models)
          if (!assetType || assetType === "all" || assetType === "model") {
            queries.push(
              querySnowflake(
                `SELECT FUNCTION_CATALOG AS DB, FUNCTION_SCHEMA AS SCHEMA_NAME, FUNCTION_NAME AS TABLE_NAME, FUNCTION_OWNER AS OWNER,
                        'MODEL' AS ASSET_TYPE, ARGUMENT_SIGNATURE AS COMMENT
                 FROM SNOWFLAKE.ACCOUNT_USAGE.FUNCTIONS
                 WHERE DELETED IS NULL
                   AND (UPPER(FUNCTION_NAME) LIKE '%MODEL%' OR UPPER(FUNCTION_NAME) LIKE '%PREDICT%' OR UPPER(FUNCTION_NAME) LIKE '%FORECAST%' OR UPPER(FUNCTION_NAME) LIKE '%CLASSIFY%')
                   ${keyword ? `AND UPPER(FUNCTION_NAME) ILIKE '%${keyword.toUpperCase().replace(/'/g, "''")}%'` : ""}
                 ORDER BY FUNCTION_NAME LIMIT 20`, {}
              ).catch(() => [])
            )
          }

          const results = await Promise.all(queries)
          return results.flat()
        },
        90_000
      )

      extraAssets = (discoveredRows as Record<string, unknown>[]).map((r) => ({
        db: String(r.DB ?? ""),
        schema: String(r.SCHEMA_NAME ?? ""),
        tableName: String(r.TABLE_NAME ?? ""),
        ownerEmail: String(r.OWNER ?? ""),
        stewardEmail: "",
        certified: false,
        notes: String(r.COMMENT ?? ""),
        domainName: "Discovered",
        domainIcon: r.ASSET_TYPE === "VIEW" ? "👁" : r.ASSET_TYPE === "APP" ? "📱" : r.ASSET_TYPE === "STAGE" ? "📦" : r.ASSET_TYPE === "MODEL" ? "🤖" : "📁",
        domainColor: r.ASSET_TYPE === "VIEW" ? "#A371F7" : r.ASSET_TYPE === "APP" ? "#F78166" : r.ASSET_TYPE === "STAGE" ? "#D29922" : r.ASSET_TYPE === "MODEL" ? "#3FB950" : "#29B5E8",
        domainId: "",
        assetType: String(r.ASSET_TYPE ?? "OTHER"),
      }))
    }

    // Filter by asset type if specified
    let allAssets = [...catalogAssets, ...extraAssets]
    if (assetType && assetType !== "all") {
      allAssets = allAssets.filter(a => a.assetType.toLowerCase() === assetType.toLowerCase())
    }

    // Deduplicate by fqn
    const seen = new Set<string>()
    const deduped = allAssets.filter(a => {
      const fqn = `${a.db}.${a.schema}.${a.tableName}`.toUpperCase()
      if (seen.has(fqn)) return false
      seen.add(fqn)
      return true
    })

    return Response.json({ assets: deduped.slice(0, limit) })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/assets]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
