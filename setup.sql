-- ============================================================
-- HORIZON DATA CATALOG — Setup Script
-- Run this ONCE in your Snowflake account before deploying the app.
-- ============================================================
-- Prerequisites:
--   1. ACCOUNTADMIN or equivalent role
--   2. A warehouse available for DDL operations
-- ============================================================

-- ┌────────────────────────────────────────────────────────────┐
-- │  STEP 1: Create catalog database and schema                │
-- └────────────────────────────────────────────────────────────┘

CREATE DATABASE IF NOT EXISTS HORIZON_CATALOG_DB;
CREATE SCHEMA IF NOT EXISTS HORIZON_CATALOG_DB.APP;

USE SCHEMA HORIZON_CATALOG_DB.APP;

-- ┌────────────────────────────────────────────────────────────┐
-- │  STEP 2: Create catalog backing tables                     │
-- └────────────────────────────────────────────────────────────┘

-- Domains: Logical groupings for your data assets (e.g., Finance, HR, Engineering)
CREATE TABLE IF NOT EXISTS CATALOG_DOMAINS (
    DOMAIN_ID       VARCHAR(100) PRIMARY KEY,
    NAME            VARCHAR(255) NOT NULL,
    DESCRIPTION     VARCHAR(2000),
    ICON            VARCHAR(10) DEFAULT '📁',
    COLOR_HEX       VARCHAR(10) DEFAULT '#29B5E8',
    OWNER_EMAIL     VARCHAR(255),
    SAILPOINT_ROLE  VARCHAR(255),  -- Optional: identity provider role for access requests
    SORT_ORDER      INTEGER DEFAULT 0
);

-- Asset Owners: Register tables/views with ownership and certification status
CREATE TABLE IF NOT EXISTS CATALOG_ASSET_OWNERS (
    TABLE_NAME      VARCHAR(255) NOT NULL,
    DB              VARCHAR(255) NOT NULL,
    SCHEMA_NAME     VARCHAR(255) NOT NULL,
    OWNER_EMAIL     VARCHAR(255),
    STEWARD_EMAIL   VARCHAR(255),
    CERTIFIED       BOOLEAN DEFAULT FALSE,
    NOTES           VARCHAR(4000),
    DOMAIN_ID       VARCHAR(100),
    CREATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP(),
    UPDATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP(),
    PRIMARY KEY (DB, SCHEMA_NAME, TABLE_NAME)
);

-- Business Glossary: Governed terms with workflow states
CREATE TABLE IF NOT EXISTS CATALOG_GLOSSARY_TERMS (
    TERM_ID         VARCHAR(100) PRIMARY KEY,
    TERM            VARCHAR(500) NOT NULL,
    DEFINITION      VARCHAR(4000),
    DOMAIN_ID       VARCHAR(100),
    OWNER_EMAIL     VARCHAR(255),
    CREATED_BY      VARCHAR(255) DEFAULT CURRENT_USER(),
    STATUS          VARCHAR(50) DEFAULT 'DRAFT',     -- DRAFT | PENDING_APPROVAL | PUBLISHED
    REVIEW_NOTE     VARCHAR(2000),
    LINKED_TABLES   VARIANT,                          -- Array of table names
    LINKED_COLUMNS  VARIANT,                          -- Array of {table, column, confidence, reason}
    CREATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP(),
    UPDATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP()
);

-- OpenLineage: External system nodes for cross-platform lineage
CREATE TABLE IF NOT EXISTS CATALOG_OPENLINEAGE_NODES (
    NODE_ID         VARCHAR(100) PRIMARY KEY,
    SYSTEM_NAME     VARCHAR(255) NOT NULL,            -- e.g., "Oracle Fusion", "Airflow", "Spark"
    NODE_TYPE       VARCHAR(50) NOT NULL,             -- SOURCE | TRANSFORM | SINK
    NAMESPACE       VARCHAR(500),
    FQN             VARCHAR(1000) NOT NULL,           -- Fully qualified name in source system
    DESCRIPTION     VARCHAR(2000),
    MAPS_TO_TABLE   VARCHAR(500),                     -- Snowflake table this maps to (optional)
    COLUMN_MAPPINGS VARIANT,                          -- Column rename tracking
    CREATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP()
);

-- OpenLineage: Edges between nodes
CREATE TABLE IF NOT EXISTS CATALOG_OPENLINEAGE_EDGES (
    EDGE_ID         VARCHAR(100) PRIMARY KEY,
    SOURCE_NODE_ID  VARCHAR(100) NOT NULL,
    TARGET_NODE_ID  VARCHAR(100) NOT NULL,
    TRANSFORMATION  VARCHAR(2000),
    COLUMN_MAPPINGS VARIANT,
    CREATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP()
);

-- ERD Diagram State: User-saved diagram layouts
CREATE TABLE IF NOT EXISTS ERD_DIAGRAM_STATE (
    DIAGRAM_ID          VARCHAR(100) PRIMARY KEY,
    DIAGRAM_NAME        VARCHAR(255) NOT NULL,
    TARGET_DATABASE     VARCHAR(255) NOT NULL,
    TARGET_SCHEMA       VARCHAR(255) NOT NULL,
    USER_RELATIONSHIPS  VARIANT,
    ANNOTATIONS         VARIANT,
    NODE_POSITIONS      VARIANT,
    DISPLAY_OPTIONS     VARIANT,
    CREATED_BY          VARCHAR(255) DEFAULT CURRENT_USER(),
    CREATED_AT          TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP(),
    UPDATED_AT          TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP()
);

-- ERD Uploaded Diagrams: Image storage for ER diagram uploads
CREATE TABLE IF NOT EXISTS ERD_UPLOADED_DIAGRAMS (
    DIAGRAM_ID      VARCHAR(100) PRIMARY KEY,
    FILE_NAME       VARCHAR(500) NOT NULL,
    MIME_TYPE        VARCHAR(100),
    IMAGE_DATA      VARCHAR(16777216),                -- Base64 encoded image
    ATTACHED_TABLE  VARCHAR(500),
    DESCRIPTION     VARCHAR(2000),
    UPLOADED_BY     VARCHAR(255) DEFAULT CURRENT_USER(),
    UPLOADED_AT     TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP()
);

-- Access Requests: Governance workflow for access approval
CREATE TABLE IF NOT EXISTS CATALOG_ACCESS_REQUESTS (
    REQUEST_ID      VARCHAR(100) PRIMARY KEY,
    REQUESTER       VARCHAR(255) NOT NULL,
    TARGET_OBJECT   VARCHAR(500) NOT NULL,
    REQUESTED_ROLE  VARCHAR(255),
    PRIVILEGE       VARCHAR(100) DEFAULT 'SELECT',
    REASON          VARCHAR(2000),
    STATUS          VARCHAR(50) DEFAULT 'PENDING',   -- PENDING | APPROVED | REJECTED
    APPROVER        VARCHAR(255),
    APPROVAL_NOTE   VARCHAR(2000),
    PRIORITY        VARCHAR(20) DEFAULT 'MEDIUM',    -- LOW | MEDIUM | HIGH | CRITICAL
    CREATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP(),
    RESOLVED_AT     TIMESTAMP_LTZ
);

-- Comments: Asset-level collaboration
CREATE TABLE IF NOT EXISTS CATALOG_COMMENTS (
    COMMENT_ID      VARCHAR(100) PRIMARY KEY,
    ASSET_FQN       VARCHAR(500) NOT NULL,
    AUTHOR_EMAIL    VARCHAR(255) NOT NULL,
    CONTENT         VARCHAR(4000) NOT NULL,
    CREATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP()
);

-- Activity Log: Audit trail
CREATE TABLE IF NOT EXISTS CATALOG_ACTIVITY_LOG (
    LOG_ID          VARCHAR(100) PRIMARY KEY,
    ACTION          VARCHAR(100) NOT NULL,
    TARGET          VARCHAR(500),
    ACTOR           VARCHAR(255) DEFAULT CURRENT_USER(),
    DETAILS         VARIANT,
    CREATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP()
);

-- Notifications
CREATE TABLE IF NOT EXISTS CATALOG_NOTIFICATIONS (
    NOTIFICATION_ID VARCHAR(100) PRIMARY KEY,
    RECIPIENT       VARCHAR(255) NOT NULL,
    TITLE           VARCHAR(500) NOT NULL,
    BODY            VARCHAR(2000),
    READ            BOOLEAN DEFAULT FALSE,
    CREATED_AT      TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP()
);


-- ┌────────────────────────────────────────────────────────────┐
-- │  STEP 3: (Optional) Seed example domains                   │
-- │  Uncomment and customize the domains relevant to your org  │
-- └────────────────────────────────────────────────────────────┘

/*
INSERT INTO CATALOG_DOMAINS (DOMAIN_ID, NAME, DESCRIPTION, ICON, COLOR_HEX, SORT_ORDER) VALUES
  ('finance',     'Finance',      'Revenue, billing, AR/AP, and cost data',     '💰', '#22C55E', 1),
  ('engineering', 'Engineering',  'Infrastructure, CI/CD, and platform metrics', '⚙️', '#6366F1', 2),
  ('hr',          'HR',           'Employee records, compensation, headcount',   '👤', '#F59E0B', 3),
  ('sales',       'Sales',        'Pipeline, deals, CRM, and quota data',       '📈', '#EC4899', 4),
  ('product',     'Product',      'Usage analytics, feature flags, experiments', '🚀', '#8B5CF6', 5),
  ('marketing',   'Marketing',    'Campaigns, attribution, spend, and leads',   '📣', '#F97316', 6),
  ('operations',  'Operations',   'Supply chain, logistics, inventory',          '🏭', '#14B8A6', 7),
  ('compliance',  'Compliance',   'Regulatory, audit, privacy data',             '🛡️', '#EF4444', 8);
*/


-- ┌────────────────────────────────────────────────────────────┐
-- │  STEP 4: Create RBAC roles for the catalog                 │
-- └────────────────────────────────────────────────────────────┘

-- Viewer role: browse catalog, search, view glossary, check lineage
CREATE ROLE IF NOT EXISTS CATALOG_VIEWER;
GRANT USAGE ON DATABASE HORIZON_CATALOG_DB TO ROLE CATALOG_VIEWER;
GRANT USAGE ON SCHEMA HORIZON_CATALOG_DB.APP TO ROLE CATALOG_VIEWER;
GRANT SELECT ON ALL TABLES IN SCHEMA HORIZON_CATALOG_DB.APP TO ROLE CATALOG_VIEWER;
GRANT SELECT ON FUTURE TABLES IN SCHEMA HORIZON_CATALOG_DB.APP TO ROLE CATALOG_VIEWER;

-- Admin role: manage catalog, approve glossary, register assets
CREATE ROLE IF NOT EXISTS CATALOG_ADMIN;
GRANT ROLE CATALOG_VIEWER TO ROLE CATALOG_ADMIN;
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA HORIZON_CATALOG_DB.APP TO ROLE CATALOG_ADMIN;
GRANT INSERT, UPDATE, DELETE ON FUTURE TABLES IN SCHEMA HORIZON_CATALOG_DB.APP TO ROLE CATALOG_ADMIN;

-- Grant access to Snowflake metadata (required for discovery, lineage, governance)
GRANT IMPORTED PRIVILEGES ON DATABASE SNOWFLAKE TO ROLE CATALOG_VIEWER;

-- Grant Cortex AI usage (required for AI chat, glossary import, suggest-links)
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE CATALOG_VIEWER;


-- ┌────────────────────────────────────────────────────────────┐
-- │  STEP 5: (Optional) Register existing tables as assets     │
-- │  Run this to populate the catalog with your existing tables │
-- └────────────────────────────────────────────────────────────┘

/*
-- Auto-register all tables in a specific database/schema:
INSERT INTO CATALOG_ASSET_OWNERS (TABLE_NAME, DB, SCHEMA_NAME)
SELECT TABLE_NAME, TABLE_CATALOG, TABLE_SCHEMA
FROM YOUR_DATABASE.INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'YOUR_SCHEMA'
  AND TABLE_TYPE = 'BASE TABLE'
ON CONFLICT DO NOTHING;
*/


-- ============================================================
-- Setup complete! Now deploy the app:
--   1. Edit snowflake.yml with your database, warehouse, and workspace
--   2. Run: snow app deploy --connection "your-connection"
--   3. Open the URL printed by the deploy command
-- ============================================================
