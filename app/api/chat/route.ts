import { querySnowflake } from "@/lib/snowflake"
import { CORTEX_MODEL, CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  try {
    const { messages, botType = "aurora" } = await req.json()
    if (!messages || !Array.isArray(messages)) {
      return Response.json({ error: "messages array required" }, { status: 400 })
    }

    // Bot-specific system prompts
    const botPrompts: Record<string, string> = {
      aurora: `You are Aurora, the Discovery Bot for the Horizon Data Catalog built on Snowflake. You help users find tables, understand schemas, explain column meanings, and suggest joins between tables. You're friendly, concise, and always provide SQL examples when helpful. Focus on data discovery and understanding.`,
      frost: `You are Frost, the Governance Bot for the Horizon Data Catalog built on Snowflake. You specialize in access control, RBAC, masking policies, and compliance. When asked about access, generate exact GRANT/REVOKE SQL. Explain who has access to what and why. Always recommend the principle of least privilege.`,
      drift: `You are Drift, the Data Quality Bot for the Horizon Data Catalog built on Snowflake. You help users understand data quality metrics, create DMF (Data Metric Function) rules, diagnose data anomalies, and suggest remediation steps. Provide SQL for creating quality checks when asked.`,
    }

    let context = (botPrompts[botType] ?? botPrompts.aurora) + "\n\n"

    try {
      const [assets, glossary, domains] = await Promise.all([
        querySnowflake(
          `SELECT TABLE_NAME, DB, SCHEMA_NAME, OWNER_EMAIL, CERTIFIED, NOTES
           FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS
           ORDER BY TABLE_NAME LIMIT 80`,
          {}
        ).catch(() => []),
        querySnowflake(
          `SELECT TERM, DEFINITION FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
           WHERE STATUS='PUBLISHED' ORDER BY TERM LIMIT 40`,
          {}
        ).catch(() => []),
        querySnowflake(
          `SELECT NAME, SAILPOINT_ROLE, OWNER_EMAIL FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS
           ORDER BY SORT_ORDER LIMIT 20`,
          {}
        ).catch(() => []),
      ])

      context += "== REGISTERED ASSETS ==\n"
      for (const t of assets as Record<string, unknown>[]) {
        const notes = String(t.NOTES ?? "").trim()
        context += `${t.DB}.${t.SCHEMA_NAME}.${t.TABLE_NAME} | owner=${t.OWNER_EMAIL ?? "none"} | certified=${t.CERTIFIED}${notes ? ` | ${notes.slice(0, 50)}` : ""}\n`
      }

      if ((glossary as unknown[]).length > 0) {
        context += "\n== GLOSSARY TERMS ==\n"
        for (const g of glossary as Record<string, unknown>[]) {
          context += `${g.TERM}: ${String(g.DEFINITION ?? "").slice(0, 100)}\n`
        }
      }

      if ((domains as unknown[]).length > 0) {
        context += "\n== DOMAINS ==\n"
        for (const d of domains as Record<string, unknown>[]) {
          context += `${d.NAME} | Owner: ${d.OWNER_EMAIL ?? "none"}\n`
        }
      }

      context += `\n== APP PAGES ==\n`
      context += `/ = Overview | /discovery = Browse Assets | /erd = ERD Graph | /lineage = Lineage\n`
      context += `/glossary = Business Glossary | /rbac = RBAC Explorer | /roles = Role Explorer\n`
      context += `/governance = Governance Dashboard | /manage = Manage Catalog\n`
      context += `\nAnswer concisely. Use Snowflake SQL syntax. When uncertain, say so.`
    } catch { /* proceed with minimal context */ }

    const apiMessages = [
      { role: "system", content: context },
      ...messages.slice(-10),
    ]
    const messagesJson = JSON.stringify(apiMessages)
    const result = await querySnowflake(
      `SELECT SNOWFLAKE.CORTEX.COMPLETE('${CORTEX_MODEL}', PARSE_JSON($$${messagesJson}$$), {}) AS RESP`,
      {}
    )

    const raw = (result as Record<string, unknown>[])[0]?.RESP
    let text = ""
    if (typeof raw === "string") text = raw
    else if (raw && typeof raw === "object") {
      const choices = (raw as Record<string, unknown>).choices
      if (Array.isArray(choices) && choices[0]) {
        const msg = (choices[0] as Record<string, unknown>).message ?? (choices[0] as Record<string, unknown>).messages
        text = typeof msg === "string" ? msg : String((msg as Record<string, unknown>)?.content ?? "")
      }
    }

    return Response.json({ response: text.trim() })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/chat]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
