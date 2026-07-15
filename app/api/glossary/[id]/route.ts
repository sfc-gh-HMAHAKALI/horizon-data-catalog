import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

// PATCH — workflow transitions and field updates
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const { action, reviewer, note, term, definition, domainId, ownerEmail, linkedTables, linkedColumns } = body

  const esc = (v: unknown) => v == null ? "NULL" : `'${String(v).replace(/'/g,"''")}'`

  try {
    if (action === "submit") {
      await querySnowflake(
        `UPDATE ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         SET STATUS='PENDING_APPROVAL', UPDATED_AT=CURRENT_TIMESTAMP()
         WHERE TERM_ID=${esc(id)} AND STATUS='DRAFT'`,
        {}
      )
    } else if (action === "approve") {
      await querySnowflake(
        `UPDATE ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         SET STATUS='PUBLISHED', REVIEWER=${esc(reviewer)}, REVIEW_NOTE=${esc(note)}, UPDATED_AT=CURRENT_TIMESTAMP()
         WHERE TERM_ID=${esc(id)} AND STATUS='PENDING_APPROVAL'`,
        {}
      )
    } else if (action === "reject") {
      await querySnowflake(
        `UPDATE ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         SET STATUS='DRAFT', REVIEWER=${esc(reviewer)}, REVIEW_NOTE=${esc(note)}, UPDATED_AT=CURRENT_TIMESTAMP()
         WHERE TERM_ID=${esc(id)} AND STATUS='PENDING_APPROVAL'`,
        {}
      )
    } else {
      // Generic field update
      const setParts: string[] = ["UPDATED_AT=CURRENT_TIMESTAMP()"]
      if (term !== undefined)       setParts.push(`TERM=${esc(term)}`)
      if (definition !== undefined) setParts.push(`DEFINITION=${esc(definition)}`)
      if (domainId !== undefined)   setParts.push(`DOMAIN_ID=${esc(domainId)}`)
      if (ownerEmail !== undefined) setParts.push(`OWNER_EMAIL=${esc(ownerEmail)}`)
      if (linkedTables !== undefined) {
        const j = JSON.stringify(linkedTables).replace(/'/g,"''")
        setParts.push(`LINKED_TABLES=PARSE_JSON('${j}')`)
      }
      if (linkedColumns !== undefined) {
        const j = JSON.stringify(linkedColumns).replace(/'/g,"''")
        setParts.push(`LINKED_COLUMNS=PARSE_JSON('${j}')`)
      }
      await querySnowflake(
        `UPDATE ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS
         SET ${setParts.join(",")}
         WHERE TERM_ID=${esc(id)}`,
        {}
      )
    }

    return Response.json({ ok: true })
  } catch (e) {
    console.error(new Date().toISOString(), "[PATCH /api/glossary/id]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    await querySnowflake(
      `DELETE FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_GLOSSARY_TERMS WHERE TERM_ID='${id.replace(/'/g,"''")}'`,
      {}
    )
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
