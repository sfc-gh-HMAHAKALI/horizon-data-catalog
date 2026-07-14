import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const db     = searchParams.get("db") ?? ""
  const schema = searchParams.get("schema") ?? ""

  try {
    const [extNodes, extEdges, internal] = await Promise.all([
      // External lineage is always account-wide
      querySnowflake(
        `SELECT NODE_ID, SYSTEM_NAME, NODE_TYPE, NAMESPACE, FQN, DESCRIPTION,
                MAPS_TO_SNOWFLAKE_DB, MAPS_TO_SNOWFLAKE_SCHEMA, MAPS_TO_SNOWFLAKE_TABLE
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_OPENLINEAGE_NODES
         ORDER BY SYSTEM_NAME, FQN`,
        {}
      ).catch(() => []),

      querySnowflake(
        `SELECT e.EDGE_ID,
                s.SYSTEM_NAME AS SOURCE_SYSTEM, s.NODE_TYPE AS SOURCE_TYPE, s.FQN AS SOURCE_FQN, s.NODE_ID AS SOURCE_ID,
                t.SYSTEM_NAME AS TARGET_SYSTEM, t.NODE_TYPE AS TARGET_TYPE, t.FQN AS TARGET_FQN, t.NODE_ID AS TARGET_ID,
                t.MAPS_TO_SNOWFLAKE_TABLE,
                e.TRANSFORMATION
         FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_OPENLINEAGE_EDGES e
         JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_OPENLINEAGE_NODES s ON e.SOURCE_NODE_ID=s.NODE_ID
         JOIN ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_OPENLINEAGE_NODES t ON e.TARGET_NODE_ID=t.NODE_ID`,
        {}
      ).catch(() => []),

      // Internal deps only when db/schema provided
      (db && schema) ? querySnowflake(
        `SELECT REFERENCING_OBJECT_NAME, REFERENCING_OBJECT_DOMAIN,
                REFERENCED_OBJECT_NAME, REFERENCED_OBJECT_DOMAIN,
                REFERENCED_DATABASE, REFERENCED_SCHEMA, DEPENDENCY_TYPE
         FROM SNOWFLAKE.ACCOUNT_USAGE.OBJECT_DEPENDENCIES
         WHERE (REFERENCING_DATABASE='${db}' AND REFERENCING_SCHEMA='${schema}')
            OR (REFERENCED_DATABASE='${db}' AND REFERENCED_SCHEMA='${schema}')`,
        {}
      ).catch(() => []) : Promise.resolve([]),
    ])

    return Response.json({
      edges: (internal as Record<string,unknown>[]).map((r) => ({
        source:      String(r.REFERENCING_OBJECT_NAME ?? ""),
        sourceDomain:String(r.REFERENCING_OBJECT_DOMAIN ?? ""),
        target:      String(r.REFERENCED_OBJECT_NAME ?? ""),
        targetDomain:String(r.REFERENCED_OBJECT_DOMAIN ?? ""),
        targetDb:    String(r.REFERENCED_DATABASE ?? ""),
        targetSchema:String(r.REFERENCED_SCHEMA ?? ""),
        depType:     String(r.DEPENDENCY_TYPE ?? ""),
      })),
      externalNodes: (extNodes as Record<string,unknown>[]).map((n) => ({
        id:          String(n.NODE_ID ?? ""),
        systemName:  String(n.SYSTEM_NAME ?? ""),
        nodeType:    String(n.NODE_TYPE ?? ""),
        namespace:   String(n.NAMESPACE ?? ""),
        fqn:         String(n.FQN ?? ""),
        description: String(n.DESCRIPTION ?? ""),
        mapsToDb:    String(n.MAPS_TO_SNOWFLAKE_DB ?? ""),
        mapsToSchema:String(n.MAPS_TO_SNOWFLAKE_SCHEMA ?? ""),
        mapsToTable: String(n.MAPS_TO_SNOWFLAKE_TABLE ?? ""),
      })),
      externalEdges: (extEdges as Record<string,unknown>[]).map((e) => ({
        edgeId:       String(e.EDGE_ID ?? ""),
        sourceSystem: String(e.SOURCE_SYSTEM ?? ""),
        sourceType:   String(e.SOURCE_TYPE ?? ""),
        sourceFqn:    String(e.SOURCE_FQN ?? ""),
        sourceId:     String(e.SOURCE_ID ?? ""),
        targetSystem: String(e.TARGET_SYSTEM ?? ""),
        targetType:   String(e.TARGET_TYPE ?? ""),
        targetFqn:    String(e.TARGET_FQN ?? ""),
        targetId:     String(e.TARGET_ID ?? ""),
        mapsToTable:  String(e.MAPS_TO_SNOWFLAKE_TABLE ?? ""),
        transformation:String(e.TRANSFORMATION ?? ""),
      })),
    })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/lineage]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
