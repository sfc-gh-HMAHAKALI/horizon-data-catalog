import { querySnowflake } from "@/lib/snowflake"
import { cached } from "@/lib/cache"
import { CATALOG_DB, CATALOG_SCHEMA_NAME, CORTEX_MODEL } from "@/lib/constants"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get("page") ?? 1))
  const pageSize = Math.min(50, Math.max(5, Number(searchParams.get("pageSize") ?? 10)))
  const search = searchParams.get("search") ?? ""
  const status = searchParams.get("status") ?? "" // pass | fail | all
  const days = Math.min(90, Math.max(1, Number(searchParams.get("days") ?? 7)))

  try {
    const [dmfResults, dmfRefs] = await Promise.all([
      cached(
        `quality:results:${days}`,
        () => querySnowflake(
          `SELECT TABLE_DATABASE, TABLE_SCHEMA, TABLE_NAME, METRIC_DATABASE, METRIC_SCHEMA, METRIC_NAME,
                  VALUE, MEASUREMENT_TIME
           FROM SNOWFLAKE.LOCAL.DATA_QUALITY_MONITORING_RESULTS
           WHERE MEASUREMENT_TIME > DATEADD(day, -${days}, CURRENT_TIMESTAMP())
           ORDER BY MEASUREMENT_TIME DESC
           LIMIT 500`, {}
        ).catch(() => []),
        60_000
      ),
      cached(
        `quality:refs`,
        () => querySnowflake(
          `SELECT METRIC_DATABASE_NAME, METRIC_SCHEMA_NAME, METRIC_NAME,
                  REF_DATABASE_NAME, REF_SCHEMA_NAME, REF_ENTITY_NAME, REF_COLUMN_NAME,
                  SCHEDULE, SCHEDULE_STATUS
           FROM TABLE(INFORMATION_SCHEMA.DATA_METRIC_FUNCTION_REFERENCES(
             REF_ENTITY_NAME => '${CATALOG_DB}.${CATALOG_SCHEMA_NAME}',
             REF_ENTITY_DOMAIN => 'SCHEMA'))`, {}
        ).catch(() => []),
        90_000
      ),
    ])

    // Build table scores
    const tableScores: Record<string, { table: string; db: string; schema: string; total: number; passed: number; failed: number; lastCheck: string }> = {}

    let allResults = (dmfResults as Record<string, unknown>[]).map((r) => ({
      table: `${r.TABLE_DATABASE}.${r.TABLE_SCHEMA}.${r.TABLE_NAME}`,
      tableName: String(r.TABLE_NAME),
      metric: String(r.METRIC_NAME ?? ""),
      value: Number(r.VALUE ?? 0),
      time: String(r.MEASUREMENT_TIME ?? ""),
      status: Number(r.VALUE ?? 0) === 0 ? "pass" : "fail",
    }))

    for (const r of dmfResults as Record<string, unknown>[]) {
      const key = `${r.TABLE_DATABASE}.${r.TABLE_SCHEMA}.${r.TABLE_NAME}`
      if (!tableScores[key]) {
        tableScores[key] = {
          table: String(r.TABLE_NAME), db: String(r.TABLE_DATABASE),
          schema: String(r.TABLE_SCHEMA), total: 0, passed: 0, failed: 0,
          lastCheck: String(r.MEASUREMENT_TIME ?? ""),
        }
      }
      tableScores[key].total++
      if (Number(r.VALUE ?? 0) === 0) tableScores[key].passed++
      else tableScores[key].failed++
    }

    // Apply search filter
    if (search) {
      const s = search.toLowerCase()
      allResults = allResults.filter(r => r.table.toLowerCase().includes(s) || r.metric.toLowerCase().includes(s))
    }

    // Apply status filter
    if (status === "pass") allResults = allResults.filter(r => r.status === "pass")
    else if (status === "fail") allResults = allResults.filter(r => r.status === "fail")

    // Paginate
    const totalResults = allResults.length
    const totalPages = Math.ceil(totalResults / pageSize)
    const paginatedResults = allResults.slice((page - 1) * pageSize, page * pageSize)

    return Response.json({
      tableScores: Object.values(tableScores),
      dmfResults: paginatedResults,
      pagination: { page, pageSize, totalResults, totalPages },
      dmfRefs: (dmfRefs as Record<string, unknown>[]).map((r) => ({
        metric: String(r.METRIC_NAME ?? ""),
        metricFqn: `${r.METRIC_DATABASE_NAME}.${r.METRIC_SCHEMA_NAME}.${r.METRIC_NAME}`,
        table: String(r.REF_ENTITY_NAME ?? ""),
        tableFqn: `${r.REF_DATABASE_NAME}.${r.REF_SCHEMA_NAME}.${r.REF_ENTITY_NAME}`,
        column: String(r.REF_COLUMN_NAME ?? ""),
        schedule: String(r.SCHEDULE ?? ""),
        status: String(r.SCHEDULE_STATUS ?? ""),
      })),
      summary: {
        totalChecks: (dmfResults as unknown[]).length,
        tablesMonitored: Object.keys(tableScores).length,
        passRate: (Object.values(tableScores).reduce((a, t) => a + t.passed, 0) / Math.max((dmfResults as unknown[]).length, 1)) * 100,
        activeDmfs: (dmfRefs as Record<string, unknown>[]).filter(r => String(r.SCHEDULE_STATUS) === "STARTED").length,
      },
    })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { action } = body

    if (action === "generate_sql") {
      const { description } = body
      if (!description) return Response.json({ error: "description required" }, { status: 400 })

      const systemPrompt = `You are a Snowflake SQL expert specializing in Data Metric Functions (DMFs).
Given a natural language description, generate the SQL to:
1. CREATE OR REPLACE DATA METRIC FUNCTION
2. ALTER TABLE to attach it

Return ONLY valid JSON with keys: "createSql" (the CREATE DMF statement) and "attachSql" (the ALTER TABLE statement).
Use realistic naming conventions. The function must accept TABLE argument and RETURNS NUMBER.
Do NOT include markdown fences.`

      const messagesJson = JSON.stringify([
        { role: "system", content: systemPrompt },
        { role: "user", content: description },
      ])

      const rows = await querySnowflake(
        `SELECT SNOWFLAKE.CORTEX.COMPLETE('${CORTEX_MODEL}', PARSE_JSON($$${messagesJson}$$), {}) AS RESP`, {}
      )

      const raw = String((rows as Record<string, unknown>[])[0]?.RESP ?? "{}")
      let parsed: { createSql?: string; attachSql?: string } = {}
      try {
        const outer = JSON.parse(raw)
        const text = typeof outer === "string" ? outer
          : outer?.choices?.[0]?.messages ?? outer?.choices?.[0]?.message?.content ?? raw
        const jsonMatch = String(text).match(/\{[\s\S]*\}/)
        parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : {}
      } catch {
        const jsonMatch = raw.match(/\{[\s\S]*\}/)
        parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : {}
      }

      return Response.json({ createSql: parsed.createSql ?? "", attachSql: parsed.attachSql ?? "" })
    }

    if (action === "create_dmf") {
      const { createSql, attachSql } = body
      if (!createSql) return Response.json({ error: "createSql required" }, { status: 400 })

      await querySnowflake(createSql, {})
      if (attachSql) await querySnowflake(attachSql, {})
      return Response.json({ success: true })
    }

    if (action === "alter_schedule") {
      const { tableFqn, schedule } = body
      if (!tableFqn || !schedule) return Response.json({ error: "tableFqn and schedule required" }, { status: 400 })
      const sql = `ALTER TABLE ${tableFqn} SET DATA_METRIC_SCHEDULE = '${schedule.replace(/'/g, "''")}'`
      await querySnowflake(sql, {})
      return Response.json({ success: true, sql })
    }

    if (action === "suspend" || action === "resume") {
      const { metricFqn, tableFqn, column } = body
      if (!metricFqn || !tableFqn) return Response.json({ error: "metricFqn and tableFqn required" }, { status: 400 })
      const newStatus = action === "suspend" ? "SUSPEND" : "RESUME"
      const sql = `ALTER TABLE ${tableFqn} MODIFY DATA METRIC FUNCTION ${metricFqn} ON (${column || "*"}) ${newStatus}`
      await querySnowflake(sql, {})
      return Response.json({ success: true, sql })
    }

    if (action === "execute_sql") {
      const { sql } = body
      if (!sql) return Response.json({ error: "sql required" }, { status: 400 })
      await querySnowflake(sql, {})
      return Response.json({ success: true })
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed", detail: String(e) }, { status: 500 })
  }
}
