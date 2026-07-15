import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const rows = await querySnowflake(
      `SELECT REQUEST_ID, REQUESTER_EMAIL, TARGET_OBJECT, REQUESTED_ROLE, PRIVILEGE,
              REASON, STATUS, APPROVER_EMAIL, APPROVAL_NOTE, CREATED_AT, RESOLVED_AT
       FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ACCESS_REQUESTS
       ORDER BY CASE STATUS WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, CREATED_AT DESC
       LIMIT 100`,
      {}
    )
    const requests = (rows as Record<string,unknown>[]).map(r => ({
      requestId: String(r.REQUEST_ID ?? ""),
      requester: String(r.REQUESTER_EMAIL ?? ""),
      targetObject: String(r.TARGET_OBJECT ?? ""),
      requestedRole: String(r.REQUESTED_ROLE ?? ""),
      privilege: String(r.PRIVILEGE ?? "SELECT"),
      reason: String(r.REASON ?? ""),
      status: String(r.STATUS ?? "PENDING"),
      approver: String(r.APPROVER_EMAIL ?? ""),
      approvalNote: String(r.APPROVAL_NOTE ?? ""),
      createdAt: String(r.CREATED_AT ?? ""),
      resolvedAt: String(r.RESOLVED_AT ?? ""),
    }))
    return Response.json({ requests })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { requester, targetObject, requestedRole, privilege = "SELECT", reason } = body
    if (!requester || !targetObject) return Response.json({ error: "requester and targetObject required" }, { status: 400 })
    const esc = (v: unknown) => v == null ? "NULL" : `'${String(v).replace(/'/g,"''")}'`
    await querySnowflake(
      `INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ACCESS_REQUESTS
         (REQUESTER_EMAIL, TARGET_OBJECT, REQUESTED_ROLE, PRIVILEGE, REASON)
       VALUES (${esc(requester)}, ${esc(targetObject)}, ${esc(requestedRole)}, ${esc(privilege)}, ${esc(reason)})`,
      {}
    )
    return Response.json({ success: true })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const { requestId, action, approver, note } = body
    if (!requestId || !action) return Response.json({ error: "requestId and action required" }, { status: 400 })
    const status = action === "approve" ? "APPROVED" : "REJECTED"
    const esc = (v: unknown) => v == null ? "NULL" : `'${String(v).replace(/'/g,"''")}'`
    await querySnowflake(
      `UPDATE ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ACCESS_REQUESTS
       SET STATUS = '${status}', APPROVER_EMAIL = ${esc(approver)}, APPROVAL_NOTE = ${esc(note)}, RESOLVED_AT = CURRENT_TIMESTAMP()
       WHERE REQUEST_ID = ${esc(requestId)}`,
      {}
    )
    await querySnowflake(
      `INSERT INTO ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ACTIVITY_LOG (ACTION, ACTOR_EMAIL, TARGET_OBJECT, DETAILS)
       SELECT '${status}', ${esc(approver)}, TARGET_OBJECT, PARSE_JSON('{"request_id":"${requestId}","note":${esc(note)}}')
       FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ACCESS_REQUESTS WHERE REQUEST_ID = ${esc(requestId)}`,
      {}
    )
    return Response.json({ success: true, status })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
