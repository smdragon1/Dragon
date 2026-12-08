import { URL } from 'node:url';

// ============================================================================
// 1. Enums (Fixed Business Categories)
// ============================================================================
export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  COMPANY_ADMIN = 'COMPANY_ADMIN',
  BRAND_ADMIN = 'BRAND_ADMIN',
  BUYER = 'BUYER',
  FACTORY_MANAGER = 'FACTORY_MANAGER',
  COMPLIANCE_MANAGER = 'COMPLIANCE_MANAGER',
  ESG_MANAGER = 'ESG_MANAGER',
  AUDITOR = 'AUDITOR',
  SUPPLIER = 'SUPPLIER',
}

export enum CompanyType {
  GARMENT_FACTORY = 'GARMENT_FACTORY',
  TEXTILE_MILL = 'TEXTILE_MILL',
  BUYING_HOUSE = 'BUYING_HOUSE',
  FASHION_BRAND = 'FASHION_BRAND',
  SUPPLIER_COMPANY = 'SUPPLIER_COMPANY',
}

export enum ProductStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum PassportStatus {
  DRAFT = 'DRAFT',
  VERIFIED = 'VERIFIED',
  PUBLISHED = 'PUBLISHED',
  REVOKED = 'REVOKED',
}

export enum VerificationStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export enum TransportMode {
  SEA_FREIGHT = 'SEA_FREIGHT',
  AIR_FREIGHT = 'AIR_FREIGHT',
  ROAD_TRUCK = 'ROAD_TRUCK',
  RAIL = 'RAIL',
}

// ============================================================================
// 2. Generics — Standardized API Envelope
// ============================================================================
export class ApiResponse<T> {
  public readonly success: boolean;
  public readonly message: string;
  public readonly data: T | null;
  public readonly timestamp: string;

  private constructor(success: boolean, message: string, data: T | null) {
    this.success = success;
    this.message = message;
    this.data = data;
    this.timestamp = new Date().toISOString();
  }

  public static ok<T>(data: T, message = 'Success'): ApiResponse<T> {
    return new ApiResponse<T>(true, message, data);
  }

  public static error<T = null>(message: string): ApiResponse<T> {
    return new ApiResponse<T>(false, message, null);
  }
}

// ============================================================================
// 3. Custom Domain Exceptions
// ============================================================================
export class DomainError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
  }
}

export class ResourceNotFoundError extends DomainError {
  constructor(resource: string, id: string) {
    super(`${resource} not found with identifier: ${id}`, 404);
  }
}

export class BusinessValidationError extends DomainError {
  constructor(message: string) {
    super(message, 400);
  }
}

export class TenantAccessDeniedError extends DomainError {
  constructor(message = 'Cross-tenant access denied') {
    super(message, 403);
  }
}

// ============================================================================
// 4. Immutable Value Objects
// ============================================================================
export class ProductIdentifier {
  public static readonly PASSPORT_PREFIX = 'DPP-BD-';
  public readonly sku: string;
  public readonly styleNumber: string;
  public readonly gtin?: string;

  constructor(sku: string, styleNumber: string, gtin?: string) {
    if (!sku || !sku.trim()) {
      throw new BusinessValidationError('SKU must not be blank');
    }
    if (!styleNumber || !styleNumber.trim()) {
      throw new BusinessValidationError('Style number must not be blank');
    }
    this.sku = sku.trim().toUpperCase();
    this.styleNumber = styleNumber.trim().toUpperCase();
    this.gtin = gtin?.trim();
    Object.freeze(this);
  }

  public formatPassportUid(shortToken: string): string {
    const cleanSku = this.sku.replace(/[^A-Z0-9-]/g, '');
    return `${ProductIdentifier.PASSPORT_PREFIX}${cleanSku}-${shortToken.toUpperCase()}`;
  }
}

export interface EmissionResult {
  readonly scope: 'SCOPE_1' | 'SCOPE_2' | 'SCOPE_3';
  readonly co2eKg: number;
  readonly emissionFactor: number;
  readonly methodology: string;
}

// ============================================================================
// 5. Strategy Pattern & Factory Pattern — ESG Carbon Emission Calculators
// ============================================================================
export interface EmissionCalculator {
  readonly supportedType: string;
  calculate(activityQuantity: number, subType?: string): EmissionResult;
}

export class Scope1FuelEmissionCalculator implements EmissionCalculator {
  public readonly supportedType = 'SCOPE_1_FUEL';

  private static readonly FUEL_FACTORS: Record<string, { factor: number; label: string }> = {
    NATURAL_GAS_M3: { factor: 2.02, label: 'IPCC Stationary Combustion — Natural Gas (m³)' },
    DIESEL_LITERS: { factor: 2.68, label: 'IPCC Stationary Generator — Diesel (L)' },
    LPG_KG: { factor: 2.98, label: 'DEFRA Stationary Combustion — LPG (kg)' },
  };

  public calculate(activityQuantity: number, fuelType = 'NATURAL_GAS_M3'): EmissionResult {
    if (activityQuantity < 0) {
      throw new BusinessValidationError('Activity quantity cannot be negative');
    }
    const spec = Scope1FuelEmissionCalculator.FUEL_FACTORS[fuelType] ?? Scope1FuelEmissionCalculator.FUEL_FACTORS.NATURAL_GAS_M3;
    return {
      scope: 'SCOPE_1',
      co2eKg: Number((activityQuantity * spec.factor).toFixed(4)),
      emissionFactor: spec.factor,
      methodology: spec.label,
    };
  }
}

export class Scope2ElectricityEmissionCalculator implements EmissionCalculator {
  public readonly supportedType = 'SCOPE_2_ELECTRICITY';

  private static readonly GRID_FACTORS: Record<string, { factor: number; label: string }> = {
    BD_NATIONAL_GRID: { factor: 0.62, label: 'GHG Protocol Scope 2 Location-Based — Bangladesh Grid (kg CO2e/kWh)' },
    SOLAR_ROOFTOP: { factor: 0.041, label: 'GHG Protocol Scope 2 Market-Based — Captive Solar PV (kg CO2e/kWh)' },
    EU_GRID_AVG: { factor: 0.251, label: 'EEA Scope 2 Location-Based — EU-27 Grid Average (kg CO2e/kWh)' },
  };

  public calculate(kwhUsed: number, gridSource = 'BD_NATIONAL_GRID'): EmissionResult {
    if (kwhUsed < 0) {
      throw new BusinessValidationError('Electricity kWh cannot be negative');
    }
    const spec = Scope2ElectricityEmissionCalculator.GRID_FACTORS[gridSource] ?? Scope2ElectricityEmissionCalculator.GRID_FACTORS.BD_NATIONAL_GRID;
    return {
      scope: 'SCOPE_2',
      co2eKg: Number((kwhUsed * spec.factor).toFixed(4)),
      emissionFactor: spec.factor,
      methodology: spec.label,
    };
  }
}

export class Scope3TransportEmissionCalculator implements EmissionCalculator {
  public readonly supportedType = 'SCOPE_3_TRANSPORT';

  private static readonly MODE_FACTORS: Record<string, { factor: number; label: string }> = {
    [TransportMode.SEA_FREIGHT]: { factor: 0.016, label: 'GLEC / DEFRA Maritime Container Freight (kg CO2e/tkm)' },
    [TransportMode.AIR_FREIGHT]: { factor: 0.602, label: 'GLEC / DEFRA Long-Haul Air Freight (kg CO2e/tkm)' },
    [TransportMode.ROAD_TRUCK]: { factor: 0.096, label: 'GLEC / DEFRA Heavy Goods Road Freight (kg CO2e/tkm)' },
    [TransportMode.RAIL]: { factor: 0.028, label: 'GLEC / DEFRA Intermodal Rail Freight (kg CO2e/tkm)' },
  };

  public calculate(tonKm: number, mode: string = TransportMode.SEA_FREIGHT): EmissionResult {
    if (tonKm < 0) {
      throw new BusinessValidationError('Ton-kilometers cannot be negative');
    }
    const spec = Scope3TransportEmissionCalculator.MODE_FACTORS[mode] ?? Scope3TransportEmissionCalculator.MODE_FACTORS[TransportMode.SEA_FREIGHT];
    return {
      scope: 'SCOPE_3',
      co2eKg: Number((tonKm * spec.factor).toFixed(4)),
      emissionFactor: spec.factor,
      methodology: spec.label,
    };
  }
}

export class EmissionCalculatorFactory {
  private readonly strategies = new Map<string, EmissionCalculator>();

  constructor(calculators: EmissionCalculator[]) {
    for (const calc of calculators) {
      this.strategies.set(calc.supportedType, calc);
    }
  }

  public getCalculator(type: string): EmissionCalculator {
    const strategy = this.strategies.get(type);
    if (!strategy) {
      throw new BusinessValidationError(`Unsupported emission calculation strategy: ${type}`);
    }
    return strategy;
  }
}

export const emissionCalculatorFactory = new EmissionCalculatorFactory([
  new Scope1FuelEmissionCalculator(),
  new Scope2ElectricityEmissionCalculator(),
  new Scope3TransportEmissionCalculator(),
]);

// ============================================================================
// 6. Inheritance & Abstraction — Document Verification Contract
// ============================================================================
export interface Verifiable {
  isValidForExport(): boolean;
}

export abstract class BaseDocumentDomain implements Verifiable {
  protected readonly verificationStatus: VerificationStatus;
  protected readonly expiryDate: string | null;

  protected constructor(verificationStatus: VerificationStatus, expiryDate: string | null) {
    this.verificationStatus = verificationStatus;
    this.expiryDate = expiryDate;
  }

  public abstract isValidForExport(): boolean;
}

export class CertificateDomain extends BaseDocumentDomain {
  constructor(verificationStatus: VerificationStatus, expiryDate: string | null) {
    super(verificationStatus, expiryDate);
  }

  public isValidForExport(): boolean {
    if (this.verificationStatus !== VerificationStatus.APPROVED) return false;
    if (!this.expiryDate) return true;
    return new Date(this.expiryDate).getTime() >= Date.now();
  }
}

// ============================================================================
// 7. Builder Pattern — Strictly Curated Public Digital Product Passport Payload
//    Guarantees ZERO exposure of private worker grievances, wages, or pricing.
// ============================================================================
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

export class DigitalProductPassportBuilder {
  private payload: Partial<PublicPassportPayload> = {
    materials: [],
    supplyChain: [],
    certificates: [],
    qualityTests: [],
  };

  public withIdentity(params: {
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
  }): this {
    Object.assign(this.payload, params);
    return this;
  }

  public withManufacturer(legalName: string, city: string | null, bgmeaId: string | null): this {
    this.payload.manufacturerLegalName = legalName;
    this.payload.manufacturerCity = city;
    this.payload.manufacturerBgmeaId = bgmeaId;
    return this;
  }

  public withEnvironmentalFootprint(totalCo2eKg: number, totalWaterLiters: number): this {
    this.payload.totalCo2eKg = Number(totalCo2eKg.toFixed(2));
    this.payload.totalWaterLiters = Number(totalWaterLiters.toFixed(1));
    return this;
  }

  public withMaterials(items: PublicPassportPayload['materials']): this {
    this.payload.materials = items;
    return this;
  }

  public withSupplyChain(stages: PublicPassportPayload['supplyChain']): this {
    this.payload.supplyChain = stages;
    return this;
  }

  public withVerifiedCertificates(certs: PublicPassportPayload['certificates']): this {
    this.payload.certificates = certs;
    return this;
  }

  public withQualityTests(tests: PublicPassportPayload['qualityTests']): this {
    this.payload.qualityTests = tests;
    return this;
  }

  public withCircularity(care: string | null, repair: string | null, recycling: string | null): this {
    this.payload.careInstructions = care || 'Machine wash cold at 30°C. Line dry in shade. Iron low.';
    this.payload.repairInstructions = repair || 'Reinforced seams and spare buttons included on inner care hem.';
    this.payload.recyclingInstructions = recycling || 'Eligible for mechanical fibre recycling via municipal textile drop-off.';
    return this;
  }

  public build(): PublicPassportPayload {
    if (!this.payload.passportUid || !this.payload.productName) {
      throw new BusinessValidationError('Passport identity is incomplete');
    }
    return {
      ...(this.payload as PublicPassportPayload),
      publishedAt: new Date().toISOString(),
    };
  }
}

// ============================================================================
// 8. Adapter Pattern — External ERP Connectivity (SSRF-Protected, Never Faked)
// ============================================================================
export interface ErpConnectivityResult {
  provider: string;
  reachable: boolean;
  statusCode: number | null;
  message: string;
  checkedAt: string;
}

export interface ErpIntegrationAdapter {
  readonly providerName: string;
  testConnectivity(endpointUrl: string, apiKey: string): Promise<ErpConnectivityResult>;
}

function isBlockedPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^10\./.test(lower)) return true;
  if (/^192\.168\./.test(lower)) return true;
  if (/^169\.254\./.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(lower)) return true;
  return false;
}

export class StandardErpAdapter implements ErpIntegrationAdapter {
  public readonly providerName: string;
  private readonly healthPath: string;

  constructor(providerName: string, healthPath: string) {
    this.providerName = providerName;
    this.healthPath = healthPath;
  }

  public async testConnectivity(endpointUrl: string, apiKey: string): Promise<ErpConnectivityResult> {
    const checkedAt = new Date().toISOString();
    if (!endpointUrl.trim() || !apiKey.trim()) {
      return {
        provider: this.providerName,
        reachable: false,
        statusCode: null,
        message: 'Both endpoint HTTPS URL and API credential are required. Connectivity is never simulated.',
        checkedAt,
      };
    }

    let parsed: URL;
    try {
      parsed = new URL(endpointUrl.trim());
    } catch {
      return {
        provider: this.providerName,
        reachable: false,
        statusCode: null,
        message: 'Invalid URL format. Provide a valid https:// ERP endpoint.',
        checkedAt,
      };
    }

    if (parsed.protocol !== 'https:') {
      return {
        provider: this.providerName,
        reachable: false,
        statusCode: null,
        message: 'Only HTTPS endpoints are permitted for enterprise ERP integrations.',
        checkedAt,
      };
    }

    if (isBlockedPrivateHost(parsed.hostname)) {
      return {
        provider: this.providerName,
        reachable: false,
        statusCode: null,
        message: 'Private network, loopback, and metadata IP addresses are blocked.',
        checkedAt,
      };
    }

    const targetUrl = `${parsed.origin}${this.healthPath}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      return {
        provider: this.providerName,
        reachable: response.ok,
        statusCode: response.status,
        message: response.ok
          ? `Connected to ${this.providerName} endpoint successfully (HTTP ${response.status}).`
          : `Endpoint responded with HTTP ${response.status}. Verify API permissions and route.`,
        checkedAt,
      };
    } catch (err: any) {
      return {
        provider: this.providerName,
        reachable: false,
        statusCode: null,
        message:
          err?.name === 'AbortError'
            ? `Connection to ${this.providerName} timed out after 5 seconds.`
            : `Unable to reach ${this.providerName} endpoint. Verify DNS, firewall allowlist, and TLS.`,
        checkedAt,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const erpAdapters: Record<string, ErpIntegrationAdapter> = {
  ODOO: new StandardErpAdapter('Odoo ERP', '/api/v1/health'),
  SAP: new StandardErpAdapter('SAP S/4HANA', '/sap/opu/odata/sap/API_PRODUCT_SRV/$metadata'),
  ORACLE: new StandardErpAdapter('Oracle NetSuite', '/services/rest/record/v1/metadata-catalog'),
  DYNAMICS: new StandardErpAdapter('Microsoft Dynamics 365', '/data/$metadata'),
};
