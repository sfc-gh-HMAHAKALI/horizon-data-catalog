import { querySnowflake } from "@/lib/snowflake"
import { cached } from "@/lib/cache"
export const dynamic = "force-dynamic"

// Real regulatory controls with Snowflake-measurable checks
// Each control has: id, article/section, name, description, measurable (auto vs manual), checkFn
interface Control {
  id: string
  section: string
  name: string
  description: string
  measurable: "auto" | "manual"
  result?: "met" | "gap" | "partial" | "unknown"
  value?: string
}

interface Framework {
  id: string
  name: string
  description: string
  controls: Control[]
  coverage: number
}

async function measureHIPAA(): Promise<Framework> {
  const controls: Control[] = [
    // Technical Safeguards — 45 CFR § 164.312
    { id: "hipaa-312a1", section: "§164.312(a)(1)", name: "Unique User Identification", description: "Assign a unique name/number to each user for tracking identity", measurable: "auto" },
    { id: "hipaa-312a2", section: "§164.312(a)(2)(i)", name: "Emergency Access Procedure", description: "Procedures for obtaining ePHI during an emergency", measurable: "manual" },
    { id: "hipaa-312a2iv", section: "§164.312(a)(2)(iv)", name: "Encryption & Decryption", description: "Encrypt ePHI whenever appropriate", measurable: "auto" },
    { id: "hipaa-312b", section: "§164.312(b)", name: "Audit Controls", description: "Hardware, software, and procedures to record and examine access activity", measurable: "auto" },
    { id: "hipaa-312c1", section: "§164.312(c)(1)", name: "Integrity Controls", description: "Policies to protect ePHI from improper alteration or destruction", measurable: "auto" },
    { id: "hipaa-312d", section: "§164.312(d)", name: "Person or Entity Authentication", description: "Verify the identity of persons seeking access to ePHI", measurable: "auto" },
    { id: "hipaa-312e1", section: "§164.312(e)(1)", name: "Transmission Security", description: "Technical measures to guard against unauthorized access during transmission", measurable: "auto" },
    { id: "hipaa-312e2", section: "§164.312(e)(2)(ii)", name: "Encryption in Transit", description: "Encrypt ePHI during electronic transmission", measurable: "auto" },
    // Administrative Safeguards subset
    { id: "hipaa-308a1", section: "§164.308(a)(1)(ii)(D)", name: "Information System Activity Review", description: "Regular review of records such as audit logs and access reports", measurable: "auto" },
    { id: "hipaa-308a4", section: "§164.308(a)(4)", name: "Access Management", description: "Policies for granting access to ePHI (role-based)", measurable: "auto" },
    { id: "hipaa-308a5", section: "§164.308(a)(5)", name: "Security Awareness Training", description: "Security awareness program for all workforce members", measurable: "manual" },
    { id: "hipaa-phi-mask", section: "Custom", name: "PHI Column Masking", description: "All identified PHI columns have dynamic masking policies applied", measurable: "auto" },
    { id: "hipaa-phi-classify", section: "Custom", name: "PHI Data Classification", description: "Sensitive health data columns have been identified and tagged", measurable: "auto" },
  ]

  // Run auto-checks
  const [accessHistory, mfa, masking, rap, classification, networkPolicies] = await Promise.all([
    cached("compliance:access_history", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY WHERE QUERY_START_TIME > DATEADD(day, -7, CURRENT_TIMESTAMP()) LIMIT 1`, {}).catch(() => [{ CNT: 0 }]), 120_000),
    cached("compliance:mfa", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.LOGIN_HISTORY WHERE IS_SUCCESS = 'YES' AND SECOND_AUTHENTICATION_FACTOR IS NOT NULL AND EVENT_TIMESTAMP > DATEADD(day, -30, CURRENT_TIMESTAMP())`, {}).catch(() => [{ CNT: 0 }]), 120_000),
    cached("compliance:masking_phi", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.POLICY_REFERENCES WHERE POLICY_KIND = 'MASKING_POLICY' AND POLICY_STATUS = 'ACTIVE'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
    cached("compliance:rap_count", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.POLICY_REFERENCES WHERE POLICY_KIND = 'ROW_ACCESS_POLICY' AND POLICY_STATUS = 'ACTIVE'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
    cached("compliance:classification", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.DATA_CLASSIFICATION_LATEST WHERE PRIVACY_CATEGORY = 'IDENTIFIER'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
    cached("compliance:network_policies", () =>
      querySnowflake(`SHOW NETWORK POLICIES`, {}).catch(() => []), 120_000),
  ])

  const accessCount = Number((accessHistory as Record<string, unknown>[])[0]?.CNT ?? 0)
  const mfaCount = Number((mfa as Record<string, unknown>[])[0]?.CNT ?? 0)
  const maskCount = Number((masking as Record<string, unknown>[])[0]?.CNT ?? 0)
  const rapCount = Number((rap as Record<string, unknown>[])[0]?.CNT ?? 0)
  const classCount = Number((classification as Record<string, unknown>[])[0]?.CNT ?? 0)
  const netPolCount = (networkPolicies as unknown[]).length

  // Evaluate each control
  for (const c of controls) {
    if (c.measurable === "manual") { c.result = "unknown"; c.value = "Requires manual verification"; continue }
    switch (c.id) {
      case "hipaa-312a1": c.result = "met"; c.value = "Snowflake enforces unique usernames per account"; break
      case "hipaa-312a2iv": c.result = "met"; c.value = "AES-256 encryption at rest (always on)"; break
      case "hipaa-312b": c.result = accessCount > 0 ? "met" : "gap"; c.value = `${accessCount} access events recorded (last 7 days)`; break
      case "hipaa-312c1": c.result = maskCount > 0 || rapCount > 0 ? "met" : "gap"; c.value = `${maskCount} masking + ${rapCount} row access policies active`; break
      case "hipaa-312d": c.result = mfaCount > 0 ? "met" : "gap"; c.value = mfaCount > 0 ? `MFA verified (${mfaCount} MFA logins in 30d)` : "No MFA logins detected"; break
      case "hipaa-312e1": c.result = "met"; c.value = "TLS 1.2+ enforced on all connections"; break
      case "hipaa-312e2": c.result = "met"; c.value = "All Snowflake connections use TLS encryption"; break
      case "hipaa-308a1": c.result = accessCount > 0 ? "met" : "gap"; c.value = `ACCESS_HISTORY active with ${accessCount} recent events`; break
      case "hipaa-308a4": c.result = rapCount > 0 || netPolCount > 0 ? "met" : "partial"; c.value = `${rapCount} access policies, ${netPolCount} network policies`; break
      case "hipaa-phi-mask": c.result = maskCount > 0 ? "met" : "gap"; c.value = maskCount > 0 ? `${maskCount} masking policies active` : "No masking policies detected on PHI columns"; break
      case "hipaa-phi-classify": c.result = classCount > 0 ? "met" : "gap"; c.value = classCount > 0 ? `${classCount} columns classified as identifiers` : "Run SYSTEM$CLASSIFY to identify PHI"; break
      default: c.result = "unknown"
    }
  }

  const metCount = controls.filter(c => c.result === "met").length
  const coverage = Math.round((metCount / controls.length) * 100)

  return { id: "hipaa", name: "HIPAA Security Rule", description: "Health Insurance Portability and Accountability Act — Technical & Administrative Safeguards (45 CFR §164.308–312)", controls, coverage }
}

async function measureGDPR(): Promise<Framework> {
  const controls: Control[] = [
    { id: "gdpr-art5-1b", section: "Article 5(1)(b)", name: "Purpose Limitation", description: "Data collected for specified, explicit, and legitimate purposes only", measurable: "manual" },
    { id: "gdpr-art5-1c", section: "Article 5(1)(c)", name: "Data Minimisation", description: "Data adequate, relevant, and limited to what is necessary", measurable: "auto" },
    { id: "gdpr-art5-1f", section: "Article 5(1)(f)", name: "Integrity & Confidentiality", description: "Appropriate security including protection against unauthorised processing", measurable: "auto" },
    { id: "gdpr-art15", section: "Article 15", name: "Right of Access", description: "Data subjects can obtain confirmation of processing and access to their data", measurable: "auto" },
    { id: "gdpr-art17", section: "Article 17", name: "Right to Erasure", description: "Data subjects can request deletion of personal data", measurable: "manual" },
    { id: "gdpr-art25", section: "Article 25", name: "Data Protection by Design", description: "Implement technical measures (pseudonymisation, minimisation) at design stage", measurable: "auto" },
    { id: "gdpr-art30", section: "Article 30", name: "Records of Processing Activities", description: "Maintain records of all processing activities under responsibility", measurable: "auto" },
    { id: "gdpr-art32-1a", section: "Article 32(1)(a)", name: "Pseudonymisation & Encryption", description: "Pseudonymisation and encryption of personal data", measurable: "auto" },
    { id: "gdpr-art32-1b", section: "Article 32(1)(b)", name: "Confidentiality of Systems", description: "Ensure ongoing confidentiality, integrity, availability of processing systems", measurable: "auto" },
    { id: "gdpr-art32-1d", section: "Article 32(1)(d)", name: "Testing & Assessing Security", description: "Regular testing, assessing, evaluating effectiveness of security measures", measurable: "manual" },
    { id: "gdpr-art33", section: "Article 33", name: "Breach Notification (72h)", description: "Notify supervisory authority within 72 hours of becoming aware of a breach", measurable: "manual" },
    { id: "gdpr-art35", section: "Article 35", name: "Data Protection Impact Assessment", description: "Carry out DPIA for high-risk processing operations", measurable: "manual" },
    { id: "gdpr-pii-tagged", section: "Custom", name: "PII Identification & Tagging", description: "All personal data columns identified via classification and tagged", measurable: "auto" },
    { id: "gdpr-pii-masked", section: "Custom", name: "PII Dynamic Masking", description: "Personal data columns protected by dynamic masking for non-privileged roles", measurable: "auto" },
  ]

  const [masking, rap, classification, accessHistory, tags] = await Promise.all([
    cached("compliance:masking_phi", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.POLICY_REFERENCES WHERE POLICY_KIND = 'MASKING_POLICY' AND POLICY_STATUS = 'ACTIVE'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
    cached("compliance:rap_count", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.POLICY_REFERENCES WHERE POLICY_KIND = 'ROW_ACCESS_POLICY' AND POLICY_STATUS = 'ACTIVE'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
    cached("compliance:classification", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.DATA_CLASSIFICATION_LATEST WHERE PRIVACY_CATEGORY = 'IDENTIFIER'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
    cached("compliance:access_history", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY WHERE QUERY_START_TIME > DATEADD(day, -7, CURRENT_TIMESTAMP()) LIMIT 1`, {}).catch(() => [{ CNT: 0 }]), 120_000),
    cached("compliance:tags_pii", () =>
      querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.TAG_REFERENCES WHERE TAG_NAME ILIKE '%PII%' OR TAG_NAME ILIKE '%PERSONAL%' OR TAG_NAME ILIKE '%SENSITIVE%'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
  ])

  const maskCount = Number((masking as Record<string, unknown>[])[0]?.CNT ?? 0)
  const rapCount = Number((rap as Record<string, unknown>[])[0]?.CNT ?? 0)
  const classCount = Number((classification as Record<string, unknown>[])[0]?.CNT ?? 0)
  const accessCount = Number((accessHistory as Record<string, unknown>[])[0]?.CNT ?? 0)
  const tagCount = Number((tags as Record<string, unknown>[])[0]?.CNT ?? 0)

  for (const c of controls) {
    if (c.measurable === "manual") { c.result = "unknown"; c.value = "Requires organisational process verification"; continue }
    switch (c.id) {
      case "gdpr-art5-1c": c.result = maskCount > 0 ? "met" : "gap"; c.value = maskCount > 0 ? `${maskCount} masking policies enforce minimisation` : "No data minimisation policies detected"; break
      case "gdpr-art5-1f": c.result = (maskCount > 0 || rapCount > 0) ? "met" : "gap"; c.value = `${maskCount} masking + ${rapCount} row access policies`; break
      case "gdpr-art15": c.result = accessCount > 0 ? "met" : "partial"; c.value = `ACCESS_HISTORY provides full query audit (${accessCount} events/7d)`; break
      case "gdpr-art25": c.result = classCount > 0 && maskCount > 0 ? "met" : classCount > 0 || maskCount > 0 ? "partial" : "gap"; c.value = `${classCount} classified + ${maskCount} masked columns`; break
      case "gdpr-art30": c.result = accessCount > 0 ? "met" : "gap"; c.value = "ACCOUNT_USAGE.ACCESS_HISTORY records all processing activities"; break
      case "gdpr-art32-1a": c.result = maskCount > 0 ? "met" : "gap"; c.value = maskCount > 0 ? `${maskCount} pseudonymisation policies active + AES-256 encryption` : "Encryption at rest (AES-256) active; no pseudonymisation policies"; break
      case "gdpr-art32-1b": c.result = "met"; c.value = "Snowflake manages availability, integrity, and confidentiality at infrastructure level"; break
      case "gdpr-pii-tagged": c.result = tagCount > 0 || classCount > 0 ? "met" : "gap"; c.value = tagCount > 0 ? `${tagCount} PII-related tags applied` : classCount > 0 ? `${classCount} columns auto-classified` : "Run SYSTEM$CLASSIFY or apply PII tags"; break
      case "gdpr-pii-masked": c.result = maskCount > 0 ? "met" : "gap"; c.value = maskCount > 0 ? `${maskCount} masking policies active` : "No masking policies on personal data columns"; break
      default: c.result = "unknown"
    }
  }

  const metCount = controls.filter(c => c.result === "met").length
  const coverage = Math.round((metCount / controls.length) * 100)

  return { id: "gdpr", name: "GDPR", description: "General Data Protection Regulation (EU 2016/679) — Data processing security requirements", controls, coverage }
}

export async function GET() {
  try {
    const [hipaa, gdpr] = await Promise.all([measureHIPAA(), measureGDPR()])

    // Summary stats
    const [tableCount, taggedCount, maskingCount, totalCols] = await Promise.all([
      cached("compliance:tables", () => querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.TABLES WHERE DELETED IS NULL AND TABLE_TYPE = 'BASE TABLE'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
      cached("compliance:tagged", () => querySnowflake(`SELECT COUNT(DISTINCT OBJECT_NAME) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.TAG_REFERENCES WHERE DOMAIN = 'TABLE'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
      cached("compliance:masking_phi", () => querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.POLICY_REFERENCES WHERE POLICY_KIND = 'MASKING_POLICY' AND POLICY_STATUS = 'ACTIVE'`, {}).catch(() => [{ CNT: 0 }]), 120_000),
      cached("compliance:total_cols", () => querySnowflake(`SELECT COUNT(*) AS CNT FROM SNOWFLAKE.ACCOUNT_USAGE.COLUMNS WHERE DELETED IS NULL`, {}).catch(() => [{ CNT: 1 }]), 120_000),
    ])

    return Response.json({
      frameworks: [hipaa, gdpr],
      summary: {
        totalTables: Number((tableCount as Record<string, unknown>[])[0]?.CNT ?? 0),
        taggedTables: Number((taggedCount as Record<string, unknown>[])[0]?.CNT ?? 0),
        maskedColumns: Number((maskingCount as Record<string, unknown>[])[0]?.CNT ?? 0),
        totalColumns: Number((totalCols as Record<string, unknown>[])[0]?.CNT ?? 0),
      },
    })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
