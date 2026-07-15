import { querySnowflake } from "@/lib/snowflake"
import { CORTEX_MODEL } from "@/lib/constants"
export const dynamic = "force-dynamic"

/**
 * POST /api/glossary/suggest-links
 * 
 * Given a term + definition, queries INFORMATION_SCHEMA.COLUMNS and uses Cortex LLM
 * to suggest which tables/columns are semantically related.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { term, definition, database, schema } = body

    if (!term || !definition) {
      return Response.json({ error: "term and definition are required" }, { status: 400 })
    }

    // Fetch column metadata from the target schema
    const db = database || process.env.CATALOG_DB || "HORIZON_CATALOG_DB"
    const sch = schema || "PUBLIC"

    const columns = await querySnowflake(
      `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, COMMENT
       FROM "${db}".INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = '${sch.replace(/'/g, "''")}'
       ORDER BY TABLE_NAME, ORDINAL_POSITION
       LIMIT 500`,
      {}
    )

    const columnList = (columns as Record<string, unknown>[]).map(c => ({
      table: String(c.TABLE_NAME ?? ""),
      column: String(c.COLUMN_NAME ?? ""),
      type: String(c.DATA_TYPE ?? ""),
      comment: String(c.COMMENT ?? ""),
    }))

    if (columnList.length === 0) {
      return Response.json({ suggestions: [], message: "No columns found in the specified schema" })
    }

    // Build a compact representation for the LLM
    const columnSummary = columnList.map(c =>
      `${c.table}.${c.column} (${c.type})${c.comment ? ` -- ${c.comment}` : ""}`
    ).join("\n")

    const systemPrompt = `You are a data catalog assistant. Given a business glossary term and its definition, identify which database columns are semantically related to this term.

Return ONLY a valid JSON array of objects. Each object must have:
- "table": string (table name)
- "column": string (column name)  
- "confidence": "high" | "medium" | "low"
- "reason": string (brief explanation of why this column matches, 5-15 words)

Rules:
- "high" confidence: column name or comment directly matches the term concept
- "medium" confidence: column is clearly related but not a direct match
- "low" confidence: column might be related based on context
- Return at most 10 suggestions, prioritizing high confidence
- Only suggest columns that genuinely relate to the business concept
- Do NOT include JSON markdown fences, just the raw array`

    const userContent = `Business Term: "${term}"
Definition: "${definition}"

Available columns in ${db}.${sch}:
${columnSummary}`

    const messagesJson = JSON.stringify([
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent.slice(0, 28000) },
    ]).replace(/'/g, "\\'")

    const rows = await querySnowflake(
      `SELECT SNOWFLAKE.CORTEX.COMPLETE('${CORTEX_MODEL}', PARSE_JSON('${messagesJson}')) AS RESP`,
      {}
    )

    const raw = String((rows as Record<string, unknown>[])[0]?.RESP ?? "[]")

    // Parse LLM response
    let suggestions: Array<{ table: string; column: string; confidence: string; reason: string }> = []
    try {
      const outer = JSON.parse(raw)
      const text = typeof outer === "string" ? outer
        : outer?.choices?.[0]?.messages ?? outer?.choices?.[0]?.message?.content ?? outer?.content ?? raw

      const jsonMatch = String(text).match(/\[[\s\S]*\]/)
      const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : []

      suggestions = (Array.isArray(parsed) ? parsed : []).map((s: Record<string, unknown>) => ({
        table: String(s.table ?? ""),
        column: String(s.column ?? ""),
        confidence: ["high", "medium", "low"].includes(String(s.confidence ?? "")) ? String(s.confidence) : "low",
        reason: String(s.reason ?? ""),
      })).filter(s => s.table && s.column)
    } catch {
      const jsonMatch = raw.match(/\[[\s\S]*\]/)
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0])
          suggestions = (Array.isArray(parsed) ? parsed : []).map((s: Record<string, unknown>) => ({
            table: String(s.table ?? ""),
            column: String(s.column ?? ""),
            confidence: String(s.confidence ?? "low"),
            reason: String(s.reason ?? ""),
          })).filter(s => s.table && s.column)
        } catch { /* empty suggestions */ }
      }
    }

    return Response.json({ suggestions, database: db, schema: sch })
  } catch (e) {
    console.error(new Date().toISOString(), "[POST /api/glossary/suggest-links]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
