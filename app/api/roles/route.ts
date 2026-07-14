import { querySnowflake } from "@/lib/snowflake"
import { CATALOG_DB, CATALOG_SCHEMA_NAME, SAILPOINT_BASE_URL } from "@/lib/constants"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const mode   = searchParams.get("mode") ?? "table"   // "table" | "role" | "domains"
  const table  = searchParams.get("table") ?? ""
  const db     = searchParams.get("db") ?? ""
  const schema = searchParams.get("schema") ?? ""
  const role   = searchParams.get("role") ?? ""
  const spBase = searchParams.get("sailpoint") ?? SAILPOINT_BASE_URL

  const buildSpUrl = (roleName: string) =>
    spBase ? `${spBase.replace(/\/$/, "")}/accessRequest?role=${encodeURIComponent(roleName)}` : ""

  try {
    if (mode === "table" && table) {
      // What roles can access this table?
      const rows = await querySnowflake(
        `SELECT GRANTEE_NAME AS ROLE_NAME, PRIVILEGE, GRANT_OPTION, GRANTED_BY, CREATED_ON AS GRANTED_ON_DATE
         FROM SNOWFLAKE.ACCOUNT_USAGE.GRANTS_TO_ROLES
         WHERE TABLE_CATALOG='${db}' AND TABLE_SCHEMA='${schema}' AND TABLE_NAME='${table.replace(/'/g,"''")}'
           AND GRANTED_ON IN ('TABLE','VIEW') AND DELETED_ON IS NULL
         ORDER BY CASE PRIVILEGE WHEN 'SELECT' THEN 1 WHEN 'INSERT' THEN 2 ELSE 3 END, GRANTEE_NAME`,
        {}
      ).catch(async () => {
        // Fallback to SHOW GRANTS
        return await querySnowflake(`SHOW GRANTS ON TABLE "${db}"."${schema}"."${table}"`, {}).catch(() => [])
      })

      const grants = (rows as Record<string,unknown>[]).map((r) => {
        const roleName = String(r.ROLE_NAME ?? r.GRANTEE_NAME ?? r.grantee_name ?? r["grantee_name"] ?? "")
        return {
          roleName,
          privilege:    String(r.PRIVILEGE ?? r.privilege ?? ""),
          grantOption:  Boolean(r.GRANT_OPTION ?? r.grant_option),
          grantedBy:    String(r.GRANTED_BY ?? r.granted_by ?? ""),
          grantedOn:    String(r.GRANTED_ON_DATE ?? r.created_on ?? ""),
          sailpointUrl: buildSpUrl(roleName),
        }
      })
      return Response.json({ grants })
    }

    if (mode === "role" && role) {
      // What tables can this role see?
      const conds = [`GRANTEE_NAME='${role.replace(/'/g,"''")}'`, `GRANTED_ON IN ('TABLE','VIEW')`, `PRIVILEGE='SELECT'`, `DELETED_ON IS NULL`]
      if (db)     conds.push(`TABLE_CATALOG='${db}'`)
      if (schema) conds.push(`TABLE_SCHEMA='${schema}'`)
      const rows = await querySnowflake(
        `SELECT TABLE_CATALOG AS DB, TABLE_SCHEMA AS SCHEMA_NAME, TABLE_NAME, PRIVILEGE
         FROM SNOWFLAKE.ACCOUNT_USAGE.GRANTS_TO_ROLES
         WHERE ${conds.join(" AND ")}
         ORDER BY TABLE_CATALOG, TABLE_SCHEMA, TABLE_NAME LIMIT 500`,
        {}
      ).catch(() => [])
      return Response.json({
        tables: (rows as Record<string,unknown>[]).map((r) => ({
          db:       String(r.DB ?? ""), schema: String(r.SCHEMA_NAME ?? ""),
          table:    String(r.TABLE_NAME ?? ""), privilege: String(r.PRIVILEGE ?? ""),
        }))
      })
    }

    if (mode === "domains") {
      const rows = await querySnowflake(
        `SELECT NAME, ICON, SAILPOINT_ROLE, OWNER_EMAIL FROM ${CATALOG_DB}.${CATALOG_SCHEMA_NAME}.CATALOG_DOMAINS
         WHERE SAILPOINT_ROLE IS NOT NULL ORDER BY SORT_ORDER, NAME`,
        {}
      ).catch(() => [])
      return Response.json({
        domains: (rows as Record<string,unknown>[]).map((r) => ({
          name:         String(r.NAME ?? ""),
          icon:         String(r.ICON ?? "📁"),
          sailpointRole:String(r.SAILPOINT_ROLE ?? ""),
          ownerEmail:   String(r.OWNER_EMAIL ?? ""),
          sailpointUrl: buildSpUrl(String(r.SAILPOINT_ROLE ?? "")),
        }))
      })
    }

    // Default: list all available roles
    const rows = await querySnowflake("SHOW ROLES", {}).catch(() => [])
    const roles = (rows as Record<string,unknown>[])
      .map((r) => String(r.name ?? r.NAME ?? ""))
      .filter(Boolean).sort()
    return Response.json({ roles })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/roles]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
