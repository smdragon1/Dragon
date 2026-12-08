import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  Layers,
  GitBranch,
  Factory,
  Flame,
  Droplets,
  Recycle,
  FlaskConical,
  Award,
  Users,
  MessageSquareLock,
  FileCheck2,
  Scale,
  QrCode,
  Plug,
  ScrollText,
  Building2,
  LogOut,
  Menu,
  X,
  Search,
  Download,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { apiRequest } from './lib/apiClient';
import {
  AuditLogItem,
  ChemicalItem,
  DashboardSummary,
  DigitalProductPassportItem,
  DocumentItem,
  EnvironmentalRecordItem,
  GrievanceItem,
  MaterialItem,
  ProductItem,
  QualityTestItem,
  RegulatoryAssessmentItem,
  SocialRecordItem,
  SupplierItem,
  SupplyChainStageItem,
} from './types/api';
import { OverviewSection } from './components/OverviewSection';
import { ProductTraceabilitySection } from './components/ProductTraceabilitySection';
import { EsgEnvironmentSection } from './components/EsgEnvironmentSection';
import { SocialComplianceSection } from './components/SocialComplianceSection';
import { PassportOperationsSection } from './components/PassportOperationsSection';
import { PublicPassportPortal } from './components/PublicPassportPortal';

type NavTab =
  | 'overview'
  | 'products'
  | 'materials'
  | 'supply-chain'
  | 'suppliers'
  | 'carbon'
  | 'water'
  | 'waste'
  | 'chemicals'
  | 'quality'
  | 'social'
  | 'grievances'
  | 'documents'
  | 'regulatory'
  | 'passports'
  | 'integrations'
  | 'audit'
  | 'company';

interface NavGroup {
  label: string;
  items: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ id: 'overview', label: 'Executive Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Product & Traceability',
    items: [
      { id: 'products', label: 'Products & SKUs', icon: Package },
      { id: 'materials', label: 'Materials & Fibres', icon: Layers },
      { id: 'supply-chain', label: 'Supply Chain Tiers', icon: GitBranch },
      { id: 'suppliers', label: 'Suppliers Directory', icon: Factory },
    ],
  },
  {
    label: 'ESG & Environment',
    items: [
      { id: 'carbon', label: 'Carbon & GHG Scopes', icon: Flame },
      { id: 'water', label: 'Water & ETP Lab', icon: Droplets },
      { id: 'waste', label: 'Waste & Solar Energy', icon: Recycle },
      { id: 'chemicals', label: 'Chemical MRSL / REACH', icon: FlaskConical },
      { id: 'quality', label: 'Quality & Durability', icon: Award },
    ],
  },
  {
    label: 'Social & Governance',
    items: [
      { id: 'social', label: 'Worker Rights & Audits', icon: Users },
      { id: 'grievances', label: 'Grievance Channel', icon: MessageSquareLock },
      { id: 'documents', label: 'Certificates Queue', icon: FileCheck2 },
      { id: 'regulatory', label: 'Regulatory Engine', icon: Scale },
    ],
  },
  {
    label: 'Passport & Operations',
    items: [
      { id: 'passports', label: 'Digital Passports & QR', icon: QrCode },
      { id: 'integrations', label: 'ERP Integrations', icon: Plug },
      { id: 'audit', label: 'Reports & Audit Log', icon: ScrollText },
      { id: 'company', label: 'Company & RBAC', icon: Building2 },
    ],
  },
];

function getInitialPublicUid(): string | null {
  const match = window.location.pathname.match(/^\/p\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

const WorkspaceShell: React.FC = () => {
  const { workspaceUser, team, loading, authError, signInWithGoogle, signOut, refreshProfile } = useAuth();
  const [publicUid, setPublicUid] = useState<string | null>(getInitialPublicUid);
  const [lookupInput, setLookupInput] = useState('');
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Domain State loaded from PostgreSQL
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [stages, setStages] = useState<SupplyChainStageItem[]>([]);
  const [environmental, setEnvironmental] = useState<EnvironmentalRecordItem[]>([]);
  const [socialRecords, setSocialRecords] = useState<SocialRecordItem[]>([]);
  const [grievances, setGrievances] = useState<GrievanceItem[]>([]);
  const [chemicals, setChemicals] = useState<ChemicalItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [qualityTests, setQualityTests] = useState<QualityTestItem[]>([]);
  const [passports, setPassports] = useState<DigitalProductPassportItem[]>([]);
  const [regulatory, setRegulatory] = useState<RegulatoryAssessmentItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  useEffect(() => {
    const onPopState = () => setPublicUid(getInitialPublicUid());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openPublicPassport = (uid: string) => {
    window.history.pushState({}, '', `/p/${encodeURIComponent(uid)}`);
    setPublicUid(uid);
  };

  const closePublicPassport = () => {
    window.history.pushState({}, '', '/');
    setPublicUid(null);
  };

  const loadWorkspaceData = useCallback(async () => {
    if (!workspaceUser) return;
    setDataLoading(true);
    setDataError(null);
    try {
      const [
        dashRes,
        prodRes,
        matRes,
        supRes,
        stageRes,
        envRes,
        socRes,
        chemRes,
        docRes,
        qualRes,
        dppRes,
        regRes,
        auditRes,
      ] = await Promise.all([
        apiRequest<DashboardSummary>('/api/v1/dashboard'),
        apiRequest<ProductItem[]>('/api/v1/products'),
        apiRequest<MaterialItem[]>('/api/v1/materials'),
        apiRequest<SupplierItem[]>('/api/v1/suppliers'),
        apiRequest<SupplyChainStageItem[]>('/api/v1/supply-chain'),
        apiRequest<EnvironmentalRecordItem[]>('/api/v1/environmental'),
        apiRequest<{ records: SocialRecordItem[]; grievances: GrievanceItem[] }>('/api/v1/social'),
        apiRequest<ChemicalItem[]>('/api/v1/chemicals'),
        apiRequest<DocumentItem[]>('/api/v1/documents'),
        apiRequest<QualityTestItem[]>('/api/v1/quality-tests'),
        apiRequest<DigitalProductPassportItem[]>('/api/v1/passports'),
        apiRequest<RegulatoryAssessmentItem[]>('/api/v1/regulatory'),
        apiRequest<AuditLogItem[]>('/api/v1/audit-logs'),
      ]);

      setDashboard(dashRes);
      setProducts(prodRes);
      setMaterials(matRes);
      setSuppliers(supRes);
      setStages(stageRes);
      setEnvironmental(envRes);
      setSocialRecords(socRes.records);
      setGrievances(socRes.grievances);
      setChemicals(chemRes);
      setDocuments(docRes);
      setQualityTests(qualRes);
      setPassports(dppRes);
      setRegulatory(regRes);
      setAuditLogs(auditRes);
    } catch (err: any) {
      setDataError(err?.message || 'Unable to synchronize compliance records');
    } finally {
      setDataLoading(false);
    }
  }, [workspaceUser]);

  useEffect(() => {
    if (workspaceUser) {
      loadWorkspaceData();
    }
  }, [workspaceUser, loadWorkspaceData]);

  const handleQuickGeneratePassport = async (productId: string) => {
    await apiRequest(`/api/v1/passports/generate/${productId}`, { method: 'POST', body: {} });
    await loadWorkspaceData();
    setActiveTab('passports');
  };

  // Public Consumer Portal takes precedence even when signed out
  if (publicUid) {
    return <PublicPassportPortal passportUid={publicUid} onBack={closePublicPassport} />;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm text-slate-600">Initializing Garment Passport workspace...</div>
      </div>
    );
  }

  // Enterprise Sign-In Gate + Consumer DPP Lookup
  if (!workspaceUser) {
    return (
      <div className="min-h-screen bg-slate-50">
        {/* Clean 3-Zone Top Bar Contract */}
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              Garment Passport
            </span>
            <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
              <a href="#platform" className="hover:text-slate-900 whitespace-nowrap shrink-0">Traceability</a>
              <a href="#esg" className="hover:text-slate-900 whitespace-nowrap shrink-0">ESG Accounting</a>
              <a href="#compliance" className="hover:text-slate-900 whitespace-nowrap shrink-0">EU ESPR</a>
              <a href="#verify" className="hover:text-slate-900 whitespace-nowrap shrink-0">Verify Passport</a>
            </nav>
            <button
              onClick={signInWithGoogle}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-7">
              <p className="text-xs font-medium text-emerald-800">
                Bangladesh RMG Export & European Importer Compliance Platform
              </p>
              <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
                Digital Product Passports built for multi-tier garment traceability.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                Unify Tier 4 cotton ginning through Tier 1 factory sewing, GHG Scope 1–3 carbon calculations, biological ETP wastewater monitoring, social audits, and scannable QR consumer passports in one auditable workspace.
              </p>

              {authError && (
                <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {authError}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  onClick={signInWithGoogle}
                  className="rounded-lg bg-slate-900 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  Continue with Google Workspace
                </button>
                <a
                  href="/garment-passport-project.zip"
                  download="garment-passport-project.zip"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-4 w-4 text-emerald-700" />
                  Download Project (.zip)
                </a>
              </div>
            </div>

            {/* Verify Any Public Passport Without Sign-In */}
            <div id="verify" className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-8 lg:col-span-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Consumer & Customs Passport Lookup</h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Inspect any published Digital Product Passport directly via its persistent identifier without signing in.
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (lookupInput.trim()) openPublicPassport(lookupInput.trim());
                  }}
                  className="mt-6 space-y-3"
                >
                  <label className="block text-xs font-medium text-slate-700">Passport UID</label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={lookupInput}
                      onChange={(e) => setLookupInput(e.target.value)}
                      placeholder="DPP-BD-DGK-POLO-240-26A1"
                      className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 font-mono text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-100"
                  >
                    Open Public Consumer Passport
                  </button>
                </form>
              </div>

              <div className="mt-8 border-t border-slate-100 pt-5 text-xs text-slate-500 space-y-2">
                <div className="flex items-center justify-between">
                  <span>Multi-Tenant Isolation</span>
                  <span className="font-mono text-slate-700">Company-Scoped</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Carbon Accounting</span>
                  <span className="font-mono text-slate-700">GHG Scope 1 / 2 / 3</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Consumer Privacy Guard</span>
                  <span className="font-mono text-slate-700">Public-Only Snapshot</span>
                </div>
              </div>
            </div>
          </div>

          <section id="platform" className="mt-16 grid grid-cols-1 gap-6 border-t border-slate-200 pt-12 md:grid-cols-3">
            <div id="esg">
              <h3 className="text-sm font-semibold text-slate-900">01. Multi-Tier Traceability</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Link raw fibre ginning lots, spinning mills, dyeing ETP facilities, and garment assembly lines directly to each export SKU batch.
              </p>
            </div>
            <div id="compliance">
              <h3 className="text-sm font-semibold text-slate-900">02. Reproducible ESG & Social Audits</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Compute product-level CO2e, log DoE wastewater lab readings, screen ZDHC chemicals, and protect confidential worker grievances.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">03. Scannable QR & NFC Passports</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Publish immutable consumer-facing passports with printable hangtag QR labels and real scan analytics ready for EU ESPR.
              </p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const currentNavLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((item) => item.id === activeTab)?.label || 'Executive Dashboard';

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Enterprise Sidebar (256px Desktop + Mobile Drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Garment Passport
          </span>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="text-slate-500 hover:text-slate-900 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-2.5 text-[11px] font-semibold text-slate-400">
                {group.label}
              </div>
              <div className="mt-1.5 space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="truncate text-xs font-semibold text-slate-900">{workspaceUser.fullName}</div>
          <div className="mt-0.5 truncate text-[11px] text-slate-500">
            {workspaceUser.role.replace(/_/g, ' ')} · {workspaceUser.company.countryCode}
          </div>
          <a
            href="/garment-passport-project.zip"
            download="garment-passport-project.zip"
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
          >
            <Download className="h-3.5 w-3.5" /> Download Project (.zip)
          </a>
          <button
            onClick={signOut}
            className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 no-print">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
              <span className="hidden truncate sm:inline">{workspaceUser.company.legalName}</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="truncate font-semibold text-slate-900">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setActiveTab('passports')}
              className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              Passports & QR
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {dataError && (
            <div className="mb-6 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <span>{dataError}</span>
              <button onClick={loadWorkspaceData} className="text-xs font-semibold underline">
                Retry
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewSection
              dashboard={dashboard}
              loading={dataLoading && !dashboard}
              user={workspaceUser}
              onNavigate={(tab) => setActiveTab(tab as NavTab)}
            />
          )}

          {(activeTab === 'products' ||
            activeTab === 'materials' ||
            activeTab === 'supply-chain' ||
            activeTab === 'suppliers') && (
            <ProductTraceabilitySection
              activeView={activeTab}
              products={products}
              materials={materials}
              suppliers={suppliers}
              stages={stages}
              onRefresh={loadWorkspaceData}
              onOpenPublicPassport={openPublicPassport}
              onGeneratePassport={handleQuickGeneratePassport}
            />
          )}

          {(activeTab === 'carbon' ||
            activeTab === 'water' ||
            activeTab === 'waste' ||
            activeTab === 'chemicals' ||
            activeTab === 'quality') && (
            <EsgEnvironmentSection
              activeView={activeTab}
              environmental={environmental}
              chemicals={chemicals}
              qualityTests={qualityTests}
              products={products}
              onRefresh={loadWorkspaceData}
            />
          )}

          {(activeTab === 'social' ||
            activeTab === 'grievances' ||
            activeTab === 'documents' ||
            activeTab === 'regulatory') && (
            <SocialComplianceSection
              activeView={activeTab}
              socialRecords={socialRecords}
              grievances={grievances}
              documents={documents}
              regulatory={regulatory}
              products={products}
              onRefresh={loadWorkspaceData}
            />
          )}

          {(activeTab === 'passports' ||
            activeTab === 'integrations' ||
            activeTab === 'audit' ||
            activeTab === 'company') && (
            <PassportOperationsSection
              activeView={activeTab}
              passports={passports}
              products={products}
              auditLogs={auditLogs}
              user={workspaceUser}
              team={team}
              onRefresh={loadWorkspaceData}
              onRefreshProfile={refreshProfile}
              onOpenPublicPassport={openPublicPassport}
            />
          )}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceShell />
    </AuthProvider>
  );
}
