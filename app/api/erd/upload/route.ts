import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
const DIAGRAMS_TABLE = `${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.ERD_UPLOADED_DIAGRAMS`

async function ensureTable() {
  await querySnowflake(`
    CREATE TABLE IF NOT EXISTS ${DIAGRAMS_TABLE} (
      DIAGRAM_ID VARCHAR(100) NOT NULL,
      FILE_NAME VARCHAR(500) NOT NULL,
      MIME_TYPE VARCHAR(100),
      IMAGE_DATA VARCHAR(16777216),
      ATTACHED_TABLE VARCHAR(500),
      DESCRIPTION VARCHAR(2000),
      UPLOADED_BY VARCHAR(255) DEFAULT CURRENT_USER(),
      UPLOADED_AT TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP(),
      PRIMARY KEY (DIAGRAM_ID)
    )
  `, {})
}

// GET — list uploaded diagrams (metadata only, no image data for listing)
export async function GET() {
  try {
    await ensureTable()
    const rows = await querySnowflake(`
      SELECT DIAGRAM_ID, FILE_NAME, MIME_TYPE, ATTACHED_TABLE, DESCRIPTION, UPLOADED_BY, UPLOADED_AT
      FROM ${DIAGRAMS_TABLE}
      ORDER BY UPLOADED_AT DESC
    `, {})
    return Response.json({ diagrams: rows })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

// POST — upload a diagram (base64 encoded image)
export async function POST(req: Request) {
  try {
    await ensureTable()
    const body = await req.json()
    const { fileName, mimeType, imageData, attachedTable, description } = body

    if (!fileName || !imageData) {
      return Response.json({ error: "fileName and imageData (base64) required" }, { status: 400 })
    }

    const diagramId = `erd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const esc = (v: string | null | undefined) => v ? `'${v.replace(/'/g, "''")}'` : "NULL"

    // Store base64 data directly — for images under ~10MB this is fine in VARCHAR
    await querySnowflake(`
      INSERT INTO ${DIAGRAMS_TABLE} (DIAGRAM_ID, FILE_NAME, MIME_TYPE, IMAGE_DATA, ATTACHED_TABLE, DESCRIPTION)
      VALUES ('${diagramId}', ${esc(fileName)}, ${esc(mimeType)}, $$${imageData}$$, ${esc(attachedTable)}, ${esc(description)})
    `, {})

    return Response.json({ success: true, diagramId })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

// DELETE — remove a diagram
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) return Response.json({ error: "id required" }, { status: 400 })

    await querySnowflake(`DELETE FROM ${DIAGRAMS_TABLE} WHERE DIAGRAM_ID = '${id.replace(/'/g, "''")}'`, {})
    return Response.json({ success: true })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
