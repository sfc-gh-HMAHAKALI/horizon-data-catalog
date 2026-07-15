import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
const DIAGRAMS_TABLE = `${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.ERD_UPLOADED_DIAGRAMS`

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const rows = await querySnowflake(
      `SELECT IMAGE_DATA, MIME_TYPE FROM ${DIAGRAMS_TABLE} WHERE DIAGRAM_ID = '${id.replace(/'/g, "''")}'`, {}
    )
    const row = (rows as Record<string, unknown>[])[0]
    if (!row) return Response.json({ error: "Not found" }, { status: 404 })

    return Response.json({ imageData: String(row.IMAGE_DATA ?? ""), mimeType: String(row.MIME_TYPE ?? "image/png") })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
