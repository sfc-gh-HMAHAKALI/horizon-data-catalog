import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const assetFqn = searchParams.get("asset") ?? ""
  try {
    const condition = assetFqn ? `WHERE ASSET_FQN = '${assetFqn.replace(/'/g,"''")}'` : ""
    const rows = await querySnowflake(
      `SELECT COMMENT_ID, ASSET_FQN, AUTHOR_EMAIL, BODY, PARENT_ID, CREATED_AT
       FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_COMMENTS
       ${condition}
       ORDER BY CREATED_AT DESC LIMIT 50`,
      {}
    )
    const comments = (rows as Record<string,unknown>[]).map(r => ({
      commentId: String(r.COMMENT_ID ?? ""),
      assetFqn: String(r.ASSET_FQN ?? ""),
      author: String(r.AUTHOR_EMAIL ?? ""),
      body: String(r.BODY ?? ""),
      parentId: String(r.PARENT_ID ?? ""),
      createdAt: String(r.CREATED_AT ?? ""),
    }))
    return Response.json({ comments })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { assetFqn, author, text, parentId } = body
    if (!assetFqn || !author || !text) return Response.json({ error: "assetFqn, author, text required" }, { status: 400 })
    const esc = (v: unknown) => v == null ? "NULL" : `'${String(v).replace(/'/g,"''")}'`
    await querySnowflake(
      `INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_COMMENTS
         (ASSET_FQN, AUTHOR_EMAIL, BODY, PARENT_ID)
       VALUES (${esc(assetFqn)}, ${esc(author)}, ${esc(text)}, ${esc(parentId)})`,
      {}
    )
    // Also log activity
    await querySnowflake(
      `INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ACTIVITY_LOG
         (ACTION, ACTOR_EMAIL, TARGET_OBJECT)
       VALUES ('COMMENT', ${esc(author)}, ${esc(assetFqn)})`,
      {}
    )
    return Response.json({ success: true })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
