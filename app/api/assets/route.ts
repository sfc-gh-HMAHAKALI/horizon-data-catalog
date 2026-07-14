import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const keyword = searchParams.get("q") ?? ""
  const domain = searchParams.get("domain") ?? ""
  const certified = searchParams.get("certified")
  const hasOwner = searchParams.get("hasOwner")
  const limit = Math.min(Number(searchParams.get("limit") ?? 200), 500)

  const conditions: string[] = ["1=1"]
  if (keyword) {
    const kw = keyword.toUpperCase().replace(/'/g, "''")
    conditions.push(`(UPPER(o.TABLE_NAME) ILIKE '%${kw}%' OR UPPER(COALESCE(o.NOTES,'')) ILIKE '%${kw}%')`)
  }
  if (domain) conditions.push(`o.DOMAIN_ID = '${domain.replace(/'/g, "''")}'`)
  if (certified === "true") conditions.push(`o.CERTIFIED = TRUE`)
  if (hasOwner === "true") conditions.push(`o.OWNER_EMAIL IS NOT NULL`)
  if (hasOwner === "false") conditions.push(`o.OWNER_EMAIL IS NULL`)

  try {
    const rows = await querySnowflake(
      `SELECT
         o.DB,
         o.SCHEMA_NAME,
         o.TABLE_NAME,
         o.OWNER_EMAIL,
         o.STEWARD_EMAIL,
         COALESCE(o.CERTIFIED, FALSE) AS CERTIFIED,
         o.NOTES,
         COALESCE(d.NAME, 'Uncategorized') AS DOMAIN_NAME,
         COALESCE(d.ICON, '📁') AS DOMAIN_ICON,
         COALESCE(d.COLOR_HEX, '#29B5E8') AS DOMAIN_COLOR,
         o.DOMAIN_ID
       FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS o
       LEFT JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS d
         ON d.DOMAIN_ID = o.DOMAIN_ID
       WHERE ${conditions.join(" AND ")}
       ORDER BY o.TABLE_NAME
       LIMIT ${limit}`,
      {}
    )

    const assets = (rows as Record<string, unknown>[]).map((r) => ({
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
    }))

    return Response.json({ assets })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/assets]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
