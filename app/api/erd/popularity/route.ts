import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

/**
 * Why this endpoint exists (not duplicating existing metadata):
 * INFORMATION_SCHEMA has no usage/popularity data. ACCESS_HISTORY lives in
 * SNOWFLAKE.ACCOUNT_USAGE and requires aggregation queries that are too heavy
 * to run on every page load. This endpoint computes:
 *   1. Per-table query count + distinct users (popularity ranking)
 *   2. Frequently co-queried table pairs (popular joins)
 * Both derived from ACCESS_HISTORY.BASE_OBJECTS_ACCESSED — the most accurate
 * method for tracking actual table reads (not just query text mentions).
 */

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const db = searchParams.get("db") ?? ""
  const schema = searchParams.get("schema") ?? ""
  const days = parseInt(searchParams.get("days") ?? "30", 10)

  if (!db || !schema) {
    return Response.json({ error: "db and schema required" }, { status: 400 })
  }

  try {
    const [popularity, popularJoins] = await Promise.all([
      querySnowflake(`
        SELECT
          SPLIT_PART(f.value:objectName::STRING, '.', 3) AS TABLE_NAME,
          COUNT(DISTINCT ah.QUERY_ID) AS QUERY_COUNT,
          COUNT(DISTINCT ah.USER_NAME) AS DISTINCT_USERS,
          MAX(ah.QUERY_START_TIME) AS LAST_ACCESSED
        FROM SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY ah,
             LATERAL FLATTEN(BASE_OBJECTS_ACCESSED) f
        WHERE f.value:objectDomain::STRING IN ('Table', 'View')
          AND f.value:objectName::STRING ILIKE '${db}.${schema}.%'
          AND ah.QUERY_START_TIME >= DATEADD('day', -${days}, CURRENT_TIMESTAMP())
        GROUP BY 1
        ORDER BY QUERY_COUNT DESC
      `).catch(() => []),

      querySnowflake(`
        WITH query_tables AS (
          SELECT
            ah.QUERY_ID,
            SPLIT_PART(f.value:objectName::STRING, '.', 3) AS TABLE_NAME
          FROM SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY ah,
               LATERAL FLATTEN(BASE_OBJECTS_ACCESSED) f
          WHERE f.value:objectDomain::STRING IN ('Table', 'View')
            AND f.value:objectName::STRING ILIKE '${db}.${schema}.%'
            AND ah.QUERY_START_TIME >= DATEADD('day', -${days}, CURRENT_TIMESTAMP())
        ),
        pairs AS (
          SELECT
            a.TABLE_NAME AS TABLE_A,
            b.TABLE_NAME AS TABLE_B,
            COUNT(DISTINCT a.QUERY_ID) AS CO_QUERY_COUNT
          FROM query_tables a
          JOIN query_tables b
            ON a.QUERY_ID = b.QUERY_ID AND a.TABLE_NAME < b.TABLE_NAME
          GROUP BY 1, 2
          HAVING CO_QUERY_COUNT >= 2
        )
        SELECT TABLE_A, TABLE_B, CO_QUERY_COUNT
        FROM pairs
        ORDER BY CO_QUERY_COUNT DESC
        LIMIT 30
      `).catch(() => []),
    ])

    return Response.json({
      popularity: (popularity as Record<string, unknown>[]).map(r => ({
        table: String(r.TABLE_NAME ?? ""),
        queryCount: Number(r.QUERY_COUNT ?? 0),
        distinctUsers: Number(r.DISTINCT_USERS ?? 0),
        lastAccessed: r.LAST_ACCESSED ? String(r.LAST_ACCESSED) : null,
      })),
      popularJoins: (popularJoins as Record<string, unknown>[]).map(r => ({
        tableA: String(r.TABLE_A ?? ""),
        tableB: String(r.TABLE_B ?? ""),
        coQueryCount: Number(r.CO_QUERY_COUNT ?? 0),
      })),
    })
  } catch (e) {
    console.error("[/api/erd/popularity]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
