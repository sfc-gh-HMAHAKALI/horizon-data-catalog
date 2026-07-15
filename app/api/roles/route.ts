import { querySnowflake } from "@/lib/snowflake"
import { cached } from "@/lib/cache"
import { CATALOG_DB, CATALOG_SCHEMA_NAME, SAILPOINT_BASE_URL } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const mode   = searchParams.get("mode") ?? "table"
  const table  = searchParams.get("table") ?? ""
  const db     = searchParams.get("db") ?? ""
  const schema = searchParams.get("schema") ?? ""
  const role   = searchParams.get("role") ?? ""
  const spBase = searchParams.get("sailpoint") ?? SAILPOINT_BASE_URL

  const buildSpUrl = (roleName: string) =>
    spBase ? `${spBase.replace(/\/$/, "")}/accessRequest?role=${encodeURIComponent(roleName)}` : ""

  try {
    // Role hierarchy: full privilege tree grouped by DB > Schema > Object
    if (mode === "role_hierarchy" && role) {
      // Use SHOW GRANTS TO ROLE for real-time complete data (cached 60s)
      const grantsRaw = await cached(
        `grants:role:${role}`,
        () => querySnowflake(`SHOW GRANTS TO ROLE "${role.replace(/"/g, '""')}"`, {}).catch(() => [])
      )

      const tree: Record<string, Record<string, { name: string; type: string; privilege: string }[]>> = {}
      const totalDbs = new Set<string>()
      let totalTables = 0, totalApps = 0
      const inheritedRoles: string[] = []
      const warehouses: { name: string; privilege: string }[] = []

      for (const r of grantsRaw as Record<string, unknown>[]) {
        const grantedOn = String(r.granted_on ?? "").toUpperCase()
        const privilege = String(r.privilege ?? "")
        const fullName = String(r.name ?? "")

        if (grantedOn === "ROLE") {
          inheritedRoles.push(fullName)
          continue
        }
        if (grantedOn === "WAREHOUSE") {
          warehouses.push({ name: fullName, privilege })
          continue
        }
        if (grantedOn === "ACCOUNT") continue
        if (grantedOn === "APPLICATION") { totalApps++; continue }

        // Parse fully qualified name: DB.SCHEMA.OBJECT or DB.SCHEMA or DB
        const parts = fullName.split(".")
        let dbName = "", schemaName = "", objName = ""

        if (grantedOn === "DATABASE") {
          dbName = parts[0] ?? fullName
          totalDbs.add(dbName)
          continue
        } else if (grantedOn === "SCHEMA") {
          dbName = parts[0] ?? ""
          schemaName = parts[1] ?? fullName
          totalDbs.add(dbName)
          if (!tree[dbName]) tree[dbName] = {}
          if (!tree[dbName][schemaName]) tree[dbName][schemaName] = []
          continue
        } else {
          // TABLE, VIEW, FUNCTION, PROCEDURE, MATERIALIZED_VIEW, etc.
          dbName = parts[0] ?? ""
          schemaName = parts[1] ?? ""
          objName = parts.slice(2).join(".") || fullName
          if (grantedOn === "TABLE" || grantedOn === "VIEW" || grantedOn === "MATERIALIZED_VIEW") totalTables++
        }

        if (dbName) totalDbs.add(dbName)
        if (!dbName) dbName = "(other)"
        if (!schemaName) schemaName = "(default)"

        if (!tree[dbName]) tree[dbName] = {}
        if (!tree[dbName][schemaName]) tree[dbName][schemaName] = []
        tree[dbName][schemaName].push({ name: objName, type: grantedOn, privilege })
      }

      return Response.json({
        tree,
        inheritedRoles,
        warehouses,
        summary: {
          databases: totalDbs.size,
          tables: totalTables,
          apps: totalApps,
          inheritedRoles: inheritedRoles.length,
          warehouses: warehouses.length,
        },
      })
    }

    // Onboard simulator: what would a user get with this role?
    if (mode === "onboard_sim" && role) {
      const grantsRaw = await cached(
        `grants:role:${role}`,
        () => querySnowflake(`SHOW GRANTS TO ROLE "${role.replace(/"/g, '""')}"`, {}).catch(() => [])
      )

      const databases = new Set<string>()
      const schemas = new Set<string>()
      let tableCount = 0
      const tableNames: string[] = []

      for (const r of grantsRaw as Record<string, unknown>[]) {
        const grantedOn = String(r.granted_on ?? "").toUpperCase()
        const fullName = String(r.name ?? "")
        const parts = fullName.split(".")

        if (grantedOn === "DATABASE") {
          databases.add(parts[0] ?? fullName)
        } else if (grantedOn === "SCHEMA") {
          if (parts[0]) databases.add(parts[0])
          schemas.add(fullName)
        } else if (grantedOn === "TABLE" || grantedOn === "VIEW" || grantedOn === "MATERIALIZED_VIEW") {
          tableCount++
          if (parts[0]) databases.add(parts[0])
          if (parts[0] && parts[1]) schemas.add(`${parts[0]}.${parts[1]}`)
          tableNames.push(fullName)
        }
      }

      // Check sensitivity from catalog
      let sensitiveObjects: { table: string; db: string; schema: string; sensitivity: string }[] = []
      if (tableNames.length > 0) {
        const shortNames = tableNames.map(t => t.split(".").pop() ?? t)
        const inList = shortNames.slice(0, 50).map(n => `'${n.replace(/'/g, "''")}'`).join(",")
        const sensitiveRaw = await querySnowflake(
          `SELECT TABLE_NAME, DB, SCHEMA_NAME,
                  CASE WHEN NOTES ILIKE '%PHI%' OR NOTES ILIKE '%PII%' THEN 'HIGH'
                       WHEN NOTES ILIKE '%sensitive%' THEN 'MEDIUM' ELSE 'LOW' END AS SENSITIVITY
           FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_ASSET_OWNERS
           WHERE TABLE_NAME IN (${inList})`, {}
        ).catch(() => [])

        sensitiveObjects = (sensitiveRaw as Record<string, unknown>[])
          .filter(r => String(r.SENSITIVITY) !== "LOW")
          .map(r => ({
            table: String(r.TABLE_NAME ?? ""),
            db: String(r.DB ?? ""),
            schema: String(r.SCHEMA_NAME ?? ""),
            sensitivity: String(r.SENSITIVITY ?? ""),
          }))
      }

      return Response.json({
        databases: [...databases],
        schemaCount: schemas.size,
        tableCount,
        sensitiveObjects,
      })
    }

    // Object tree: list databases, or schemas in a DB, or tables in a schema with their grants
    if (mode === "object_tree") {
      if (!db) {
        const rows = await cached(
          "all_databases",
          () => querySnowflake("SHOW DATABASES", {}).catch(() => []),
          120_000
        )
        const dbs = (rows as Record<string, unknown>[])
          .map(r => String(r.name ?? ""))
          .filter(n => !n.startsWith("SNOWFLAKE") && n !== "")
          .sort()
        return Response.json({ databases: dbs })
      }
      if (db && !schema) {
        const rows = await querySnowflake(`SHOW SCHEMAS IN DATABASE "${db}"`, {}).catch(() => [])
        const schemas = (rows as Record<string, unknown>[])
          .map(r => String(r.name ?? ""))
          .filter(n => n !== "INFORMATION_SCHEMA" && n !== "")
          .sort()
        return Response.json({ schemas })
      }
      if (db && schema) {
        const [tablesRaw, grantsRaw] = await Promise.all([
          querySnowflake(`SHOW TABLES IN SCHEMA "${db}"."${schema}"`, {}).catch(() => []),
          querySnowflake(
            `SELECT NAME, GRANTEE_NAME, PRIVILEGE
             FROM SNOWFLAKE.ACCOUNT_USAGE.GRANTS_TO_ROLES
             WHERE TABLE_CATALOG='${db}' AND TABLE_SCHEMA='${schema}'
               AND GRANTED_ON IN ('TABLE','VIEW') AND DELETED_ON IS NULL
             ORDER BY NAME, GRANTEE_NAME`, {}
          ).catch(() => []),
        ])

        const tables = (tablesRaw as Record<string, unknown>[]).map(r => String(r.name ?? ""))
        const grantMap: Record<string, { role: string; privilege: string }[]> = {}
        for (const r of grantsRaw as Record<string, unknown>[]) {
          const t = String(r.NAME ?? "")
          if (!grantMap[t]) grantMap[t] = []
          grantMap[t].push({ role: String(r.GRANTEE_NAME ?? ""), privilege: String(r.PRIVILEGE ?? "") })
        }

        return Response.json({
          tables: tables.map(t => ({ name: t, grants: grantMap[t] ?? [] }))
        })
      }
    }

    // Legacy modes
    if (mode === "table" && table) {
      const rows = await querySnowflake(
        `SELECT GRANTEE_NAME AS ROLE_NAME, PRIVILEGE, GRANT_OPTION, GRANTED_BY, CREATED_ON AS GRANTED_ON_DATE
         FROM SNOWFLAKE.ACCOUNT_USAGE.GRANTS_TO_ROLES
         WHERE TABLE_CATALOG='${db}' AND TABLE_SCHEMA='${schema}' AND NAME='${table.replace(/'/g,"''")}'
           AND GRANTED_ON IN ('TABLE','VIEW') AND DELETED_ON IS NULL
         ORDER BY CASE PRIVILEGE WHEN 'SELECT' THEN 1 WHEN 'INSERT' THEN 2 ELSE 3 END, GRANTEE_NAME`, {}
      ).catch(async () => {
        return await querySnowflake(`SHOW GRANTS ON TABLE "${db}"."${schema}"."${table}"`, {}).catch(() => [])
      })

      const grants = (rows as Record<string,unknown>[]).map((r) => {
        const roleName = String(r.ROLE_NAME ?? r.GRANTEE_NAME ?? r.grantee_name ?? "")
        return {
          roleName, privilege: String(r.PRIVILEGE ?? r.privilege ?? ""),
          grantOption: Boolean(r.GRANT_OPTION ?? r.grant_option),
          grantedBy: String(r.GRANTED_BY ?? r.granted_by ?? ""),
          grantedOn: String(r.GRANTED_ON_DATE ?? r.created_on ?? ""),
          sailpointUrl: buildSpUrl(roleName),
        }
      })
      return Response.json({ grants })
    }

    if (mode === "role" && role) {
      // Use SHOW GRANTS TO ROLE for reliability (cached 60s)
      const rows = await cached(
        `grants:role:${role}`,
        () => querySnowflake(`SHOW GRANTS TO ROLE "${role.replace(/"/g, '""')}"`, {}).catch(() => [])
      )

      const tables = (rows as Record<string, unknown>[])
        .filter(r => {
          const on = String(r.granted_on ?? "").toUpperCase()
          return on === "TABLE" || on === "VIEW"
        })
        .map(r => {
          const fullName = String(r.name ?? "")
          const parts = fullName.split(".")
          return {
            db: parts[0] ?? "",
            schema: parts[1] ?? "",
            table: parts.slice(2).join(".") || fullName,
            privilege: String(r.privilege ?? ""),
          }
        })

      return Response.json({ tables })
    }

    if (mode === "domains") {
      const rows = await querySnowflake(
        `SELECT NAME, ICON, SAILPOINT_ROLE, OWNER_EMAIL FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS
         WHERE SAILPOINT_ROLE IS NOT NULL ORDER BY SORT_ORDER, NAME`, {}
      ).catch(() => [])
      return Response.json({
        domains: (rows as Record<string,unknown>[]).map((r) => ({
          name: String(r.NAME ?? ""), icon: String(r.ICON ?? "📁"),
          sailpointRole: String(r.SAILPOINT_ROLE ?? ""),
          ownerEmail: String(r.OWNER_EMAIL ?? ""),
          sailpointUrl: buildSpUrl(String(r.SAILPOINT_ROLE ?? "")),
        }))
      })
    }

    // Default: list all available roles
    const rows = await cached(
      "all_roles",
      () => querySnowflake("SHOW ROLES", {}).catch(() => []),
      120_000 // 2 min TTL for role list
    )
    const roles = (rows as Record<string,unknown>[])
      .map((r) => String(r.name ?? r.NAME ?? ""))
      .filter(Boolean).sort()
    return Response.json({ roles })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/roles]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
