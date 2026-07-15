import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
const STATE_TABLE = `${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.ERD_DIAGRAM_STATE`

// GET /api/erd/diagrams/state?id=... — load full diagram state (positions, user edges, options)
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id") ?? ""
  if (!id) return Response.json({ error: "id required" }, { status: 400 })

  try {
    const rows = await querySnowflake(`
      SELECT
        DIAGRAM_NAME,
        TARGET_DATABASE,
        TARGET_SCHEMA,
        USER_RELATIONSHIPS,
        ANNOTATIONS,
        NODE_POSITIONS,
        DISPLAY_OPTIONS,
        CREATED_BY,
        UPDATED_AT
      FROM ${STATE_TABLE}
      WHERE DIAGRAM_ID = '${id.replace(/'/g, "''")}'
    `)

    if (!rows.length) {
      return Response.json({ error: "Diagram not found" }, { status: 404 })
    }

    const row = rows[0]
    return Response.json({
      diagramName: row.DIAGRAM_NAME,
      targetDatabase: row.TARGET_DATABASE,
      targetSchema: row.TARGET_SCHEMA,
      userRelationships: row.USER_RELATIONSHIPS ? (typeof row.USER_RELATIONSHIPS === "string" ? JSON.parse(row.USER_RELATIONSHIPS) : row.USER_RELATIONSHIPS) : [],
      annotations: row.ANNOTATIONS ? (typeof row.ANNOTATIONS === "string" ? JSON.parse(row.ANNOTATIONS) : row.ANNOTATIONS) : {},
      nodePositions: row.NODE_POSITIONS ? (typeof row.NODE_POSITIONS === "string" ? JSON.parse(row.NODE_POSITIONS) : row.NODE_POSITIONS) : {},
      displayOptions: row.DISPLAY_OPTIONS ? (typeof row.DISPLAY_OPTIONS === "string" ? JSON.parse(row.DISPLAY_OPTIONS) : row.DISPLAY_OPTIONS) : {},
      createdBy: row.CREATED_BY,
      updatedAt: row.UPDATED_AT,
    })
  } catch (e) {
    console.error("[/api/erd/diagrams/state GET]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
