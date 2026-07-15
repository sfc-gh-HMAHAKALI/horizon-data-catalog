# Horizon Data Catalog

An enterprise data catalog application built entirely on Snowflake. Discover, govern, and trust your data — without adding vendors.

![Built on Snowflake](https://img.shields.io/badge/Built%20on-Snowflake-29B5E8?style=flat&logo=snowflake)
![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat&logo=next.js)
![Cortex AI](https://img.shields.io/badge/Cortex-AI%20Powered-8B5CF6?style=flat)

---

## What It Does

| Feature | Description |
|---------|-------------|
| **Discovery** | Search tables, views, apps, ML models, and stages across your account |
| **ERD Graph** | Interactive entity-relationship diagrams with auto-layout |
| **Lineage** | Upstream/downstream impact analysis + OpenLineage for external systems |
| **Glossary** | Business term definitions with approval workflow and AI-powered import |
| **Data Quality** | Create, monitor, and manage Snowflake DMFs from the UI |
| **Compliance** | HIPAA/GDPR posture dashboard with auto-measured controls |
| **Workflows** | Access request → approval pipeline with kanban board |
| **Role Explorer** | Privilege trees, onboard simulator, object lookup |
| **RBAC Explorer** | Visual access graph grouped by object type |
| **AI Chat** | Three Cortex-powered assistants: Aurora (discovery), Frost (governance), Drift (quality) |

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│  Browser (React + Next.js)                          │
│  12 pages · AI Chat · Theme toggle · SSO auth       │
└─────────────────────┬───────────────────────────────┘
                      │ HTTPS (Caller's Rights)
┌─────────────────────▼───────────────────────────────┐
│  SPCS Container (Snowflake-managed)                 │
│  Next.js 16 API Routes · Server-side cache (60s)    │
└─────────────────────┬───────────────────────────────┘
                      │ Snowflake SQL API
┌─────────────────────▼───────────────────────────────┐
│  Your Snowflake Account                             │
│                                                     │
│  INFORMATION_SCHEMA  → live metadata                │
│  ACCOUNT_USAGE       → lineage, grants, history     │
│  CATALOG_* tables    → glossary, owners, workflows  │
│  CORTEX.COMPLETE     → AI chat + import parsing     │
│  DATA_QUALITY_*      → DMF monitoring results       │
└─────────────────────────────────────────────────────┘
```

**Key design decision:** The app uses **caller's rights** — it never sees more data than the logged-in user's role allows.

---

## Prerequisites

- Snowflake account (Enterprise Edition recommended for Cortex AI)
- [Snowflake CLI](https://docs.snowflake.com/en/developer-guide/snowflake-cli/index) v3.17+
- A warehouse (XS is sufficient)
- An external access integration for npm install during build
- Cortex AI enabled (for AI chat, glossary import, DMF generation)

---

## Quick Start

### 1. Run setup.sql

```bash
snow sql -f setup.sql --connection "your-connection"
```

This creates the `HORIZON_CATALOG_DB` database with all required tables and roles.

### 2. Configure snowflake.yml

Edit `snowflake.yml` and replace the placeholder values:

```yaml
database: YOUR_DATABASE        # Where the app entity lives
schema: APPS                   # Schema for app deployment
query_warehouse: YOUR_WH       # Warehouse for metadata queries
code_workspace: YOUR_DATABASE.APPS.SNOWFLAKE_APPS
```

### 3. Deploy

```bash
snow app deploy --connection "your-connection"
```

First deploy takes ~5 minutes (npm install + build on SPCS). Subsequent deploys take ~2 minutes.

### 4. Grant access

```sql
-- For all catalog users:
GRANT USAGE ON SERVICE YOUR_DATABASE.APPS.HORIZON_CATALOG TO ROLE CATALOG_VIEWER;

-- For governance admins:
GRANT USAGE ON SERVICE YOUR_DATABASE.APPS.HORIZON_CATALOG TO ROLE CATALOG_ADMIN;
```

### 5. Open the app

The deploy command prints the URL. Users authenticate via Snowflake SSO — no new passwords needed.

---

## Configuration

### Environment Variables (app.yml)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `CATALOG_DB` | Yes | `HORIZON_CATALOG_DB` | Database containing catalog tables |
| `CATALOG_SCHEMA` | Yes | `APP` | Schema within the catalog database |
| `SAILPOINT_BASE_URL` | No | (empty) | Identity provider URL for access request links |
| `CORTEX_MODEL` | No | `llama3.1-70b` | LLM model for AI features |

### Adding Domains

Domains organize your assets into logical groups. Add them to `CATALOG_DOMAINS`:

```sql
INSERT INTO HORIZON_CATALOG_DB.APP.CATALOG_DOMAINS
  (DOMAIN_ID, NAME, DESCRIPTION, ICON, COLOR_HEX, SORT_ORDER)
VALUES
  ('finance', 'Finance', 'Revenue and billing data', '💰', '#22C55E', 1),
  ('product', 'Product', 'Usage and feature data', '🚀', '#8B5CF6', 2);
```

The app displays up to 10 domains in the sidebar; if you have more, users can search/filter.

### Registering Assets

Auto-register tables from a schema:

```sql
INSERT INTO HORIZON_CATALOG_DB.APP.CATALOG_ASSET_OWNERS (TABLE_NAME, DB, SCHEMA_NAME)
SELECT TABLE_NAME, TABLE_CATALOG, TABLE_SCHEMA
FROM YOUR_DB.INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'PUBLIC' AND TABLE_TYPE = 'BASE TABLE';
```

### External Lineage (OpenLineage)

See the **Lineage** tab in the app for a step-by-step guide on ingesting lineage events from Spark, Airflow, dbt, or other OpenLineage-compatible systems.

---

## Features Detail

### AI-Powered Glossary Import
Upload CSV, JSON, Excel, or plain text files. Cortex AI extracts structured glossary terms from any format — no template required. Import from existing tools (data.world, Excel spreadsheets, Confluence exports).

### Data Quality (DMF)
- **Natural language creation**: Describe what you want to monitor → Cortex generates the DMF SQL
- **Management**: Suspend, resume, or change schedules for attached DMFs
- **Monitoring**: Paginated results with search, pass/fail filters, and table health scores

### Compliance Dashboard
Pre-built HIPAA and GDPR frameworks with controls that auto-measure from Snowflake metadata:
- Tag coverage, masking policy coverage, classification status
- MFA enforcement, audit log activity, encryption verification
- Manual controls flagged for human verification

> **Extending**: Add custom frameworks by modifying `/api/compliance/route.ts`

### Governance Workflows
- Kanban board (default) or list view
- Submit access requests → approve/reject with comments
- Configurable notifications (Slack/Teams/Email via Snowflake notification integrations)

> **Note**: Push notifications require configuring a Snowflake notification integration. See [Snowflake docs](https://docs.snowflake.com/en/user-guide/notifications).

---

## Cost Estimate

| Component | Cost |
|-----------|------|
| SPCS Service (XS, always-on) | ~0.06 credits/hr |
| Warehouse queries (metadata) | Minimal (sub-second queries) |
| Cortex AI (per chat/import) | ~$0.003 per interaction |
| Storage (catalog tables) | Negligible |

**Optimization tips:**
- Suspend the service when not in use
- Server-side caching (60s TTL) minimizes warehouse usage
- AI features are pay-per-use (no cost when idle)

---

## Known Limitations

- **Multi-account**: Currently operates at single-account level. For org-wide catalog, deploy in an Organization Account and share metadata via Secure Data Sharing.
- **External data sources** (Oracle, MongoDB): Metadata must be ingested into Snowflake tables (via OpenLineage or custom ETL) before it appears in the catalog.
- **Workflow notifications**: UI is built; backend notification delivery requires a Snowflake notification integration to be configured.
- **Custom compliance frameworks**: Only HIPAA and GDPR are pre-built. Additional frameworks require extending the API.

---

## Development

```bash
# Install dependencies
npm ci

# Run locally (requires Snowflake connection env vars)
npm run dev

# Build
npm run build

# Deploy to Snowflake
snow app deploy --connection "your-connection"
```

---

## License

Internal use. Modify and extend as needed for your organization.
