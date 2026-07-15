import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const status  = searchParams.get("status") ?? ""
  const domain  = searchParams.get("domain") ?? ""
  const keyword = searchParams.get("q") ?? ""

  const conditions = ["1=1"]
  if (status)  conditions.push(`g.STATUS = '${status.replace(/'/g,"''")}'`)
  if (domain)  conditions.push(`g.DOMAIN_ID = '${domain.replace(/'/g,"''")}'`)
  if (keyword) {
    const kw = keyword.toUpperCase().replace(/'/g,"''")
    conditions.push(`(UPPER(g.TERM) ILIKE '%${kw}%' OR UPPER(g.DEFINITION) ILIKE '%${kw}%')`)
  }

  try {
    const rows = await querySnowflake(
      `SELECT g.TERM_ID, g.TERM, g.DEFINITION, g.STATUS, g.OWNER_EMAIL,
              g.REVIEWER, g.REVIEW_NOTE, g.LINKED_DB, g.LINKED_SCHEMA,
              g.LINKED_TABLES, g.LINKED_COLUMNS, g.DIAGRAM_STAGE_URL,
              g.CREATED_BY, g.CREATED_AT, g.UPDATED_AT,
              COALESCE(d.NAME,'Uncategorized') AS DOMAIN_NAME,
              COALESCE(d.ICON,'📁') AS DOMAIN_ICON,
              COALESCE(d.COLOR_HEX,'#29B5E8') AS DOMAIN_COLOR
       FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS g
       LEFT JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS d ON d.DOMAIN_ID = g.DOMAIN_ID
       WHERE ${conditions.join(" AND ")}
       ORDER BY g.UPDATED_AT DESC
       LIMIT 500`,
      {}
    )

    const terms = (rows as Record<string,unknown>[]).map((r) => ({
      termId:      String(r.TERM_ID ?? ""),
      term:        String(r.TERM ?? ""),
      definition:  String(r.DEFINITION ?? ""),
      status:      String(r.STATUS ?? "DRAFT"),
      ownerEmail:  String(r.OWNER_EMAIL ?? ""),
      reviewer:    String(r.REVIEWER ?? ""),
      reviewNote:  String(r.REVIEW_NOTE ?? ""),
      linkedDb:    String(r.LINKED_DB ?? ""),
      linkedSchema:String(r.LINKED_SCHEMA ?? ""),
      linkedTables: (() => {
        try { return JSON.parse(String(r.LINKED_TABLES ?? "[]")) } catch { return [] }
      })(),
      linkedColumns: (() => {
        try { return JSON.parse(String(r.LINKED_COLUMNS ?? "[]")) } catch { return [] }
      })(),
      diagramUrl:  String(r.DIAGRAM_STAGE_URL ?? ""),
      createdBy:   String(r.CREATED_BY ?? ""),
      createdAt:   String(r.CREATED_AT ?? ""),
      updatedAt:   String(r.UPDATED_AT ?? ""),
      domainName:  String(r.DOMAIN_NAME ?? "Uncategorized"),
      domainIcon:  String(r.DOMAIN_ICON ?? "📁"),
      domainColor: String(r.DOMAIN_COLOR ?? "#29B5E8"),
    }))

    return Response.json({ terms })
  } catch (e) {
    console.error(new Date().toISOString(), "[GET /api/glossary]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { term, definition, domainId, ownerEmail, linkedDb, linkedSchema, linkedTables = [] } = body

    if (!term || !definition) return Response.json({ error: "term and definition required" }, { status: 400 })

    const idRow = await querySnowflake("SELECT UUID_STRING() AS TID", {})
    const termId = String((idRow as Record<string,unknown>[])[0]?.TID ?? crypto.randomUUID())

    const tablesJson = JSON.stringify(linkedTables).replace(/'/g,"''")
    const esc = (v: unknown) => v == null ? "NULL" : `'${String(v).replace(/'/g,"''")}'`

    await querySnowflake(
      `INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         (TERM_ID, TERM, DEFINITION, DOMAIN_ID, OWNER_EMAIL, STATUS, LINKED_DB, LINKED_SCHEMA, LINKED_TABLES)
       VALUES (
         ${esc(termId)}, ${esc(term)}, ${esc(definition)}, ${esc(domainId)}, ${esc(ownerEmail)},
         'DRAFT', ${esc(linkedDb)}, ${esc(linkedSchema)},
         PARSE_JSON('${tablesJson}')
       )`,
      {}
    )

    return Response.json({ termId })
  } catch (e) {
    console.error(new Date().toISOString(), "[POST /api/glossary]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
