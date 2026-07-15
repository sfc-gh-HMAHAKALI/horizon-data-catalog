import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    // Combine activity from multiple sources
    const [logs, recentComments, recentRequests] = await Promise.all([
      querySnowflake(
        `SELECT ACTION, ACTOR_EMAIL, TARGET_OBJECT, CREATED_AT
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ACTIVITY_LOG
         ORDER BY CREATED_AT DESC LIMIT 20`,
        {}
      ).catch(() => []),
      querySnowflake(
        `SELECT 'COMMENT' AS ACTION, AUTHOR_EMAIL AS ACTOR_EMAIL, ASSET_FQN AS TARGET_OBJECT, CREATED_AT
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_COMMENTS
         ORDER BY CREATED_AT DESC LIMIT 10`,
        {}
      ).catch(() => []),
      querySnowflake(
        `SELECT CASE STATUS WHEN 'APPROVED' THEN 'ACCESS_GRANTED' WHEN 'REJECTED' THEN 'ACCESS_DENIED' ELSE 'ACCESS_REQUESTED' END AS ACTION,
                COALESCE(APPROVER_EMAIL, REQUESTER_EMAIL) AS ACTOR_EMAIL,
                TARGET_OBJECT,
                COALESCE(RESOLVED_AT, CREATED_AT) AS CREATED_AT
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ACCESS_REQUESTS
         ORDER BY CREATED_AT DESC LIMIT 10`,
        {}
      ).catch(() => []),
    ])

    const all = [...(logs as Record<string,unknown>[]), ...(recentComments as Record<string,unknown>[]), ...(recentRequests as Record<string,unknown>[])]
      .map(r => ({
        action: String(r.ACTION ?? ""),
        actor: String(r.ACTOR_EMAIL ?? ""),
        target: String(r.TARGET_OBJECT ?? ""),
        time: String(r.CREATED_AT ?? ""),
      }))
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 30)

    return Response.json({ activity: all })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
