export interface CompanyProfile {
  id: string;
  legalName: string;
  companyType: string;
  registrationNumber: string;
  countryCode: string;
  city: string | null;
  addressLine: string | null;
  bgmeaOrBkmeaId: string | null;
  brandWebsite: string | null;
  approved: boolean;
}

export interface WorkspaceUser {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: string;
  department: string | null;
  companyId: string;
  company: CompanyProfile;
}

export interface TeamMember {
  id: string;
  email: string;
  fullName: string;
  role: string;
  department: string | null;
  active: boolean;
  createdAt: string;
}

export interface FibreCompositionItem {
  id: string;
  materialId: string;
  materialName: string;
  fibreCategory: string;
  originCountry: string;
  organic: boolean;
  recycled: boolean;
  percentage: number;
  tierOrigin: string | null;
}

export interface ProductItem {
  id: string;
  sku: string;
  styleNumber: string;
  gtin: string | null;
  name: string;
  brandName: string;
  category: string;
  hsCode: string | null;
  color: string | null;
  sizeLabel: string | null;
  weightGrams: number;
  batchCode: string | null;
  quantity: number;
  countryOfManufacture: string;
  manufacturingDate: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  careInstructions: string | null;
  repairInstructions: string | null;
  recyclingInstructions: string | null;
  compositions: FibreCompositionItem[];
  compositionTotal: number;
  latestPassportUid: string | null;
  stageCount: number;
}

export interface MaterialItem {
  id: string;
  name: string;
  materialCode: string;
  fibreCategory: string;
  originCountry: string;
  supplierName: string | null;
  batchCode: string | null;
  organic: boolean;
  recycled: boolean;
  certificationRef: string | null;
}

export interface SupplierItem {
  id: string;
  name: string;
  tier: 'TIER_1' | 'TIER_2' | 'TIER_3' | 'TIER_4';
  facilityType: string;
  countryCode: string;
  city: string;
  registrationId: string | null;
  verificationStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  contactEmail: string | null;
  certificationsSummary: string | null;
}

export interface SupplyChainStageItem {
  id: string;
  productId: string;
  tier: 'TIER_4' | 'TIER_3' | 'TIER_2' | 'TIER_1' | 'EXPORT';
  processName: string;
  facilityName: string;
  countryCode: string;
  batchReference: string | null;
  transportMode: string | null;
  distanceKm: string | null;
  sequenceOrder: number;
  verified: boolean;
  notes: string | null;
}

export interface EnvironmentalRecordItem {
  id: string;
  productId: string | null;
  recordType: 'CARBON' | 'WATER' | 'WASTEWATER' | 'WASTE' | 'ENERGY';
  scope: string | null;
  category: string;
  activityQuantity: string;
  activityUnit: string;
  emissionFactorUsed: string | null;
  co2eKg: string | null;
  waterLiters: string | null;
  recycledPercent: string | null;
  phLevel: string | null;
  bodMgL: string | null;
  codMgL: string | null;
  tssMgL: string | null;
  methodology: string;
  reportingPeriod: string;
  verified: boolean;
  notes: string | null;
  createdAt: string;
}

export interface SocialRecordItem {
  id: string;
  facilityName: string;
  recordType: string;
  standardName: string;
  auditorName: string | null;
  auditDate: string;
  ratingOrMetric: string;
  findingsSummary: string;
  correctiveActionPlan: string | null;
  status: string;
  nextAuditDate: string | null;
}

export interface GrievanceItem {
  id: string;
  referenceCode: string;
  category: string;
  severity: string;
  anonymous: boolean;
  description: string;
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'CLOSED';
  resolutionNotes: string | null;
  submittedAt: string;
  resolvedAt: string | null;
}

export interface ChemicalItem {
  id: string;
  chemicalName: string;
  casNumber: string;
  supplierName: string;
  usageProcess: string;
  reachStatus: string;
  mrslZdhcLevel: string;
  sdsReference: string | null;
  restrictedAlert: boolean;
  monthlyUsageKg: string;
}

export interface DocumentItem {
  id: string;
  productId: string | null;
  docType: string;
  title: string;
  certificateType: string | null;
  certificateNumber: string | null;
  issuedBy: string;
  issueDate: string | null;
  expiryDate: string | null;
  verificationStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
  reviewerEmail: string | null;
  reviewerComments: string | null;
  isPublicSafe: boolean;
  validForExport?: boolean;
}

export interface QualityTestItem {
  id: string;
  productId: string;
  testType: string;
  testStandard: string;
  measuredValue: string;
  thresholdSpec: string;
  passed: boolean;
  labName: string;
  testDate: string;
}

export interface PublicPassportPayload {
  passportUid: string;
  versionNumber: number;
  productName: string;
  brandName: string;
  sku: string;
  styleNumber: string;
  gtin: string | null;
  category: string;
  color: string | null;
  sizeLabel: string | null;
  weightGrams: number;
  batchCode: string | null;
  countryOfManufacture: string;
  manufacturingDate: string | null;
  manufacturerLegalName: string;
  manufacturerCity: string | null;
  manufacturerBgmeaId: string | null;
  totalCo2eKg: number;
  totalWaterLiters: number;
  materials: Array<{
    name: string;
    fibreCategory: string;
    percentage: number;
    originCountry: string;
    organic: boolean;
    recycled: boolean;
  }>;
  supplyChain: Array<{
    tier: string;
    processName: string;
    facilityName: string;
    countryCode: string;
    verified: boolean;
  }>;
  certificates: Array<{
    certificateType: string;
    certificateNumber: string | null;
    issuedBy: string;
    expiryDate: string | null;
  }>;
  qualityTests: Array<{
    testType: string;
    testStandard: string;
    measuredValue: string;
    passed: boolean;
  }>;
  careInstructions: string;
  repairInstructions: string;
  recyclingInstructions: string;
  publishedAt: string;
}

export interface DigitalProductPassportItem {
  id: string;
  productId: string;
  passportUid: string;
  versionNumber: number;
  status: string;
  totalCo2eKg: string;
  totalWaterLiters: string;
  nfcTagUid: string | null;
  scanCount: number;
  publicPayloadJson: PublicPassportPayload;
  publishedAt: string | null;
}

export interface RegulatoryAssessmentItem {
  id: string;
  framework: string;
  requirementClass: 'LEGAL' | 'VOLUNTARY_CERT' | 'BUYER_REQUIREMENT';
  ruleCode: string;
  title: string;
  status: 'COMPLIANT' | 'IN_PROGRESS' | 'GAP_IDENTIFIED' | 'NOT_APPLICABLE';
  evidenceNotes: string | null;
  updatedAt: string;
}

export interface AuditLogItem {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string | null;
  occurredAt: string;
}

export interface DashboardSummary {
  kpis: {
    totalProducts: number;
    activeProducts: number;
    publishedPassports: number;
    totalQrScans: number;
    verifiedSuppliers: number;
    totalSuppliers: number;
    trackedCo2eKg: number;
    avgRecycledWaterPercent: number;
    pendingVerifications: number;
    openGrievances: number;
    restrictedChemAlerts: number;
    regulatoryCompliantCount: number;
    regulatoryTotalCount: number;
    socialAuditsCount: number;
  };
  carbonByScope: Array<{ scope: string; co2eKg: number }>;
  waterByProduct: Array<{ name: string; waterLiters: number; recycledPercent: number }>;
  expiringDocuments: DocumentItem[];
  recentAudit: AuditLogItem[];
}
