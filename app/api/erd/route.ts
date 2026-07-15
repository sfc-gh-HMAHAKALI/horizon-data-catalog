import { querySnowflake } from "@/lib/snowflake"
import { cached } from "@/lib/cache"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const db     = searchParams.get("db") ?? ""
  const schema = searchParams.get("schema") ?? ""
  if (!db || !schema) return Response.json({ error: "db and schema required" }, { status: 400 })

  try {
    const [tables, columns, pks, fks] = await Promise.all([
      cached(
        `erd:tables:${db}.${schema}`,
        () => querySnowflake(
          `SELECT TABLE_NAME, TABLE_TYPE, ROW_COUNT, COMMENT
           FROM "${db}".INFORMATION_SCHEMA.TABLES
           WHERE TABLE_SCHEMA='${schema}' AND TABLE_TYPE IN ('BASE TABLE','VIEW')
           ORDER BY TABLE_NAME`,
          {}
        ),
        90_000
      ),
      cached(
        `erd:columns:${db}.${schema}`,
        () => querySnowflake(
          `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, IS_NULLABLE, ORDINAL_POSITION
           FROM "${db}".INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA='${schema}'
           ORDER BY TABLE_NAME, ORDINAL_POSITION`,
          {}
        ),
        90_000
      ),
      cached(
        `erd:pks:${db}.${schema}`,
        () => querySnowflake(`SHOW PRIMARY KEYS IN SCHEMA "${db}"."${schema}"`, {}).catch(() => []),
        90_000
      ),
      cached(
        `erd:fks:${db}.${schema}`,
        () => querySnowflake(`SHOW IMPORTED KEYS IN SCHEMA "${db}"."${schema}"`, {}).catch(() => []),
        90_000
      ),
    ])

    // Normalise column names from SHOW commands
    const normPks = (pks as Record<string,unknown>[]).map((r) => {
      const table = Object.entries(r).find(([k]) => k.toLowerCase().includes("table_name"))?.[1]
      const col   = Object.entries(r).find(([k]) => k.toLowerCase().includes("column_name"))?.[1]
      return { tableName: String(table ?? ""), columnName: String(col ?? "") }
    })
    const normFks = (fks as Record<string,unknown>[]).map((r) => {
      const fkTable  = Object.entries(r).find(([k]) => k.toLowerCase() === "fk_table_name")?.[1]
      const fkCol    = Object.entries(r).find(([k]) => k.toLowerCase() === "fk_column_name")?.[1]
      const pkTable  = Object.entries(r).find(([k]) => k.toLowerCase() === "pk_table_name")?.[1]
      const pkCol    = Object.entries(r).find(([k]) => k.toLowerCase() === "pk_column_name")?.[1]
      return { fkTable: String(fkTable ?? ""), fkColumn: String(fkCol ?? ""), pkTable: String(pkTable ?? ""), pkColumn: String(pkCol ?? "") }
    })

    return Response.json({
      tables: (tables as Record<string,unknown>[]).map((t) => ({
        tableName: String(t.TABLE_NAME ?? ""), tableType: String(t.TABLE_TYPE ?? ""),
        rowCount: t.ROW_COUNT ? Number(t.ROW_COUNT) : null, comment: String(t.COMMENT ?? ""),
      })),
      columns: (columns as Record<string,unknown>[]).map((c) => ({
        tableName: String(c.TABLE_NAME ?? ""), columnName: String(c.COLUMN_NAME ?? ""),
        dataType: String(c.DATA_TYPE ?? ""), nullable: String(c.IS_NULLABLE ?? "YES") === "YES",
        position: Number(c.ORDINAL_POSITION ?? 0),
      })),
      primaryKeys: normPks,
      foreignKeys: normFks,
    })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/erd]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
