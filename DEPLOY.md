# Horizon Data Catalog — Deployment Guide

## Architecture

- **React (Next.js 16)** app deployed on **Snowpark Container Services (SPCS)**
- All queries run as **caller's rights** — the logged-in user's Snowflake role determines what they can see
- Two roles: **CATALOG_VIEWER** (read) and **CATALOG_ADMIN** (read/write glossary, assign owners)
- Catalog metadata lives in `HORIZON_CATALOG_DB.APP.*` tables
- The app itself is registered under `RESMED_DEMO_DB.APPS.HORIZON_CATALOG`

## Prerequisites

| Requirement | Notes |
|---|---|
| Snowflake CLI ≥ 3.17 | `snow --version` — install via `pip install snowflake-cli` |
| Node.js ≥ 18 | For local dev / build |
| Snowflake connection | Named connection with PAT auth (see below) |
| ACCOUNTADMIN role | Required for initial setup (grants, role creation) |

## Step 1: Run Setup SQL

Execute `resmed-horizon-catalog/setup.sql` against your account.  This creates:

- Database `HORIZON_CATALOG_DB` with schema `APP`
- Catalog metadata tables: `CATALOG_DOMAINS`, `CATALOG_GLOSSARY_TERMS`, `CATALOG_ASSET_OWNERS`, `CATALOG_OPENLINEAGE_NODES`, `CATALOG_OPENLINEAGE_EDGES`, etc.
- Roles `CATALOG_VIEWER` and `CATALOG_ADMIN`
- Grants for the catalog tables and target databases

**Important**: Edit the `-- CHANGE THIS` sections to add your target databases and assign roles to users.

## Step 2: Seed Demo Data (Optional)

```sql
-- Example: register a domain
INSERT INTO HORIZON_CATALOG_DB.APP.CATALOG_DOMAINS
  (DOMAIN_ID, NAME, DESCRIPTION, ICON, COLOR_HEX, OWNER_EMAIL, SORT_ORDER)
VALUES ('clinical', 'Clinical Data', 'Patient and study data', '🏥', '#EF4444', 'data-gov@resmed.com', 1);

-- Example: register an asset
INSERT INTO HORIZON_CATALOG_DB.APP.CATALOG_ASSET_OWNERS
  (DB, SCHEMA_NAME, TABLE_NAME, OWNER_EMAIL, STEWARD_EMAIL, DOMAIN_ID, CERTIFIED, NOTES)
VALUES ('RESMED_DEMO_DB', 'PUBLIC', 'PATIENTS', 'alice@resmed.com', 'bob@resmed.com', 'clinical', TRUE, 'Core patient demographics');
```

## Step 3: Configure Snowflake CLI Connection

Ensure `~/.snowflake/connections.toml` has an entry:

```toml
[my-demo-account]
account = "SFSENORTHAMERICA-DEMO_HMAHAKALI"
user = "John"
authenticator = "programmatic_access_token"
token_file_path = "/Users/hmahakali/.snowflake/tokens/my-demo-account_token"
role = "ACCOUNTADMIN"
warehouse = "AI_ML_WH_SALES"
```

## Step 4: Deploy the App

```bash
cd horizon-catalog
npm ci
npm run build

# Deploy using Snowflake CLI (≥3.17 required)
snow app deploy --connection "my-demo-account"
```

The deploy pushes the built app to SPCS. Once complete it returns the app URL.

## Step 5: Access the App

URL pattern: `https://<app-id>-<account-locator>.snowflakecomputing.app`

Current deployment: https://izd2pf-sfsenorthamerica-demo-hmahakali.snowflakecomputing.app

## Role-Based Access

| Role | Can Do |
|---|---|
| CATALOG_VIEWER | Browse assets, view lineage, search glossary, view governance dashboard, ERD |
| CATALOG_ADMIN | All viewer access + approve/reject glossary terms, assign owners, register external lineage nodes |

Grant access:
```sql
GRANT ROLE CATALOG_VIEWER TO USER <username>;
GRANT USAGE ON SERVICE RESMED_DEMO_DB.APPS.HORIZON_CATALOG TO ROLE CATALOG_VIEWER;
```

## Environment Variables

Set in `app.yml`:

| Variable | Default | Purpose |
|---|---|---|
| `CATALOG_DB` | `HORIZON_CATALOG_DB` | Database containing catalog tables |
| `CATALOG_SCHEMA` | `APP` | Schema within that database |
| `SAILPOINT_BASE_URL` | (unset) | Base URL for SailPoint access request links |

## Troubleshooting

- **"SHOW DATABASES returns 0 rows"**: The user's role needs `USAGE` grants on the target databases.
- **"Catalog tables not found"**: Run setup.sql first.
- **Deploy fails with "CLI too old"**: Ensure `snow --version` shows ≥3.17. Use a separate venv if needed: `pip install snowflake-cli>=3.17`
- **App loads but no data**: Check that `CATALOG_ASSET_OWNERS` has rows. Register assets first via the Manage tab or direct INSERT.
