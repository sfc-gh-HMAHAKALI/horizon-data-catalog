import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const db = searchParams.get("db")
  try {
    if (db) {
      const rows = await querySnowflake(`SHOW SCHEMAS IN DATABASE "${db}"`, {})
      const schemas = (rows as Record<string, unknown>[])
        .map((r) => String(r.name ?? r.NAME ?? ""))
        .filter((s) => s && s !== "INFORMATION_SCHEMA")
      return Response.json({ schemas })
    } else {
      const rows = await querySnowflake("SHOW DATABASES", {})
      const databases = (rows as Record<string, unknown>[])
        .map((r) => String(r.name ?? r.NAME ?? ""))
        .filter(Boolean)
      return Response.json({ databases })
    }
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/schema]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed to load schema" }, { status: 500 })
  }
}
