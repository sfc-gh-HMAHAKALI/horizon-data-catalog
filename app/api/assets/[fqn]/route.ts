import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET(req: Request, { params }: { params: Promise<{ fqn: string }> }) {
  const { fqn } = await params
  const { searchParams } = new URL(req.url)
  let db     = searchParams.get("db") ?? ""
  let schema = searchParams.get("schema") ?? ""
  const table  = decodeURIComponent(fqn)

  if (!table) return Response.json({ error: "fqn required" }, { status: 400 })

  // If db/schema not provided, resolve from catalog
  if (!db || !schema) {
    try {
      const lookup = await querySnowflake(
        `SELECT DB, SCHEMA_NAME FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS
         WHERE TABLE_NAME='${table.replace(/'/g,"''")}' LIMIT 1`,
        {}
      )
      if ((lookup as Record<string,unknown>[]).length > 0) {
        db = String((lookup as Record<string,unknown>[])[0].DB ?? "")
        schema = String((lookup as Record<string,unknown>[])[0].SCHEMA_NAME ?? "")
      }
    } catch { /* proceed without */ }
  }

  if (!db || !schema) {
    return Response.json({ error: "Could not resolve db/schema for this asset" }, { status: 404 })
  }

  try {
    const [tableInfo, columns, ownership, glossaryTerms, grants, upstreamRaw, downstreamRaw] = await Promise.all([
      querySnowflake(
        `SELECT TABLE_NAME, TABLE_TYPE, ROW_COUNT, COMMENT, LAST_ALTERED
         FROM "${db}".INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA='${schema}' AND TABLE_NAME='${table.replace(/'/g,"''")}'`,
        {}
      ).catch(() => []),

      querySnowflake(
        `SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, ORDINAL_POSITION, COMMENT
         FROM "${db}".INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA='${schema}' AND TABLE_NAME='${table.replace(/'/g,"''")}'
         ORDER BY ORDINAL_POSITION`,
        {}
      ).catch(() => []),

      querySnowflake(
        `SELECT o.OWNER_EMAIL, o.STEWARD_EMAIL, o.CERTIFIED, o.CERTIFIED_AT, o.NOTES,
                COALESCE(d.NAME,'Uncategorized') AS DOMAIN_NAME, COALESCE(d.ICON,'📁') AS DOMAIN_ICON
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS o
         LEFT JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS d ON d.DOMAIN_ID=o.DOMAIN_ID
         WHERE o.DB='${db}' AND o.SCHEMA_NAME='${schema}' AND o.TABLE_NAME='${table.replace(/'/g,"''")}'`,
        {}
      ).catch(() => []),

      querySnowflake(
        `SELECT TERM, DEFINITION, STATUS, OWNER_EMAIL
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         WHERE STATUS='PUBLISHED'
           AND ARRAY_CONTAINS('${table.replace(/'/g,"''")}' :: VARIANT, LINKED_TABLES)
         ORDER BY TERM`,
        {}
      ).catch(() => []),

      querySnowflake(
        `SELECT GRANTEE_NAME AS ROLE_NAME, PRIVILEGE
         FROM SNOWFLAKE.ACCOUNT_USAGE.GRANTS_TO_ROLES
         WHERE TABLE_CATALOG='${db}' AND TABLE_SCHEMA='${schema}'
           AND TABLE_NAME='${table.replace(/'/g,"''")}'
           AND GRANTED_ON IN ('TABLE','VIEW') AND DELETED_ON IS NULL
         ORDER BY PRIVILEGE, GRANTEE_NAME`,
        {}
      ).catch(() => []),

      // Upstream: external sources that map TO this table
      querySnowflake(
        `SELECT n.SYSTEM_NAME, n.NODE_TYPE, n.FQN, n.DESCRIPTION
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_OPENLINEAGE_NODES n
         WHERE n.MAPS_TO_SNOWFLAKE_TABLE = '${table.replace(/'/g,"''")}'
           AND n.NODE_TYPE = 'SOURCE'`,
        {}
      ).catch(() => []),

      // Downstream: BI tools connected via edges from this table's source nodes
      querySnowflake(
        `SELECT DISTINCT t.SYSTEM_NAME, t.NODE_TYPE, t.FQN, t.DESCRIPTION
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_OPENLINEAGE_EDGES e
         JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_OPENLINEAGE_NODES s ON e.SOURCE_NODE_ID = s.NODE_ID
         JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_OPENLINEAGE_NODES t ON e.TARGET_NODE_ID = t.NODE_ID
         WHERE s.MAPS_TO_SNOWFLAKE_TABLE = '${table.replace(/'/g,"''")}'
           AND t.NODE_TYPE = 'BI'`,
        {}
      ).catch(() => []),
    ])

    const t = (tableInfo as Record<string,unknown>[])[0] ?? {}
    const own = (ownership as Record<string,unknown>[])[0] ?? {}

    return Response.json({
      tableName:    table,
      tableType:    String(t.TABLE_TYPE ?? ""),
      rowCount:     t.ROW_COUNT ? Number(t.ROW_COUNT) : null,
      description:  String(t.COMMENT ?? ""),
      lastAltered:  t.LAST_ALTERED ? String(t.LAST_ALTERED) : null,
      domainName:   String(own.DOMAIN_NAME ?? "Uncategorized"),
      domainIcon:   String(own.DOMAIN_ICON ?? "📁"),
      ownerEmail:   String(own.OWNER_EMAIL ?? ""),
      stewardEmail: String(own.STEWARD_EMAIL ?? ""),
      certified:    Boolean(own.CERTIFIED),
      certifiedAt:  own.CERTIFIED_AT ? String(own.CERTIFIED_AT) : null,
      notes:        String(own.NOTES ?? ""),
      columns: (columns as Record<string,unknown>[]).map((c) => ({
        name:       String(c.COLUMN_NAME ?? ""),
        type:       String(c.DATA_TYPE ?? ""),
        nullable:   String(c.IS_NULLABLE ?? "YES") === "YES",
        position:   Number(c.ORDINAL_POSITION ?? 0),
        comment:    String(c.COMMENT ?? ""),
      })),
      glossaryTerms: (glossaryTerms as Record<string,unknown>[]).map((g) => ({
        term:       String(g.TERM ?? ""),
        definition: String(g.DEFINITION ?? ""),
        ownerEmail: String(g.OWNER_EMAIL ?? ""),
      })),
      grants: (grants as Record<string,unknown>[]).map((g) => ({
        roleName:  String(g.ROLE_NAME ?? ""),
        privilege: String(g.PRIVILEGE ?? ""),
      })),
      upstream: (upstreamRaw as Record<string,unknown>[]).map((u) => ({
        system: String(u.SYSTEM_NAME ?? ""),
        fqn: String(u.FQN ?? ""),
        description: String(u.DESCRIPTION ?? ""),
      })),
      downstream: (downstreamRaw as Record<string,unknown>[]).map((d) => ({
        system: String(d.SYSTEM_NAME ?? ""),
        fqn: String(d.FQN ?? ""),
        description: String(d.DESCRIPTION ?? ""),
      })),
    })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/assets/fqn]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
