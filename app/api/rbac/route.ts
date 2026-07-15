import { querySnowflake } from "@/lib/snowflake"
import { cached } from "@/lib/cache"
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const mode = searchParams.get("mode") ?? "roles" // roles | users | role_grants | user_roles | asset_grants | role_hierarchy
  const role = searchParams.get("role") ?? ""
  const user = searchParams.get("user") ?? ""
  const asset = searchParams.get("asset") ?? ""

  try {
    if (mode === "roles") {
      const rows = await cached(
        "rbac:all_roles",
        () => querySnowflake("SHOW ROLES", {}),
        120_000
      )
      const roles = (rows as Record<string, unknown>[])
        .map((r) => ({ name: String(r.name ?? r.NAME ?? ""), owner: String(r.owner ?? r.OWNER ?? ""), comment: String(r.comment ?? r.COMMENT ?? "") }))
        .filter((r) => r.name)
        .sort((a, b) => a.name.localeCompare(b.name))
      return Response.json({ roles })
    }

    if (mode === "users") {
      const rows = await querySnowflake("SHOW USERS", {}).catch(() => [])
      const users = (rows as Record<string, unknown>[])
        .map((r) => ({ name: String(r.name ?? r.NAME ?? ""), email: String(r.email ?? r.EMAIL ?? ""), defaultRole: String(r.default_role ?? r.DEFAULT_ROLE ?? "") }))
        .filter((u) => u.name)
      return Response.json({ users })
    }

    if (mode === "role_grants" && role) {
      const rows = await cached(
        `rbac:grants:${role}`,
        () => querySnowflake(`SHOW GRANTS TO ROLE "${role.replace(/"/g, '""')}"`, {}).catch(() => [])
      )
      const grants = (rows as Record<string, unknown>[]).map((r) => ({
        privilege: String(r.privilege ?? r.PRIVILEGE ?? ""),
        grantedOn: String(r.granted_on ?? r.GRANTED_ON ?? ""),
        name: String(r.name ?? r.NAME ?? ""),
        grantedBy: String(r.granted_by ?? r.GRANTED_BY ?? ""),
      }))
      return Response.json({ grants })
    }

    if (mode === "user_roles" && user) {
      const rows = await querySnowflake(`SHOW GRANTS TO USER "${user.replace(/"/g, '""')}"`, {}).catch(() => [])
      const roles = (rows as Record<string, unknown>[]).map((r) => ({
        role: String(r.role ?? r.ROLE ?? ""),
        grantedBy: String(r.granted_by ?? r.GRANTED_BY ?? ""),
        grantedOn: String(r.created_on ?? r.CREATED_ON ?? ""),
      }))
      return Response.json({ roles })
    }

    if (mode === "asset_grants" && asset) {
      // asset format: DB.SCHEMA.TABLE or SERVICE name
      const parts = asset.split(".")
      let objectType = "TABLE"
      let fqn = asset
      if (parts.length === 3) {
        fqn = `"${parts[0]}"."${parts[1]}"."${parts[2]}"`
      } else if (parts.length === 1) {
        objectType = "SERVICE"
      }
      const rows = await querySnowflake(`SHOW GRANTS ON ${objectType} ${fqn}`, {}).catch(() => [])
      const grants = (rows as Record<string, unknown>[]).map((r) => ({
        privilege: String(r.privilege ?? r.PRIVILEGE ?? ""),
        grantedTo: String(r.grantee_name ?? r.GRANTEE_NAME ?? ""),
        grantedBy: String(r.granted_by ?? r.GRANTED_BY ?? ""),
        grantOption: Boolean(r.grant_option ?? r.GRANT_OPTION ?? false),
      }))
      return Response.json({ grants })
    }

    if (mode === "role_hierarchy") {
      const rows = await querySnowflake(
        `SELECT GRANTEE_NAME, NAME AS GRANTED_ROLE
         FROM SNOWFLAKE.ACCOUNT_USAGE.GRANTS_TO_ROLES
         WHERE GRANTED_ON='ROLE' AND PRIVILEGE='USAGE' AND DELETED_ON IS NULL
         ORDER BY GRANTEE_NAME, NAME`,
        {}
      ).catch(() => [])
      const hierarchy = (rows as Record<string, unknown>[]).map((r) => ({
        parent: String(r.GRANTEE_NAME ?? ""),
        child: String(r.GRANTED_ROLE ?? ""),
      }))
      return Response.json({ hierarchy })
    }

    return Response.json({ error: "Invalid mode" }, { status: 400 })
  } catch (e) {
    console.error(new Date().toISOString(), "[/api/rbac]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
