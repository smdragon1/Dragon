import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  auditLogs,
  chemicals,
  companies,
  digitalProductPassports,
  documents,
  environmentalRecords,
  fibreCompositions,
  materials,
  products,
  qualityTests,
  regulatoryAssessments,
  socialComplianceRecords,
  suppliers,
  supplyChainStages,
  users,
  workerGrievances,
} from './src/db/schema.ts';
import { requireAuth, requireRoles, AuthRequest } from './src/middleware/auth.ts';
import {
  ApiResponse,
  CertificateDomain,
  DigitalProductPassportBuilder,
  DomainError,
  emissionCalculatorFactory,
  erpAdapters,
  ProductIdentifier,
  UserRole,
  VerificationStatus,
} from './src/domain/architecture.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '2mb' }));

// Helper to write immutable audit trail safely
async function recordAudit(
  tenantCompanyId: string,
  actorEmail: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string
) {
  try {
    await db.insert(auditLogs).values({
      tenantCompanyId,
      actorEmail,
      action,
      entityType,
      entityId,
      details,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

function sendRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof z.ZodError) {
    const details = err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return res.status(400).json(ApiResponse.error(details));
  }
  if (err instanceof DomainError) {
    return res.status(err.statusCode).json(ApiResponse.error(err.message));
  }
  console.error(fallbackMessage, err);
  return res.status(500).json(ApiResponse.error(fallbackMessage));
}

// ============================================================================
// PUBLIC CONSUMER DIGITAL PRODUCT PASSPORT ENDPOINTS (NO AUTH REQUIRED)
// Strictly serves curated publicPayloadJson — ZERO private/worker/commercial data
// ============================================================================
app.get('/api/v1/public/passports/:uid', async (req: Request, res: Response) => {
  try {
    const uid = String(req.params.uid || '').trim();
    const [dpp] = await db
      .select()
      .from(digitalProductPassports)
      .where(and(eq(digitalProductPassports.passportUid, uid), eq(digitalProductPassports.status, 'PUBLISHED')))
      .limit(1);

    if (!dpp) {
      return res.status(404).json(ApiResponse.error('Published Digital Product Passport not found'));
    }

    // Increment public scan counter
    const [updated] = await db
      .update(digitalProductPassports)
      .set({ scanCount: sql`${digitalProductPassports.scanCount} + 1` })
      .where(eq(digitalProductPassports.id, dpp.id))
      .returning({ scanCount: digitalProductPassports.scanCount });

    return res.json(
      ApiResponse.ok({
        passportUid: dpp.passportUid,
        versionNumber: dpp.versionNumber,
        status: dpp.status,
        nfcTagUid: dpp.nfcTagUid,
        scanCount: updated?.scanCount ?? dpp.scanCount + 1,
        publishedAt: dpp.publishedAt,
        payload: dpp.publicPayloadJson,
      })
    );
  } catch (err) {
    return sendRouteError(res, err, 'Unable to load public passport');
  }
});

app.get('/api/v1/public/passports/:uid/qr', async (req: Request, res: Response) => {
  try {
    const uid = String(req.params.uid || '').trim();
    const [dpp] = await db
      .select({ passportUid: digitalProductPassports.passportUid })
      .from(digitalProductPassports)
      .where(eq(digitalProductPassports.passportUid, uid))
      .limit(1);

    if (!dpp) {
      return res.status(404).json(ApiResponse.error('Passport not found'));
    }

    const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const publicUrl = `${proto}://${host}/p/${encodeURIComponent(dpp.passportUid)}`;

    const pngBuffer = await QRCode.toBuffer(publicUrl, {
      type: 'png',
      width: 360,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.send(pngBuffer);
  } catch (err) {
    return sendRouteError(res, err, 'Failed to generate QR code');
  }
});

// ============================================================================
// AUTHENTICATED MULTI-TENANT WORKSPACE ENDPOINTS
// ============================================================================
app.get('/api/v1/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantUser!.companyId;
    const team = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        department: users.department,
        active: users.active,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.companyId, tenantId))
      .orderBy(desc(users.createdAt));

    return res.json(ApiResponse.ok({ user: req.tenantUser, team }));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load workspace profile');
  }
});

const updateCompanySchema = z.object({
  legalName: z.string().min(2).max(200),
  companyType: z.string().min(2),
  countryCode: z.string().min(2).max(3),
  city: z.string().max(120).optional().nullable(),
  addressLine: z.string().max(255).optional().nullable(),
  bgmeaOrBkmeaId: z.string().max(80).optional().nullable(),
  brandWebsite: z.string().max(255).optional().nullable(),
});

app.patch('/api/v1/company', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = updateCompanySchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [updated] = await db
      .update(companies)
      .set({
        legalName: parsed.legalName,
        companyType: parsed.companyType,
        countryCode: parsed.countryCode.toUpperCase(),
        city: parsed.city ?? null,
        addressLine: parsed.addressLine ?? null,
        bgmeaOrBkmeaId: parsed.bgmeaOrBkmeaId ?? null,
        brandWebsite: parsed.brandWebsite ?? null,
        updatedAt: new Date(),
      })
      .where(eq(companies.id, tenantId))
      .returning();

    await recordAudit(tenantId, req.tenantUser!.email, 'COMPANY_UPDATED', 'Company', tenantId, `Updated legal profile for ${updated.legalName}`);
    return res.json(ApiResponse.ok(updated, 'Company profile updated'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to update company profile');
  }
});

app.patch('/api/v1/me/role', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const roleSchema = z.object({
      role: z.nativeEnum(UserRole),
      department: z.string().max(100).optional(),
    });
    const parsed = roleSchema.parse(req.body);
    const [updated] = await db
      .update(users)
      .set({
        role: parsed.role,
        department: parsed.department ?? req.tenantUser!.department,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.tenantUser!.id))
      .returning();

    await recordAudit(req.tenantUser!.companyId, req.tenantUser!.email, 'ROLE_UPDATED', 'User', updated.id, `Switched active workspace role to ${parsed.role}`);
    return res.json(ApiResponse.ok(updated, 'Workspace role updated'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to update role');
  }
});

// ============================================================================
// EXECUTIVE DASHBOARD AGGREGATIONS (100% LIVE POSTGRESQL DATA)
// ============================================================================
app.get('/api/v1/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantUser!.companyId;
    const [
      allProducts,
      allPassports,
      allSuppliers,
      allEnv,
      allDocs,
      allSocial,
      allGrievances,
      allChemicals,
      allReg,
      recentAudit,
    ] = await Promise.all([
      db.select().from(products).where(eq(products.tenantCompanyId, tenantId)),
      db.select().from(digitalProductPassports).where(eq(digitalProductPassports.tenantCompanyId, tenantId)),
      db.select().from(suppliers).where(eq(suppliers.tenantCompanyId, tenantId)),
      db.select().from(environmentalRecords).where(eq(environmentalRecords.tenantCompanyId, tenantId)),
      db.select().from(documents).where(eq(documents.tenantCompanyId, tenantId)),
      db.select().from(socialComplianceRecords).where(eq(socialComplianceRecords.tenantCompanyId, tenantId)),
      db.select().from(workerGrievances).where(eq(workerGrievances.tenantCompanyId, tenantId)),
      db.select().from(chemicals).where(eq(chemicals.tenantCompanyId, tenantId)),
      db.select().from(regulatoryAssessments).where(eq(regulatoryAssessments.tenantCompanyId, tenantId)),
      db.select().from(auditLogs).where(eq(auditLogs.tenantCompanyId, tenantId)).orderBy(desc(auditLogs.occurredAt)).limit(8),
    ]);

    const carbonByScope = ['SCOPE_1', 'SCOPE_2', 'SCOPE_3'].map((scope) => {
      const total = allEnv
        .filter((r) => r.recordType === 'CARBON' && r.scope === scope)
        .reduce((acc, r) => acc + Number(r.co2eKg || 0), 0);
      return {
        scope: scope.replace('_', ' '),
        co2eKg: Number(total.toFixed(2)),
      };
    });

    const totalProductCo2e = carbonByScope.reduce((acc, s) => acc + s.co2eKg, 0);
    const waterRecords = allEnv.filter((r) => r.recordType === 'WATER');
    const avgRecycledWater =
      waterRecords.length > 0
        ? Number((waterRecords.reduce((a, r) => a + Number(r.recycledPercent || 0), 0) / waterRecords.length).toFixed(1))
        : 0;

    const totalScans = allPassports.reduce((acc, p) => acc + p.scanCount, 0);
    const pendingDocs = allDocs.filter((d) => d.verificationStatus === 'PENDING').length;
    const openGrievances = allGrievances.filter((g) => g.status === 'OPEN' || g.status === 'INVESTIGATING').length;
    const restrictedChemAlerts = allChemicals.filter((c) => c.restrictedAlert).length;
    const compliantRules = allReg.filter((r) => r.status === 'COMPLIANT').length;

    return res.json(
      ApiResponse.ok({
        kpis: {
          totalProducts: allProducts.length,
          activeProducts: allProducts.filter((p) => p.status === 'ACTIVE').length,
          publishedPassports: allPassports.filter((p) => p.status === 'PUBLISHED').length,
          totalQrScans: totalScans,
          verifiedSuppliers: allSuppliers.filter((s) => s.verificationStatus === 'APPROVED').length,
          totalSuppliers: allSuppliers.length,
          trackedCo2eKg: Number(totalProductCo2e.toFixed(2)),
          avgRecycledWaterPercent: avgRecycledWater,
          pendingVerifications: pendingDocs,
          openGrievances,
          restrictedChemAlerts,
          regulatoryCompliantCount: compliantRules,
          regulatoryTotalCount: allReg.length,
          socialAuditsCount: allSocial.length,
        },
        carbonByScope,
        waterByProduct: waterRecords.map((w) => {
          const prod = allProducts.find((p) => p.id === w.productId);
          return {
            name: prod ? prod.sku : w.category.slice(0, 18),
            waterLiters: Number(w.waterLiters || 0),
            recycledPercent: Number(w.recycledPercent || 0),
          };
        }),
        expiringDocuments: allDocs
          .filter((d) => d.expiryDate)
          .sort((a, b) => (a.expiryDate || '').localeCompare(b.expiryDate || ''))
          .slice(0, 5),
        recentAudit,
      })
    );
  } catch (err) {
    return sendRouteError(res, err, 'Failed to compute dashboard analytics');
  }
});

// ============================================================================
// PRODUCTS & FIBRE COMPOSITIONS
// ============================================================================
app.get('/api/v1/products', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantUser!.companyId;
    const [prodList, compList, matList, dppList, stageList] = await Promise.all([
      db.select().from(products).where(eq(products.tenantCompanyId, tenantId)).orderBy(desc(products.createdAt)),
      db.select().from(fibreCompositions),
      db.select().from(materials).where(eq(materials.tenantCompanyId, tenantId)),
      db.select().from(digitalProductPassports).where(eq(digitalProductPassports.tenantCompanyId, tenantId)),
      db.select().from(supplyChainStages).where(eq(supplyChainStages.tenantCompanyId, tenantId)),
    ]);

    const matMap = new Map(matList.map((m) => [m.id, m]));
    const enriched = prodList.map((p) => {
      const comps = compList
        .filter((c) => c.productId === p.id)
        .map((c) => ({
          id: c.id,
          materialId: c.materialId,
          materialName: matMap.get(c.materialId)?.name || 'Unknown Material',
          fibreCategory: matMap.get(c.materialId)?.fibreCategory || 'Fibre',
          originCountry: matMap.get(c.materialId)?.originCountry || 'BGD',
          organic: matMap.get(c.materialId)?.organic || false,
          recycled: matMap.get(c.materialId)?.recycled || false,
          percentage: Number(c.percentage),
          tierOrigin: c.tierOrigin,
        }));
      const latestPassport = dppList
        .filter((d) => d.productId === p.id)
        .sort((a, b) => b.versionNumber - a.versionNumber)[0];
      const stageCount = stageList.filter((s) => s.productId === p.id).length;

      return {
        ...p,
        weightGrams: Number(p.weightGrams),
        compositions: comps,
        compositionTotal: Number(comps.reduce((sum, c) => sum + c.percentage, 0).toFixed(2)),
        latestPassportUid: latestPassport?.passportUid ?? null,
        stageCount,
      };
    });

    return res.json(ApiResponse.ok(enriched));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load products');
  }
});

const createProductSchema = z.object({
  sku: z.string().min(2).max(80),
  styleNumber: z.string().min(2).max(80),
  gtin: z.string().max(32).optional().nullable(),
  name: z.string().min(2).max(200),
  brandName: z.string().min(2).max(160),
  category: z.string().min(2).max(100),
  hsCode: z.string().max(24).optional().nullable(),
  color: z.string().max(80).optional().nullable(),
  sizeLabel: z.string().max(60).optional().nullable(),
  weightGrams: z.coerce.number().positive(),
  batchCode: z.string().max(80).optional().nullable(),
  quantity: z.coerce.number().int().positive().default(1000),
  countryOfManufacture: z.string().min(2).max(3).default('BGD'),
  manufacturingDate: z.string().optional().nullable(),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).default('ACTIVE'),
  careInstructions: z.string().optional().nullable(),
  repairInstructions: z.string().optional().nullable(),
  recyclingInstructions: z.string().optional().nullable(),
  compositions: z
    .array(
      z.object({
        materialId: z.string().uuid(),
        percentage: z.coerce.number().gt(0).lte(100),
        tierOrigin: z.string().optional(),
      })
    )
    .optional(),
});

app.post('/api/v1/products', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createProductSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;

    if (parsed.compositions && parsed.compositions.length > 0) {
      const total = parsed.compositions.reduce((acc, c) => acc + c.percentage, 0);
      if (Math.abs(total - 100) > 0.01) {
        return res.status(400).json(ApiResponse.error(`Fibre composition must total exactly 100% (got ${total}%)`));
      }
    }

    const [created] = await db
      .insert(products)
      .values({
        tenantCompanyId: tenantId,
        sku: parsed.sku.trim().toUpperCase(),
        styleNumber: parsed.styleNumber.trim().toUpperCase(),
        gtin: parsed.gtin || null,
        name: parsed.name.trim(),
        brandName: parsed.brandName.trim(),
        category: parsed.category.trim(),
        hsCode: parsed.hsCode || null,
        color: parsed.color || null,
        sizeLabel: parsed.sizeLabel || null,
        weightGrams: parsed.weightGrams.toFixed(2),
        batchCode: parsed.batchCode || null,
        quantity: parsed.quantity,
        countryOfManufacture: parsed.countryOfManufacture.toUpperCase(),
        manufacturingDate: parsed.manufacturingDate || new Date().toISOString().slice(0, 10),
        status: parsed.status,
        careInstructions: parsed.careInstructions || null,
        repairInstructions: parsed.repairInstructions || null,
        recyclingInstructions: parsed.recyclingInstructions || null,
      })
      .returning();

    if (parsed.compositions && parsed.compositions.length > 0) {
      await db.insert(fibreCompositions).values(
        parsed.compositions.map((c) => ({
          productId: created.id,
          materialId: c.materialId,
          percentage: c.percentage.toFixed(2),
          tierOrigin: c.tierOrigin || null,
        }))
      );
    }

    await recordAudit(tenantId, req.tenantUser!.email, 'PRODUCT_CREATED', 'Product', created.id, `Created SKU ${created.sku} — ${created.name}`);
    return res.status(201).json(ApiResponse.ok(created, 'Product created'));
  } catch (err: any) {
    if (err?.code === '23505') {
      return res.status(409).json(ApiResponse.error('A product with this SKU already exists in your company'));
    }
    return sendRouteError(res, err, 'Failed to create product');
  }
});

// ============================================================================
// MATERIALS & SUPPLIERS
// ============================================================================
app.get('/api/v1/materials', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(materials)
      .where(eq(materials.tenantCompanyId, req.tenantUser!.companyId))
      .orderBy(desc(materials.createdAt));
    return res.json(ApiResponse.ok(list));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load materials');
  }
});

const createMaterialSchema = z.object({
  name: z.string().min(2).max(160),
  materialCode: z.string().min(2).max(60),
  fibreCategory: z.string().min(2).max(80),
  originCountry: z.string().min(2).max(3),
  supplierName: z.string().max(160).optional().nullable(),
  batchCode: z.string().max(80).optional().nullable(),
  organic: z.boolean().default(false),
  recycled: z.boolean().default(false),
  certificationRef: z.string().max(120).optional().nullable(),
});

app.post('/api/v1/materials', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createMaterialSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [created] = await db
      .insert(materials)
      .values({
        tenantCompanyId: tenantId,
        name: parsed.name,
        materialCode: parsed.materialCode.trim().toUpperCase(),
        fibreCategory: parsed.fibreCategory,
        originCountry: parsed.originCountry.toUpperCase(),
        supplierName: parsed.supplierName || null,
        batchCode: parsed.batchCode || null,
        organic: parsed.organic,
        recycled: parsed.recycled,
        certificationRef: parsed.certificationRef || null,
      })
      .returning();

    await recordAudit(tenantId, req.tenantUser!.email, 'MATERIAL_CREATED', 'Material', created.id, `Registered material ${created.materialCode}`);
    return res.status(201).json(ApiResponse.ok(created, 'Material registered'));
  } catch (err: any) {
    if (err?.code === '23505') {
      return res.status(409).json(ApiResponse.error('Material code already exists for this company'));
    }
    return sendRouteError(res, err, 'Failed to register material');
  }
});

app.get('/api/v1/suppliers', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(suppliers)
      .where(eq(suppliers.tenantCompanyId, req.tenantUser!.companyId))
      .orderBy(desc(suppliers.createdAt));
    return res.json(ApiResponse.ok(list));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load suppliers');
  }
});

const createSupplierSchema = z.object({
  name: z.string().min(2).max(200),
  tier: z.enum(['TIER_1', 'TIER_2', 'TIER_3', 'TIER_4']),
  facilityType: z.string().min(2).max(160),
  countryCode: z.string().min(2).max(3),
  city: z.string().min(2).max(120),
  registrationId: z.string().max(80).optional().nullable(),
  contactEmail: z.string().email().optional().or(z.literal('')),
  certificationsSummary: z.string().max(255).optional().nullable(),
});

app.post('/api/v1/suppliers', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createSupplierSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [created] = await db
      .insert(suppliers)
      .values({
        tenantCompanyId: tenantId,
        name: parsed.name,
        tier: parsed.tier,
        facilityType: parsed.facilityType,
        countryCode: parsed.countryCode.toUpperCase(),
        city: parsed.city,
        registrationId: parsed.registrationId || null,
        contactEmail: parsed.contactEmail || null,
        certificationsSummary: parsed.certificationsSummary || null,
        verificationStatus: 'PENDING',
      })
      .returning();

    await recordAudit(tenantId, req.tenantUser!.email, 'SUPPLIER_ADDED', 'Supplier', created.id, `Added ${created.tier} supplier ${created.name}`);
    return res.status(201).json(ApiResponse.ok(created, 'Supplier added'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to create supplier');
  }
});

app.patch('/api/v1/suppliers/:id/verify', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const statusSchema = z.object({ verificationStatus: z.enum(['APPROVED', 'REJECTED', 'PENDING']) });
    const parsed = statusSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [updated] = await db
      .update(suppliers)
      .set({ verificationStatus: parsed.verificationStatus })
      .where(and(eq(suppliers.id, String(req.params.id)), eq(suppliers.tenantCompanyId, tenantId)))
      .returning();

    if (!updated) return res.status(404).json(ApiResponse.error('Supplier not found'));
    await recordAudit(tenantId, req.tenantUser!.email, 'SUPPLIER_VERIFIED', 'Supplier', updated.id, `Set ${updated.name} status to ${parsed.verificationStatus}`);
    return res.json(ApiResponse.ok(updated, 'Supplier status updated'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to update supplier status');
  }
});

// ============================================================================
// MULTI-TIER SUPPLY CHAIN TRACEABILITY
// ============================================================================
app.get('/api/v1/supply-chain', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantUser!.companyId;
    const productIdFilter = req.query.productId ? String(req.query.productId) : null;
    const allStages = await db
      .select()
      .from(supplyChainStages)
      .where(
        productIdFilter
          ? and(eq(supplyChainStages.tenantCompanyId, tenantId), eq(supplyChainStages.productId, productIdFilter))
          : eq(supplyChainStages.tenantCompanyId, tenantId)
      )
      .orderBy(supplyChainStages.sequenceOrder);

    return res.json(ApiResponse.ok(allStages));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load supply chain stages');
  }
});

const createStageSchema = z.object({
  productId: z.string().uuid(),
  tier: z.enum(['TIER_4', 'TIER_3', 'TIER_2', 'TIER_1', 'EXPORT']),
  processName: z.string().min(2).max(160),
  facilityName: z.string().min(2).max(200),
  countryCode: z.string().min(2).max(3),
  batchReference: z.string().max(100).optional().nullable(),
  transportMode: z.enum(['SEA_FREIGHT', 'AIR_FREIGHT', 'ROAD_TRUCK', 'RAIL']).optional().nullable(),
  distanceKm: z.coerce.number().nonnegative().optional().nullable(),
  sequenceOrder: z.coerce.number().int().positive().default(1),
  verified: z.boolean().default(false),
  notes: z.string().optional().nullable(),
});

app.post('/api/v1/supply-chain', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createStageSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;

    // Verify product belongs to tenant
    const [prod] = await db
      .select({ id: products.id, sku: products.sku })
      .from(products)
      .where(and(eq(products.id, parsed.productId), eq(products.tenantCompanyId, tenantId)))
      .limit(1);
    if (!prod) return res.status(404).json(ApiResponse.error('Product not found in your company'));

    const [created] = await db
      .insert(supplyChainStages)
      .values({
        tenantCompanyId: tenantId,
        productId: parsed.productId,
        tier: parsed.tier,
        processName: parsed.processName,
        facilityName: parsed.facilityName,
        countryCode: parsed.countryCode.toUpperCase(),
        batchReference: parsed.batchReference || null,
        transportMode: parsed.transportMode || null,
        distanceKm: parsed.distanceKm != null ? parsed.distanceKm.toFixed(2) : null,
        sequenceOrder: parsed.sequenceOrder,
        verified: parsed.verified,
        notes: parsed.notes || null,
      })
      .returning();

    await recordAudit(tenantId, req.tenantUser!.email, 'SUPPLY_STAGE_LOGGED', 'SupplyChainStage', created.id, `Logged ${created.tier} stage (${created.processName}) for SKU ${prod.sku}`);
    return res.status(201).json(ApiResponse.ok(created, 'Supply chain stage added'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to log supply chain stage');
  }
});

// ============================================================================
// ESG & ENVIRONMENTAL MANAGEMENT (CARBON STRATEGY, WATER, ETP, WASTE, ENERGY)
// ============================================================================
app.get('/api/v1/environmental', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(environmentalRecords)
      .where(eq(environmentalRecords.tenantCompanyId, req.tenantUser!.companyId))
      .orderBy(desc(environmentalRecords.createdAt));
    return res.json(ApiResponse.ok(list));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load environmental records');
  }
});

const calculateCarbonSchema = z.object({
  strategyType: z.enum(['SCOPE_1_FUEL', 'SCOPE_2_ELECTRICITY', 'SCOPE_3_TRANSPORT']),
  subType: z.string().optional(),
  activityQuantity: z.coerce.number().positive(),
  activityUnit: z.string().min(1),
  category: z.string().min(2),
  reportingPeriod: z.string().min(2),
  productId: z.string().uuid().optional().nullable(),
  notes: z.string().optional().nullable(),
  persist: z.boolean().default(true),
});

app.post('/api/v1/environmental/calculate-carbon', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = calculateCarbonSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;

    // Strategy + Factory Pattern execution
    const calculator = emissionCalculatorFactory.getCalculator(parsed.strategyType);
    const result = calculator.calculate(parsed.activityQuantity, parsed.subType);

    if (!parsed.persist) {
      return res.json(ApiResponse.ok({ calculation: result, record: null }));
    }

    const [created] = await db
      .insert(environmentalRecords)
      .values({
        tenantCompanyId: tenantId,
        productId: parsed.productId || null,
        recordType: 'CARBON',
        scope: result.scope,
        category: parsed.category,
        activityQuantity: parsed.activityQuantity.toFixed(4),
        activityUnit: parsed.activityUnit,
        emissionFactorUsed: result.emissionFactor.toFixed(6),
        co2eKg: result.co2eKg.toFixed(4),
        methodology: result.methodology,
        reportingPeriod: parsed.reportingPeriod,
        verified: true,
        notes: parsed.notes || null,
      })
      .returning();

    await recordAudit(tenantId, req.tenantUser!.email, 'CARBON_RECORDED', 'EnvironmentalRecord', created.id, `Calculated ${result.co2eKg} kg CO2e (${result.scope}) via ${parsed.strategyType}`);
    return res.status(201).json(ApiResponse.ok({ calculation: result, record: created }, 'Carbon emission calculated & saved'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to calculate carbon emission');
  }
});

const createEnvRecordSchema = z.object({
  recordType: z.enum(['WATER', 'WASTEWATER', 'WASTE', 'ENERGY']),
  scope: z.string().default('FACTORY_LEVEL'),
  productId: z.string().uuid().optional().nullable(),
  category: z.string().min(2),
  activityQuantity: z.coerce.number().nonnegative(),
  activityUnit: z.string().min(1),
  waterLiters: z.coerce.number().nonnegative().optional().nullable(),
  recycledPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  phLevel: z.coerce.number().min(0).max(14).optional().nullable(),
  bodMgL: z.coerce.number().nonnegative().optional().nullable(),
  codMgL: z.coerce.number().nonnegative().optional().nullable(),
  tssMgL: z.coerce.number().nonnegative().optional().nullable(),
  methodology: z.string().min(2),
  reportingPeriod: z.string().min(2),
  notes: z.string().optional().nullable(),
});

app.post('/api/v1/environmental', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createEnvRecordSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [created] = await db
      .insert(environmentalRecords)
      .values({
        tenantCompanyId: tenantId,
        productId: parsed.productId || null,
        recordType: parsed.recordType,
        scope: parsed.scope,
        category: parsed.category,
        activityQuantity: parsed.activityQuantity.toFixed(4),
        activityUnit: parsed.activityUnit,
        waterLiters: parsed.waterLiters != null ? parsed.waterLiters.toFixed(2) : null,
        recycledPercent: parsed.recycledPercent != null ? parsed.recycledPercent.toFixed(2) : null,
        phLevel: parsed.phLevel != null ? parsed.phLevel.toFixed(2) : null,
        bodMgL: parsed.bodMgL != null ? parsed.bodMgL.toFixed(2) : null,
        codMgL: parsed.codMgL != null ? parsed.codMgL.toFixed(2) : null,
        tssMgL: parsed.tssMgL != null ? parsed.tssMgL.toFixed(2) : null,
        methodology: parsed.methodology,
        reportingPeriod: parsed.reportingPeriod,
        verified: false,
        notes: parsed.notes || null,
      })
      .returning();

    await recordAudit(tenantId, req.tenantUser!.email, 'ESG_RECORD_ADDED', 'EnvironmentalRecord', created.id, `Logged ${created.recordType}: ${created.category}`);
    return res.status(201).json(ApiResponse.ok(created, 'Environmental record logged'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to save environmental record');
  }
});

// ============================================================================
// SOCIAL COMPLIANCE, WORKER RIGHTS, SAFETY & CONFIDENTIAL GRIEVANCES
// ============================================================================
app.get('/api/v1/social', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantUser!.companyId;
    const [records, grievances] = await Promise.all([
      db.select().from(socialComplianceRecords).where(eq(socialComplianceRecords.tenantCompanyId, tenantId)).orderBy(desc(socialComplianceRecords.createdAt)),
      db.select().from(workerGrievances).where(eq(workerGrievances.tenantCompanyId, tenantId)).orderBy(desc(workerGrievances.submittedAt)),
    ]);
    return res.json(ApiResponse.ok({ records, grievances }));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load social compliance data');
  }
});

const createSocialSchema = z.object({
  facilityName: z.string().min(2),
  recordType: z.enum(['SOCIAL_AUDIT', 'WAGE_COMPLIANCE', 'WORKING_HOURS', 'SAFETY_INSPECTION', 'GOVERNANCE']),
  standardName: z.string().min(2),
  auditorName: z.string().optional().nullable(),
  auditDate: z.string().min(4),
  ratingOrMetric: z.string().min(1),
  findingsSummary: z.string().min(4),
  correctiveActionPlan: z.string().optional().nullable(),
  status: z.enum(['VERIFIED', 'CAP_IN_PROGRESS', 'EXPIRED', 'UNDER_REVIEW']).default('VERIFIED'),
  nextAuditDate: z.string().optional().nullable(),
});

app.post('/api/v1/social', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createSocialSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [created] = await db
      .insert(socialComplianceRecords)
      .values({
        tenantCompanyId: tenantId,
        ...parsed,
        auditorName: parsed.auditorName || null,
        correctiveActionPlan: parsed.correctiveActionPlan || null,
        nextAuditDate: parsed.nextAuditDate || null,
      })
      .returning();

    await recordAudit(tenantId, req.tenantUser!.email, 'SOCIAL_RECORD_ADDED', 'SocialCompliance', created.id, `Logged ${created.standardName} (${created.recordType})`);
    return res.status(201).json(ApiResponse.ok(created, 'Social compliance record saved'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to create social record');
  }
});

const createGrievanceSchema = z.object({
  category: z.enum(['WAGES', 'OVERTIME', 'SAFETY', 'HARASSMENT', 'DISCRIMINATION', 'ASSOCIATION']),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  anonymous: z.boolean().default(true),
  description: z.string().min(8),
});

app.post('/api/v1/grievances', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createGrievanceSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const referenceCode = `GRV-${new Date().getFullYear()}-${crypto.randomInt(100, 999)}`;
    const [created] = await db
      .insert(workerGrievances)
      .values({
        tenantCompanyId: tenantId,
        referenceCode,
        category: parsed.category,
        severity: parsed.severity,
        anonymous: parsed.anonymous,
        description: parsed.description,
        status: 'OPEN',
      })
      .returning();

    await recordAudit(tenantId, parsed.anonymous ? 'ANONYMOUS_CHANNEL' : req.tenantUser!.email, 'GRIEVANCE_SUBMITTED', 'WorkerGrievance', created.referenceCode, `Logged confidential grievance (${created.category} / ${created.severity})`);
    return res.status(201).json(ApiResponse.ok(created, 'Confidential grievance logged'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to log grievance');
  }
});

app.patch('/api/v1/grievances/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const patchSchema = z.object({
      status: z.enum(['OPEN', 'INVESTIGATING', 'RESOLVED', 'CLOSED']),
      resolutionNotes: z.string().optional().nullable(),
    });
    const parsed = patchSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [updated] = await db
      .update(workerGrievances)
      .set({
        status: parsed.status,
        resolutionNotes: parsed.resolutionNotes ?? null,
        resolvedAt: parsed.status === 'RESOLVED' || parsed.status === 'CLOSED' ? new Date() : null,
      })
      .where(and(eq(workerGrievances.id, String(req.params.id)), eq(workerGrievances.tenantCompanyId, tenantId)))
      .returning();

    if (!updated) return res.status(404).json(ApiResponse.error('Grievance record not found'));
    await recordAudit(tenantId, req.tenantUser!.email, 'GRIEVANCE_UPDATED', 'WorkerGrievance', updated.referenceCode, `Updated status to ${parsed.status}`);
    return res.json(ApiResponse.ok(updated, 'Grievance status updated'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to update grievance');
  }
});

// ============================================================================
// CHEMICAL COMPLIANCE (CAS / REACH / ZDHC MRSL) & QUALITY TESTING
// ============================================================================
app.get('/api/v1/chemicals', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(chemicals)
      .where(eq(chemicals.tenantCompanyId, req.tenantUser!.companyId))
      .orderBy(desc(chemicals.createdAt));
    return res.json(ApiResponse.ok(list));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load chemical inventory');
  }
});

const createChemicalSchema = z.object({
  chemicalName: z.string().min(2),
  casNumber: z.string().min(3),
  supplierName: z.string().min(2),
  usageProcess: z.string().min(2),
  reachStatus: z.enum(['COMPLIANT', 'SVHC_MONITORED', 'RESTRICTED']),
  mrslZdhcLevel: z.enum(['Level 3', 'Level 2', 'Level 1', 'Non-Conformant']),
  sdsReference: z.string().optional().nullable(),
  monthlyUsageKg: z.coerce.number().nonnegative().default(0),
});

app.post('/api/v1/chemicals', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createChemicalSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const restrictedAlert = parsed.reachStatus !== 'COMPLIANT' || parsed.mrslZdhcLevel === 'Non-Conformant';
    const [created] = await db
      .insert(chemicals)
      .values({
        tenantCompanyId: tenantId,
        chemicalName: parsed.chemicalName,
        casNumber: parsed.casNumber,
        supplierName: parsed.supplierName,
        usageProcess: parsed.usageProcess,
        reachStatus: parsed.reachStatus,
        mrslZdhcLevel: parsed.mrslZdhcLevel,
        sdsReference: parsed.sdsReference || null,
        restrictedAlert,
        monthlyUsageKg: parsed.monthlyUsageKg.toFixed(2),
      })
      .returning();

    await recordAudit(tenantId, req.tenantUser!.email, 'CHEMICAL_LOGGED', 'Chemical', created.id, `Added ${created.chemicalName} (CAS ${created.casNumber})`);
    return res.status(201).json(ApiResponse.ok(created, 'Chemical added to MRSL inventory'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to add chemical');
  }
});

app.get('/api/v1/quality-tests', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(qualityTests)
      .where(eq(qualityTests.tenantCompanyId, req.tenantUser!.companyId))
      .orderBy(desc(qualityTests.createdAt));
    return res.json(ApiResponse.ok(list));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load quality tests');
  }
});

const createQualityTestSchema = z.object({
  productId: z.string().uuid(),
  testType: z.string().min(2),
  testStandard: z.string().min(2),
  measuredValue: z.string().min(1),
  thresholdSpec: z.string().min(1),
  passed: z.boolean().default(true),
  labName: z.string().min(2),
  testDate: z.string().min(4),
});

app.post('/api/v1/quality-tests', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createQualityTestSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [created] = await db
      .insert(qualityTests)
      .values({
        tenantCompanyId: tenantId,
        ...parsed,
      })
      .returning();
    await recordAudit(tenantId, req.tenantUser!.email, 'QUALITY_TEST_LOGGED', 'QualityTest', created.id, `Logged ${created.testType} (${created.passed ? 'PASS' : 'FAIL'})`);
    return res.status(201).json(ApiResponse.ok(created, 'Quality test recorded'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to log quality test');
  }
});

// ============================================================================
// CERTIFICATES, DOCUMENTS & VERIFICATION WORKFLOW
// ============================================================================
app.get('/api/v1/documents', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(documents)
      .where(eq(documents.tenantCompanyId, req.tenantUser!.companyId))
      .orderBy(desc(documents.createdAt));

    const enriched = list.map((doc) => {
      const domain = new CertificateDomain(doc.verificationStatus as VerificationStatus, doc.expiryDate);
      return {
        ...doc,
        validForExport: domain.isValidForExport(),
      };
    });
    return res.json(ApiResponse.ok(enriched));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load documents');
  }
});

const createDocSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  docType: z.enum(['CERTIFICATE', 'TRANSACTION_CERT', 'LAB_REPORT', 'AUDIT_REPORT', 'SDS']),
  title: z.string().min(3),
  certificateType: z.string().optional().nullable(),
  certificateNumber: z.string().optional().nullable(),
  issuedBy: z.string().min(2),
  issueDate: z.string().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  isPublicSafe: z.boolean().default(true),
});

app.post('/api/v1/documents', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createDocSchema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [created] = await db
      .insert(documents)
      .values({
        tenantCompanyId: tenantId,
        productId: parsed.productId || null,
        docType: parsed.docType,
        title: parsed.title,
        certificateType: parsed.certificateType || null,
        certificateNumber: parsed.certificateNumber || null,
        issuedBy: parsed.issuedBy,
        issueDate: parsed.issueDate || new Date().toISOString().slice(0, 10),
        expiryDate: parsed.expiryDate || null,
        verificationStatus: 'PENDING',
        isPublicSafe: parsed.isPublicSafe,
      })
      .returning();

    await recordAudit(tenantId, req.tenantUser!.email, 'DOCUMENT_SUBMITTED', 'Document', created.id, `Submitted ${created.title} for verification`);
    return res.status(201).json(ApiResponse.ok(created, 'Document submitted for verification'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to submit document');
  }
});

app.patch(
  '/api/v1/documents/:id/verify',
  requireAuth,
  requireRoles(UserRole.COMPANY_ADMIN, UserRole.COMPLIANCE_MANAGER, UserRole.AUDITOR, UserRole.BRAND_ADMIN),
  async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        verificationStatus: z.enum(['APPROVED', 'REJECTED']),
        reviewerComments: z.string().min(2),
      });
      const parsed = schema.parse(req.body);
      const tenantId = req.tenantUser!.companyId;

      const [updated] = await db
        .update(documents)
        .set({
          verificationStatus: parsed.verificationStatus,
          reviewerEmail: req.tenantUser!.email,
          reviewerComments: parsed.reviewerComments,
        })
        .where(and(eq(documents.id, String(req.params.id)), eq(documents.tenantCompanyId, tenantId)))
        .returning();

      if (!updated) return res.status(404).json(ApiResponse.error('Document not found'));
      await recordAudit(
        tenantId,
        req.tenantUser!.email,
        `DOCUMENT_${parsed.verificationStatus}`,
        'Document',
        updated.id,
        `${parsed.verificationStatus} "${updated.title}" — ${parsed.reviewerComments}`
      );
      return res.json(ApiResponse.ok(updated, `Document ${parsed.verificationStatus.toLowerCase()}`));
    } catch (err) {
      return sendRouteError(res, err, 'Failed to verify document');
    }
  }
);

// ============================================================================
// DIGITAL PRODUCT PASSPORT ENGINE & QR / NFC MANAGEMENT
// ============================================================================
app.get('/api/v1/passports', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantUser!.companyId;
    const list = await db
      .select()
      .from(digitalProductPassports)
      .where(eq(digitalProductPassports.tenantCompanyId, tenantId))
      .orderBy(desc(digitalProductPassports.createdAt));
    return res.json(ApiResponse.ok(list));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load Digital Product Passports');
  }
});

app.post('/api/v1/passports/generate/:productId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantUser!.companyId;
    const productId = String(req.params.productId);
    const nfcTagUid = req.body?.nfcTagUid ? String(req.body.nfcTagUid).trim() : null;

    const [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.tenantCompanyId, tenantId)))
      .limit(1);

    if (!product) return res.status(404).json(ApiResponse.error('Product not found'));

    const [comps, tenantMats, stages, envRecs, docs, tests, existingPassports] = await Promise.all([
      db.select().from(fibreCompositions).where(eq(fibreCompositions.productId, productId)),
      db.select().from(materials).where(eq(materials.tenantCompanyId, tenantId)),
      db.select().from(supplyChainStages).where(and(eq(supplyChainStages.productId, productId), eq(supplyChainStages.tenantCompanyId, tenantId))).orderBy(supplyChainStages.sequenceOrder),
      db.select().from(environmentalRecords).where(and(eq(environmentalRecords.productId, productId), eq(environmentalRecords.tenantCompanyId, tenantId))),
      db.select().from(documents).where(eq(documents.tenantCompanyId, tenantId)),
      db.select().from(qualityTests).where(and(eq(qualityTests.productId, productId), eq(qualityTests.tenantCompanyId, tenantId))),
      db.select().from(digitalProductPassports).where(and(eq(digitalProductPassports.productId, productId), eq(digitalProductPassports.tenantCompanyId, tenantId))),
    ]);

    const matMap = new Map(tenantMats.map((m) => [m.id, m]));
    const nextVersion = existingPassports.reduce((max, p) => Math.max(max, p.versionNumber), 0) + 1;
    const shortToken = crypto.randomBytes(2).toString('hex').toUpperCase();
    const uid = new ProductIdentifier(product.sku, product.styleNumber, product.gtin ?? undefined).formatPassportUid(shortToken);

    const totalCo2e = envRecs
      .filter((e) => e.recordType === 'CARBON')
      .reduce((acc, e) => acc + Number(e.co2eKg || 0), 0);
    const totalWater = envRecs
      .filter((e) => e.recordType === 'WATER')
      .reduce((acc, e) => acc + Number(e.waterLiters || 0), 0);

    // Strictly curate ONLY verified & public-safe certificates
    const verifiedPublicCerts = docs
      .filter((d) => {
        if (!d.isPublicSafe) return false;
        if (d.productId && d.productId !== productId) return false;
        const domain = new CertificateDomain(d.verificationStatus as VerificationStatus, d.expiryDate);
        return domain.isValidForExport();
      })
      .map((d) => ({
        certificateType: d.certificateType || d.docType,
        certificateNumber: d.certificateNumber,
        issuedBy: d.issuedBy,
        expiryDate: d.expiryDate,
      }));

    const company = req.tenantUser!.company;
    const publicPayload = new DigitalProductPassportBuilder()
      .withIdentity({
        passportUid: uid,
        versionNumber: nextVersion,
        productName: product.name,
        brandName: product.brandName,
        sku: product.sku,
        styleNumber: product.styleNumber,
        gtin: product.gtin,
        category: product.category,
        color: product.color,
        sizeLabel: product.sizeLabel,
        weightGrams: Number(product.weightGrams),
        batchCode: product.batchCode,
        countryOfManufacture: product.countryOfManufacture,
        manufacturingDate: product.manufacturingDate,
      })
      .withManufacturer(company.legalName, company.city, company.bgmeaOrBkmeaId)
      .withEnvironmentalFootprint(totalCo2e, totalWater)
      .withMaterials(
        comps.map((c) => {
          const mat = matMap.get(c.materialId);
          return {
            name: mat?.name || 'Verified Textile Fibre',
            fibreCategory: mat?.fibreCategory || 'Fibre',
            percentage: Number(c.percentage),
            originCountry: mat?.originCountry || product.countryOfManufacture,
            organic: mat?.organic || false,
            recycled: mat?.recycled || false,
          };
        })
      )
      .withSupplyChain(
        stages.map((s) => ({
          tier: s.tier,
          processName: s.processName,
          facilityName: s.facilityName,
          countryCode: s.countryCode,
          verified: s.verified,
        }))
      )
      .withVerifiedCertificates(verifiedPublicCerts)
      .withQualityTests(
        tests.map((t) => ({
          testType: t.testType,
          testStandard: t.testStandard,
          measuredValue: t.measuredValue,
          passed: t.passed,
        }))
      )
      .withCircularity(product.careInstructions, product.repairInstructions, product.recyclingInstructions)
      .build();

    const [created] = await db
      .insert(digitalProductPassports)
      .values({
        tenantCompanyId: tenantId,
        productId: product.id,
        passportUid: uid,
        versionNumber: nextVersion,
        status: 'PUBLISHED',
        totalCo2eKg: totalCo2e.toFixed(4),
        totalWaterLiters: totalWater.toFixed(2),
        nfcTagUid,
        scanCount: 0,
        publicPayloadJson: publicPayload,
        publishedAt: new Date(),
      })
      .returning();

    await recordAudit(
      tenantId,
      req.tenantUser!.email,
      'PASSPORT_PUBLISHED',
      'DigitalProductPassport',
      created.passportUid,
      `Generated & published Digital Product Passport ${created.passportUid} (v${nextVersion}) for SKU ${product.sku}`
    );

    return res.status(201).json(ApiResponse.ok(created, 'Digital Product Passport published'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to generate Digital Product Passport');
  }
});

app.patch('/api/v1/passports/:id/nfc', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({ nfcTagUid: z.string().min(4).max(64) });
    const parsed = schema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [updated] = await db
      .update(digitalProductPassports)
      .set({ nfcTagUid: parsed.nfcTagUid.trim().toUpperCase(), updatedAt: new Date() })
      .where(and(eq(digitalProductPassports.id, String(req.params.id)), eq(digitalProductPassports.tenantCompanyId, tenantId)))
      .returning();

    if (!updated) return res.status(404).json(ApiResponse.error('Passport not found'));
    await recordAudit(tenantId, req.tenantUser!.email, 'NFC_TAG_MAPPED', 'DigitalProductPassport', updated.passportUid, `Mapped NFC UID ${updated.nfcTagUid}`);
    return res.json(ApiResponse.ok(updated, 'NFC tag mapped to passport'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to map NFC tag');
  }
});

// ============================================================================
// REGULATORY COMPLIANCE ENGINE, AUDIT LOGS, REPORTS & ERP ADAPTERS
// ============================================================================
app.get('/api/v1/regulatory', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(regulatoryAssessments)
      .where(eq(regulatoryAssessments.tenantCompanyId, req.tenantUser!.companyId));
    return res.json(ApiResponse.ok(list));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load regulatory assessments');
  }
});

app.patch('/api/v1/regulatory/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      status: z.enum(['COMPLIANT', 'IN_PROGRESS', 'GAP_IDENTIFIED', 'NOT_APPLICABLE']),
      evidenceNotes: z.string().optional().nullable(),
    });
    const parsed = schema.parse(req.body);
    const tenantId = req.tenantUser!.companyId;
    const [updated] = await db
      .update(regulatoryAssessments)
      .set({
        status: parsed.status,
        evidenceNotes: parsed.evidenceNotes ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(regulatoryAssessments.id, String(req.params.id)), eq(regulatoryAssessments.tenantCompanyId, tenantId)))
      .returning();

    if (!updated) return res.status(404).json(ApiResponse.error('Regulatory rule not found'));
    await recordAudit(tenantId, req.tenantUser!.email, 'REGULATORY_UPDATED', 'RegulatoryAssessment', updated.ruleCode, `Updated ${updated.ruleCode} to ${parsed.status}`);
    return res.json(ApiResponse.ok(updated, 'Regulatory assessment updated'));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to update regulatory status');
  }
});

app.get('/api/v1/audit-logs', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.tenantCompanyId, req.tenantUser!.companyId))
      .orderBy(desc(auditLogs.occurredAt))
      .limit(100);
    return res.json(ApiResponse.ok(list));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to load audit logs');
  }
});

app.get('/api/v1/reports/export', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantUser!.companyId;
    const format = String(req.query.format || 'json').toLowerCase();
    const dataset = String(req.query.dataset || 'passports').toLowerCase();

    let rows: Record<string, unknown>[] = [];
    if (dataset === 'environmental') {
      rows = await db.select().from(environmentalRecords).where(eq(environmentalRecords.tenantCompanyId, tenantId));
    } else if (dataset === 'products') {
      rows = await db.select().from(products).where(eq(products.tenantCompanyId, tenantId));
    } else if (dataset === 'documents') {
      rows = await db.select().from(documents).where(eq(documents.tenantCompanyId, tenantId));
    } else {
      rows = await db
        .select({
          passportUid: digitalProductPassports.passportUid,
          versionNumber: digitalProductPassports.versionNumber,
          status: digitalProductPassports.status,
          totalCo2eKg: digitalProductPassports.totalCo2eKg,
          totalWaterLiters: digitalProductPassports.totalWaterLiters,
          nfcTagUid: digitalProductPassports.nfcTagUid,
          scanCount: digitalProductPassports.scanCount,
          publishedAt: digitalProductPassports.publishedAt,
        })
        .from(digitalProductPassports)
        .where(eq(digitalProductPassports.tenantCompanyId, tenantId));
    }

    if (format === 'csv') {
      const headers = rows.length > 0 ? Object.keys(rows[0]) : ['empty'];
      const escapeCsv = (val: unknown) => {
        const s = val == null ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
        return `"${s.replace(/"/g, '""')}"`;
      };
      const csvLines = [headers.join(','), ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(','))];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="garment-passport-${dataset}.csv"`);
      return res.send(csvLines.join('\n'));
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="garment-passport-${dataset}.json"`);
    return res.send(JSON.stringify({ exportedAt: new Date().toISOString(), dataset, count: rows.length, rows }, null, 2));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to export report');
  }
});

app.post('/api/v1/integrations/test', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      provider: z.enum(['ODOO', 'SAP', 'ORACLE', 'DYNAMICS']),
      endpointUrl: z.string(),
      apiKey: z.string(),
    });
    const parsed = schema.parse(req.body);
    const adapter = erpAdapters[parsed.provider];
    const result = await adapter.testConnectivity(parsed.endpointUrl, parsed.apiKey);
    await recordAudit(
      req.tenantUser!.companyId,
      req.tenantUser!.email,
      'ERP_CONNECTIVITY_TEST',
      'Integration',
      parsed.provider,
      `${result.provider}: ${result.reachable ? 'REACHABLE' : 'UNREACHABLE'} — ${result.message}`
    );
    return res.json(ApiResponse.ok(result));
  } catch (err) {
    return sendRouteError(res, err, 'Failed to execute ERP connectivity test');
  }
});

// ============================================================================
// VITE DEV MIDDLEWARE & PRODUCTION STATIC SERVING
// ============================================================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Garment Passport server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
