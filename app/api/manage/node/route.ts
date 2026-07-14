import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { systemName, nodeType, namespace, fqn, description, mapsToTable } = body

    if (!systemName || !fqn) {
      return Response.json({ error: "systemName and fqn are required" }, { status: 400 })
    }

    const id = `${systemName.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}`
    await querySnowflake(
      `INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_OPENLINEAGE_NODES
       (NODE_ID, SYSTEM_NAME, NODE_TYPE, NAMESPACE, FQN, DESCRIPTION, MAPS_TO_SNOWFLAKE_TABLE)
       SELECT '${id.replace(/'/g, "''")}',
              '${String(systemName).replace(/'/g, "''")}',
              '${String(nodeType ?? "SOURCE").replace(/'/g, "''")}',
              '${String(namespace ?? "").replace(/'/g, "''")}',
              '${String(fqn).replace(/'/g, "''")}',
              '${String(description ?? "").replace(/'/g, "''")}',
              ${mapsToTable ? `'${String(mapsToTable).replace(/'/g, "''")}'` : "NULL"}`,
      {}
    )

    return Response.json({ success: true, nodeId: id })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/manage/node]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
