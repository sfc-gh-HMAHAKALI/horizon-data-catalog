import { querySnowflake } from "@/lib/snowflake"
import { CORTEX_MODEL, CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  try {
    const { messages } = await req.json()
    if (!messages || !Array.isArray(messages)) {
      return Response.json({ error: "messages array required" }, { status: 400 })
    }

    // Build account-wide catalog context
    let context = `You are the Horizon Data Catalog AI assistant. You help users discover data, understand governance, and manage access.\n\n`
    context += `## CAPABILITIES\n`
    context += `- Answer questions about registered assets, glossary terms, domains, and ownership\n`
    context += `- Help with RBAC: explain who has access to what, suggest grants\n`
    context += `- Generate SQL for GRANT/REVOKE operations when asked\n`
    context += `- Navigate users to the right page in the app\n\n`
    context += `## RBAC ACTIONS\n`
    context += `When the user asks to grant or revoke access, respond with:\n`
    context += `1. The exact SQL command\n`
    context += `2. A note saying: "To execute this, use the RBAC Explorer page (Grant/Revoke button) or run this SQL in Snowsight."\n`
    context += `3. If you cannot determine the exact object or role, ask for clarification.\n\n`
    context += `## LIMITATIONS\n`
    context += `- You CANNOT execute GRANT/REVOKE directly from chat. Tell the user to use the RBAC Explorer UI or Snowsight.\n`
    context += `- You CANNOT modify glossary terms or asset metadata from chat. Direct users to the Glossary or Manage pages.\n`
    context += `- You CAN answer questions, explain access patterns, and generate SQL.\n\n`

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
        context += "\n== DOMAINS (with SailPoint roles) ==\n"
        for (const d of domains as Record<string, unknown>[]) {
          context += `${d.NAME} | SailPoint: ${d.SAILPOINT_ROLE ?? "none"} | Owner: ${d.OWNER_EMAIL ?? "none"}\n`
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
    const messagesJson = JSON.stringify(apiMessages).replace(/'/g, "\\'")
    const result = await querySnowflake(
      `SELECT SNOWFLAKE.CORTEX.COMPLETE('${CORTEX_MODEL}', PARSE_JSON('${messagesJson}')) AS RESP`,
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
