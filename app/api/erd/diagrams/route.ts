import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
const STATE_TABLE = `${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.ERD_DIAGRAM_STATE`

/**
 * Why ERD_DIAGRAM_STATE exists (not duplicating INFORMATION_SCHEMA):
 * INFORMATION_SCHEMA stores raw schema structure (tables, columns, FKs).
 * This table stores USER-GENERATED presentation state layered on top:
 *   - Named diagram artifacts (saveable, shareable)
 *   - Node positions after user rearrangement
 *   - User-defined logical relationships (not physical FKs)
 *   - Display preferences (toggle states)
 *   - Annotations (notes)
 * Live schema data is always re-fetched on load — never duplicated here.
 */
async function ensureTable() {
  await querySnowflake(`
    CREATE TABLE IF NOT EXISTS ${STATE_TABLE} (
      DIAGRAM_ID VARCHAR(100) NOT NULL,
      DIAGRAM_NAME VARCHAR(255) NOT NULL,
      TARGET_DATABASE VARCHAR(255) NOT NULL,
      TARGET_SCHEMA VARCHAR(255) NOT NULL,
      USER_RELATIONSHIPS VARIANT,
      ANNOTATIONS VARIANT,
      NODE_POSITIONS VARIANT,
      DISPLAY_OPTIONS VARIANT,
      CREATED_BY VARCHAR(255) DEFAULT CURRENT_USER(),
      CREATED_AT TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP(),
      UPDATED_AT TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP(),
      PRIMARY KEY (DIAGRAM_ID)
    )
  `)
}

// GET /api/erd/diagrams — list all saved diagrams
export async function GET() {
  try {
    await ensureTable()
    const rows = await querySnowflake(`
      SELECT DIAGRAM_ID, DIAGRAM_NAME, TARGET_DATABASE, TARGET_SCHEMA,
             CREATED_BY, CREATED_AT, UPDATED_AT
      FROM ${STATE_TABLE}
      ORDER BY UPDATED_AT DESC
    `)
    return Response.json({ diagrams: rows })
  } catch (e) {
    console.error("[/api/erd/diagrams GET]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

// POST /api/erd/diagrams — save or update a diagram (MERGE INTO upsert)
export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { diagramName, targetDatabase, targetSchema, userRelationships, annotations, nodePositions, displayOptions } = body

    if (!diagramName || !targetDatabase || !targetSchema) {
      return Response.json({ error: "diagramName, targetDatabase, targetSchema required" }, { status: 400 })
    }

    await ensureTable()

    const diagramId = `${targetDatabase}.${targetSchema}.${diagramName}`.toUpperCase()

    // Escape single quotes in JSON strings for SQL safety
    const escJson = (obj: unknown) => JSON.stringify(obj ?? {}).replace(/'/g, "\\'")

    await querySnowflake(`
      MERGE INTO ${STATE_TABLE} t
      USING (
        SELECT
          '${diagramId}' AS DIAGRAM_ID,
          '${diagramName.replace(/'/g, "''")}' AS DIAGRAM_NAME,
          '${targetDatabase.replace(/'/g, "''")}' AS TARGET_DATABASE,
          '${targetSchema.replace(/'/g, "''")}' AS TARGET_SCHEMA,
          PARSE_JSON('${escJson(userRelationships)}') AS USER_RELATIONSHIPS,
          PARSE_JSON('${escJson(annotations)}') AS ANNOTATIONS,
          PARSE_JSON('${escJson(nodePositions)}') AS NODE_POSITIONS,
          PARSE_JSON('${escJson(displayOptions)}') AS DISPLAY_OPTIONS
      ) s
      ON t.DIAGRAM_ID = s.DIAGRAM_ID
      WHEN MATCHED THEN UPDATE SET
        DIAGRAM_NAME = s.DIAGRAM_NAME,
        USER_RELATIONSHIPS = s.USER_RELATIONSHIPS,
        ANNOTATIONS = s.ANNOTATIONS,
        NODE_POSITIONS = s.NODE_POSITIONS,
        DISPLAY_OPTIONS = s.DISPLAY_OPTIONS,
        UPDATED_AT = CURRENT_TIMESTAMP()
      WHEN NOT MATCHED THEN INSERT (
        DIAGRAM_ID, DIAGRAM_NAME, TARGET_DATABASE, TARGET_SCHEMA,
        USER_RELATIONSHIPS, ANNOTATIONS, NODE_POSITIONS, DISPLAY_OPTIONS
      ) VALUES (
        s.DIAGRAM_ID, s.DIAGRAM_NAME, s.TARGET_DATABASE, s.TARGET_SCHEMA,
        s.USER_RELATIONSHIPS, s.ANNOTATIONS, s.NODE_POSITIONS, s.DISPLAY_OPTIONS
      )
    `)

    return Response.json({ success: true, diagramId })
  } catch (e) {
    console.error("[/api/erd/diagrams POST]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

// DELETE /api/erd/diagrams?id=... — delete a saved diagram
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) return Response.json({ error: "id required" }, { status: 400 })

    await ensureTable()
    await querySnowflake(`DELETE FROM ${STATE_TABLE} WHERE DIAGRAM_ID = '${id.replace(/'/g, "''")}'`)

    return Response.json({ success: true })
  } catch (e) {
    console.error("[/api/erd/diagrams DELETE]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
