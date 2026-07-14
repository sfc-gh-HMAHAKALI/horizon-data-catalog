import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { action, privilege, objectType, objectName, roleName } = body

    if (!action || !privilege || !objectType || !objectName || !roleName) {
      return Response.json({ error: "Missing required fields: action, privilege, objectType, objectName, roleName" }, { status: 400 })
    }

    const validActions = ["GRANT", "REVOKE"]
    if (!validActions.includes(action.toUpperCase())) {
      return Response.json({ error: "action must be GRANT or REVOKE" }, { status: 400 })
    }

    const validTypes = ["TABLE", "VIEW", "DATABASE", "SCHEMA", "WAREHOUSE", "SERVICE", "STAGE", "ROLE"]
    if (!validTypes.includes(objectType.toUpperCase())) {
      return Response.json({ error: `Invalid objectType. Must be one of: ${validTypes.join(", ")}` }, { status: 400 })
    }

    const sql = action.toUpperCase() === "GRANT"
      ? `GRANT ${privilege.toUpperCase()} ON ${objectType.toUpperCase()} ${objectName} TO ROLE "${roleName.replace(/"/g, '""')}"`
      : `REVOKE ${privilege.toUpperCase()} ON ${objectType.toUpperCase()} ${objectName} FROM ROLE "${roleName.replace(/"/g, '""')}"`

    await querySnowflake(sql, {})

    return Response.json({ success: true, sql, message: `${action.toUpperCase()} executed successfully` })
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed"
    console.error(new Date().toISOString(), "[/api/rbac/grant]", msg)
    if (msg.includes("Insufficient privileges") || msg.includes("Access control")) {
      return Response.json({ error: "Insufficient privileges. Your current role cannot execute this grant. Use the Snowflake UI or ask an ACCOUNTADMIN.", sql: "" }, { status: 403 })
    }
    return Response.json({ error: msg }, { status: 500 })
  }
}
