import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME, CORTEX_MODEL } from "@/lib/constants"
export const dynamic = "force-dynamic"

/**
 * POST /api/glossary/import
 * 
 * Two modes:
 * - mode=parse: Send file content, get back parsed terms preview (via Cortex LLM)
 * - mode=confirm: Send confirmed terms array, bulk INSERT into CATALOG_GLOSSARY_TERMS
 */
export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { mode, content, terms, domainId } = body

    if (mode === "parse") {
      return await parseImport(content)
    } else if (mode === "confirm") {
      return await confirmImport(terms, domainId)
    }

    return Response.json({ error: "mode must be 'parse' or 'confirm'" }, { status: 400 })
  } catch (e) {
    console.error(new Date().toISOString(), "[POST /api/glossary/import]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

async function parseImport(content: string) {
  if (!content || content.trim().length === 0) {
    return Response.json({ error: "No content provided" }, { status: 400 })
  }

  // Truncate to ~28K chars to fit Cortex context window
  const truncated = content.slice(0, 28000)

  const systemPrompt = `You are a data glossary parser. Extract business glossary terms from the provided content.
The content may be CSV, JSON, JSON-LD (data.world export), TSV, markdown, plain text, or any other format.

Return ONLY a valid JSON array of objects. Each object must have:
- "term": string (the business term name, title case)
- "definition": string (clear business definition, 1-3 sentences)
- "domain": string or null (detected category like "Clinical", "Finance", "Sales", "Product", "Engineering", etc.)
- "owner": string or null (email or name if detectable)

Rules:
- If a row has no clear definition, synthesize one from context or set to "Definition pending review."
- Deduplicate terms (keep the most complete version)
- Normalize term names to title case
- Do NOT include JSON markdown fences, just the raw array
- Maximum 100 terms per batch`

  const messagesJson = JSON.stringify([
    { role: "system", content: systemPrompt },
    { role: "user", content: truncated },
  ])

  // Use $$ dollar-quoting with TO_VARIANT to avoid escaping issues
  const rows = await querySnowflake(
    `SELECT SNOWFLAKE.CORTEX.COMPLETE('${CORTEX_MODEL}', PARSE_JSON($$${messagesJson}$$), {}) AS RESP`,
    {}
  )

  const raw = String((rows as Record<string, unknown>[])[0]?.RESP ?? "[]")

  // Parse the LLM response — handle both raw JSON and structured response
  let parsed: unknown
  try {
    const outer = JSON.parse(raw)
    // Cortex may return { choices: [{ messages: content }] } or raw string
    const text = typeof outer === "string" ? outer
      : outer?.choices?.[0]?.messages ?? outer?.choices?.[0]?.message?.content ?? outer?.content ?? raw

    // Extract JSON array from the text (handle markdown fences)
    const jsonMatch = String(text).match(/\[[\s\S]*\]/)
    parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : []
  } catch {
    // Try direct parse of raw
    const jsonMatch = raw.match(/\[[\s\S]*\]/)
    parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : []
  }

  const terms = (Array.isArray(parsed) ? parsed : []).map((t: Record<string, unknown>) => ({
    term: String(t.term ?? "").trim(),
    definition: String(t.definition ?? "").trim(),
    domain: t.domain ? String(t.domain).trim() : null,
    owner: t.owner ? String(t.owner).trim() : null,
  })).filter(t => t.term && t.definition)

  return Response.json({ terms, count: terms.length, truncated: content.length > 28000 })
}

async function confirmImport(terms: Array<{ term: string; definition: string; domain?: string; owner?: string }>, domainId?: string) {
  if (!Array.isArray(terms) || terms.length === 0) {
    return Response.json({ error: "No terms to import" }, { status: 400 })
  }

  const esc = (v: unknown) => v == null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`

  // Batch insert — construct a multi-row INSERT using SELECT ... UNION ALL
  const valueRows = terms.map(t => {
    return `SELECT UUID_STRING() AS TID, ${esc(t.term)} AS TERM, ${esc(t.definition)} AS DEF, ${esc(domainId || null)} AS DID, ${esc(t.owner || null)} AS OWN`
  })

  // Process in batches of 20 to avoid SQL length limits
  const batchSize = 20
  let inserted = 0

  for (let i = 0; i < valueRows.length; i += batchSize) {
    const batch = valueRows.slice(i, i + batchSize)
    const sql = `INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
      (TERM_ID, TERM, DEFINITION, DOMAIN_ID, OWNER_EMAIL, STATUS, CREATED_AT, UPDATED_AT)
    SELECT TID, TERM, DEF, DID, OWN, 'DRAFT', CURRENT_TIMESTAMP(), CURRENT_TIMESTAMP()
    FROM (${batch.join(" UNION ALL ")})`

    await querySnowflake(sql, {})
    inserted += batch.length
  }

  return Response.json({ success: true, inserted })
}
