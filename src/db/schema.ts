import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// 1. Companies (Multi-tenant root entity: Factories, Fashion Brands, Textile Mills, Buying Houses, Suppliers)
export const companies = pgTable(
  'companies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyType: text('company_type').notNull(), // GARMENT_FACTORY | TEXTILE_MILL | BUYING_HOUSE | FASHION_BRAND | SUPPLIER_COMPANY
    legalName: text('legal_name').notNull(),
    registrationNumber: text('registration_number').notNull(),
    countryCode: text('country_code').notNull(),
    city: text('city'),
    addressLine: text('address_line'),
    approved: boolean('approved').notNull().default(true),
    bgmeaOrBkmeaId: text('bgmea_or_bkmea_id'),
    brandWebsite: text('brand_website'),
    ownerUid: text('owner_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_companies_owner_uid').on(t.ownerUid)]
);

// 2. Users (Linked to Firebase Auth UID + Company Tenant + RBAC Role)
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(),
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
    email: text('email').notNull(),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('COMPANY_ADMIN'),
    department: text('department'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_users_company_id').on(t.companyId)]
);

// 3. Suppliers & Partner Facilities (Tenant-scoped directory for Tier 1-4 partners)
export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tier: text('tier').notNull(), // TIER_1 | TIER_2 | TIER_3 | TIER_4
    facilityType: text('facility_type').notNull(),
    countryCode: text('country_code').notNull(),
    city: text('city').notNull(),
    registrationId: text('registration_id'),
    verificationStatus: text('verification_status').notNull().default('PENDING'), // PENDING | APPROVED | REJECTED
    contactEmail: text('contact_email'),
    certificationsSummary: text('certifications_summary'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_suppliers_tenant').on(t.tenantCompanyId)]
);

// 4. Materials & Fibres
export const materials = pgTable(
  'materials',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    materialCode: text('material_code').notNull(),
    fibreCategory: text('fibre_category').notNull(), // Cotton, Recycled Polyester, Viscose, Linen, Elastane, etc.
    originCountry: text('origin_country').notNull(),
    supplierName: text('supplier_name'),
    batchCode: text('batch_code'),
    organic: boolean('organic').notNull().default(false),
    recycled: boolean('recycled').notNull().default(false),
    certificationRef: text('certification_ref'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_materials_tenant_code').on(t.tenantCompanyId, t.materialCode),
    index('idx_materials_tenant').on(t.tenantCompanyId),
  ]
);

// 5. Products & SKUs
export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    sku: text('sku').notNull(),
    styleNumber: text('style_number').notNull(),
    gtin: text('gtin'),
    name: text('name').notNull(),
    brandName: text('brand_name').notNull(),
    category: text('category').notNull(),
    hsCode: text('hs_code'),
    color: text('color'),
    sizeLabel: text('size_label'),
    weightGrams: numeric('weight_grams', { precision: 10, scale: 2 }).notNull(),
    batchCode: text('batch_code'),
    quantity: integer('quantity').notNull().default(1000),
    countryOfManufacture: text('country_of_manufacture').notNull(),
    manufacturingDate: text('manufacturing_date'),
    status: text('status').notNull().default('DRAFT'), // DRAFT | ACTIVE | ARCHIVED
    careInstructions: text('care_instructions'),
    repairInstructions: text('repair_instructions'),
    recyclingInstructions: text('recycling_instructions'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_products_tenant_sku').on(t.tenantCompanyId, t.sku),
    index('idx_products_tenant').on(t.tenantCompanyId),
  ]
);

// 6. Fibre Compositions (Composition relationship owned by Product)
export const fibreCompositions = pgTable(
  'fibre_compositions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id, { onDelete: 'restrict' }),
    percentage: numeric('percentage', { precision: 5, scale: 2 }).notNull(),
    tierOrigin: text('tier_origin'),
  },
  (t) => [index('idx_fibre_product').on(t.productId)]
);

// 7. Multi-Tier Supply Chain Stages (Tier 4 Farm -> Tier 3 Spinning -> Tier 2 Dyeing/Knitting -> Tier 1 CMT -> Export)
export const supplyChainStages = pgTable(
  'supply_chain_stages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    tier: text('tier').notNull(), // TIER_4 | TIER_3 | TIER_2 | TIER_1 | EXPORT
    processName: text('process_name').notNull(),
    facilityName: text('facility_name').notNull(),
    countryCode: text('country_code').notNull(),
    batchReference: text('batch_reference'),
    transportMode: text('transport_mode'), // SEA_FREIGHT | AIR_FREIGHT | ROAD_TRUCK | RAIL
    distanceKm: numeric('distance_km', { precision: 10, scale: 2 }),
    sequenceOrder: integer('sequence_order').notNull().default(1),
    verified: boolean('verified').notNull().default(false),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_stages_product').on(t.productId),
    index('idx_stages_tenant').on(t.tenantCompanyId),
  ]
);

// 8. Environmental & ESG Records (Carbon Scope 1/2/3, Water, Wastewater ETP, Solid Waste, Energy)
export const environmentalRecords = pgTable(
  'environmental_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    recordType: text('record_type').notNull(), // CARBON | WATER | WASTEWATER | WASTE | ENERGY
    scope: text('scope'), // SCOPE_1 | SCOPE_2 | SCOPE_3 | FACTORY_LEVEL | PRODUCT_LEVEL
    category: text('category').notNull(),
    activityQuantity: numeric('activity_quantity', { precision: 14, scale: 4 }).notNull(),
    activityUnit: text('activity_unit').notNull(),
    emissionFactorUsed: numeric('emission_factor_used', { precision: 14, scale: 6 }),
    co2eKg: numeric('co2e_kg', { precision: 14, scale: 4 }),
    waterLiters: numeric('water_liters', { precision: 14, scale: 2 }),
    recycledPercent: numeric('recycled_percent', { precision: 5, scale: 2 }),
    phLevel: numeric('ph_level', { precision: 4, scale: 2 }),
    bodMgL: numeric('bod_mg_l', { precision: 8, scale: 2 }),
    codMgL: numeric('cod_mg_l', { precision: 8, scale: 2 }),
    tssMgL: numeric('tss_mg_l', { precision: 8, scale: 2 }),
    methodology: text('methodology').notNull(),
    reportingPeriod: text('reporting_period').notNull(),
    verified: boolean('verified').notNull().default(false),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_env_tenant').on(t.tenantCompanyId),
    index('idx_env_product').on(t.productId),
  ]
);

// 9. Social Compliance, Worker Rights, Safety & Governance Records
export const socialComplianceRecords = pgTable(
  'social_compliance_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    facilityName: text('facility_name').notNull(),
    recordType: text('record_type').notNull(), // SOCIAL_AUDIT | WAGE_COMPLIANCE | WORKING_HOURS | SAFETY_INSPECTION | GOVERNANCE
    standardName: text('standard_name').notNull(), // amfori BSCI | WRAP | SA8000 | SMETA | Bangladesh Labour Act | Anti-Bribery Policy
    auditorName: text('auditor_name'),
    auditDate: text('audit_date').notNull(),
    ratingOrMetric: text('rating_or_metric').notNull(),
    findingsSummary: text('findings_summary').notNull(),
    correctiveActionPlan: text('corrective_action_plan'),
    status: text('status').notNull().default('VERIFIED'), // VERIFIED | CAP_IN_PROGRESS | EXPIRED | UNDER_REVIEW
    nextAuditDate: text('next_audit_date'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_social_tenant').on(t.tenantCompanyId)]
);

// 10. Worker Grievances (Confidential & Anonymous Channel — STRICTLY PRIVATE, never exposed in public DPP)
export const workerGrievances = pgTable(
  'worker_grievances',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    referenceCode: text('reference_code').notNull(),
    category: text('category').notNull(), // WAGES | OVERTIME | SAFETY | HARASSMENT | DISCRIMINATION | ASSOCIATION
    severity: text('severity').notNull(), // LOW | MEDIUM | HIGH | CRITICAL
    anonymous: boolean('anonymous').notNull().default(true),
    description: text('description').notNull(),
    status: text('status').notNull().default('OPEN'), // OPEN | INVESTIGATING | RESOLVED | CLOSED
    resolutionNotes: text('resolution_notes'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (t) => [index('idx_grievances_tenant').on(t.tenantCompanyId)]
);

// 11. Chemical Inventory & REACH / MRSL / ZDHC Compliance
export const chemicals = pgTable(
  'chemicals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    chemicalName: text('chemical_name').notNull(),
    casNumber: text('cas_number').notNull(),
    supplierName: text('supplier_name').notNull(),
    usageProcess: text('usage_process').notNull(),
    reachStatus: text('reach_status').notNull(), // COMPLIANT | SVHC_MONITORED | RESTRICTED
    mrslZdhcLevel: text('mrsl_zdhc_level').notNull(), // Level 3 | Level 2 | Level 1 | Non-Conformant
    sdsReference: text('sds_reference'),
    restrictedAlert: boolean('restricted_alert').notNull().default(false),
    monthlyUsageKg: numeric('monthly_usage_kg', { precision: 10, scale: 2 }).notNull().default('0'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_chemicals_tenant').on(t.tenantCompanyId)]
);

// 12. Documents & Certificates (Verification workflow & Expiry tracking)
export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    docType: text('doc_type').notNull(), // CERTIFICATE | TRANSACTION_CERT | LAB_REPORT | AUDIT_REPORT | SDS
    title: text('title').notNull(),
    certificateType: text('certificate_type'), // GOTS | OCS | GRS | OEKO_TEX | BSCI | WRAP | SA8000 | SMETA | SCOPE_CERT | TRANSACTION_CERT
    certificateNumber: text('certificate_number'),
    issuedBy: text('issued_by').notNull(),
    issueDate: text('issue_date'),
    expiryDate: text('expiry_date'),
    verificationStatus: text('verification_status').notNull().default('PENDING'), // PENDING | APPROVED | REJECTED | EXPIRED
    reviewerEmail: text('reviewer_email'),
    reviewerComments: text('reviewer_comments'),
    isPublicSafe: boolean('is_public_safe').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_documents_tenant').on(t.tenantCompanyId),
    index('idx_documents_product').on(t.productId),
  ]
);

// 13. Quality & Durability Testing
export const qualityTests = pgTable(
  'quality_tests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    testType: text('test_type').notNull(), // GSM | COLOUR_FASTNESS | SHRINKAGE | PILLING | SEAM_STRENGTH | ABRASION
    testStandard: text('test_standard').notNull(), // ISO 105-C06 | ASTM D3776 | ISO 12945-2
    measuredValue: text('measured_value').notNull(),
    thresholdSpec: text('threshold_spec').notNull(),
    passed: boolean('passed').notNull().default(true),
    labName: text('lab_name').notNull(),
    testDate: text('test_date').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_quality_product').on(t.productId)]
);

// 14. Digital Product Passports (Persistent UID, Versioning, Public Snapshot, QR/NFC Mapping)
export const digitalProductPassports = pgTable(
  'digital_product_passports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    passportUid: text('passport_uid').notNull().unique(),
    versionNumber: integer('version_number').notNull().default(1),
    status: text('status').notNull().default('PUBLISHED'), // DRAFT | VERIFIED | PUBLISHED | REVOKED
    totalCo2eKg: numeric('total_co2e_kg', { precision: 12, scale: 4 }).notNull().default('0'),
    totalWaterLiters: numeric('total_water_liters', { precision: 12, scale: 2 }).notNull().default('0'),
    nfcTagUid: text('nfc_tag_uid'),
    scanCount: integer('scan_count').notNull().default(0),
    publicPayloadJson: jsonb('public_payload_json').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_dpp_tenant').on(t.tenantCompanyId),
    index('idx_dpp_product').on(t.productId),
  ]
);

// 15. Configurable Regulatory Compliance Engine (Strictly separating Legal, Voluntary, and Buyer specs)
export const regulatoryAssessments = pgTable(
  'regulatory_assessments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    framework: text('framework').notNull(), // EU_ESPR | EU_REACH | BD_LABOUR_ENV | BUYER_SPEC
    requirementClass: text('requirement_class').notNull(), // LEGAL | VOLUNTARY_CERT | BUYER_REQUIREMENT
    ruleCode: text('rule_code').notNull(),
    title: text('title').notNull(),
    status: text('status').notNull().default('IN_PROGRESS'), // COMPLIANT | IN_PROGRESS | GAP_IDENTIFIED | NOT_APPLICABLE
    evidenceNotes: text('evidence_notes'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_reg_tenant').on(t.tenantCompanyId)]
);

// 16. Immutable Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantCompanyId: uuid('tenant_company_id').references(() => companies.id, { onDelete: 'cascade' }),
    actorEmail: text('actor_email').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    details: text('details'),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_audit_tenant').on(t.tenantCompanyId)]
);

// Drizzle Relations
export const companiesRelations = relations(companies, ({ many }) => ({
  users: many(users),
  products: many(products),
  materials: many(materials),
  suppliers: many(suppliers),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  company: one(companies, {
    fields: [products.tenantCompanyId],
    references: [companies.id],
  }),
  compositions: many(fibreCompositions),
  stages: many(supplyChainStages),
  passports: many(digitalProductPassports),
  qualityTests: many(qualityTests),
}));

export const fibreCompositionsRelations = relations(fibreCompositions, ({ one }) => ({
  product: one(products, {
    fields: [fibreCompositions.productId],
    references: [products.id],
  }),
  material: one(materials, {
    fields: [fibreCompositions.materialId],
    references: [materials.id],
  }),
}));
