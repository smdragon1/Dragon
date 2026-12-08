import React, { useMemo, useState } from 'react';
import { Plus, Search, QrCode, CheckCircle2, XCircle, ExternalLink, Layers } from 'lucide-react';
import {
  MaterialItem,
  ProductItem,
  SupplierItem,
  SupplyChainStageItem,
} from '../types/api';
import { apiRequest } from '../lib/apiClient';

interface ProductTraceabilitySectionProps {
  activeView: 'products' | 'materials' | 'supply-chain' | 'suppliers';
  products: ProductItem[];
  materials: MaterialItem[];
  suppliers: SupplierItem[];
  stages: SupplyChainStageItem[];
  onRefresh: () => Promise<void>;
  onOpenPublicPassport: (uid: string) => void;
  onGeneratePassport: (productId: string) => Promise<void>;
}

const TIER_LABELS: Record<string, string> = {
  TIER_4: 'Tier 4 · Raw Fibre & Ginning',
  TIER_3: 'Tier 3 · Spinning & Yarn',
  TIER_2: 'Tier 2 · Knitting, Weaving & Dyeing',
  TIER_1: 'Tier 1 · Cut, Make, Trim (CMT)',
  EXPORT: 'Export · Port & Freight',
};

export const ProductTraceabilitySection: React.FC<ProductTraceabilitySectionProps> = ({
  activeView,
  products,
  materials,
  suppliers,
  stages,
  onRefresh,
  onOpenPublicPassport,
  onGeneratePassport,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<string>('ALL');
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showModal, setShowModal] = useState(false);

  // Product Form State
  const [prodForm, setProdForm] = useState({
    sku: '',
    styleNumber: '',
    gtin: '',
    name: '',
    brandName: 'Nordic Thread Apparel',
    category: 'Knitwear — Tops',
    hsCode: '6105.10.00',
    color: '',
    sizeLabel: 'M (EU 48-50)',
    weightGrams: '240',
    batchCode: 'LOT-BD-2026-1101',
    quantity: '3000',
    countryOfManufacture: 'BGD',
    status: 'ACTIVE' as 'DRAFT' | 'ACTIVE' | 'ARCHIVED',
    careInstructions: 'Machine wash cold at 30°C inside out. Line dry in shade.',
    repairInstructions: 'Spare buttons sewn on inner care seam.',
    recyclingInstructions: 'Suitable for mechanical cotton fibre recycling.',
    primaryMaterialId: materials[0]?.id || '',
    primaryPercent: '100',
    secondaryMaterialId: '',
    secondaryPercent: '0',
  });

  // Material Form State
  const [matForm, setMatForm] = useState({
    name: '',
    materialCode: '',
    fibreCategory: 'Organic Cotton',
    originCountry: 'BGD',
    supplierName: '',
    batchCode: '',
    organic: true,
    recycled: false,
    certificationRef: '',
  });

  // Supplier Form State
  const [supForm, setSupForm] = useState({
    name: '',
    tier: 'TIER_2' as 'TIER_1' | 'TIER_2' | 'TIER_3' | 'TIER_4',
    facilityType: '',
    countryCode: 'BGD',
    city: '',
    registrationId: '',
    contactEmail: '',
    certificationsSummary: '',
  });

  // Supply Stage Form State
  const [stageForm, setStageForm] = useState({
    productId: products[0]?.id || '',
    tier: 'TIER_2' as 'TIER_4' | 'TIER_3' | 'TIER_2' | 'TIER_1' | 'EXPORT',
    processName: '',
    facilityName: '',
    countryCode: 'BGD',
    batchReference: '',
    transportMode: 'ROAD_TRUCK' as 'SEA_FREIGHT' | 'AIR_FREIGHT' | 'ROAD_TRUCK' | 'RAIL',
    distanceKm: '45',
    sequenceOrder: '2',
    verified: true,
    notes: '',
  });

  const activeProductId = selectedProductId || products[0]?.id || '';

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.brandName.toLowerCase().includes(q) ||
        p.styleNumber.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [products, search, statusFilter]);

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((s) => {
      const matchesTier = tierFilter === 'ALL' || s.tier === tierFilter;
      const q = search.trim().toLowerCase();
      return (
        matchesTier &&
        (!q || s.name.toLowerCase().includes(q) || s.city.toLowerCase().includes(q) || s.facilityType.toLowerCase().includes(q))
      );
    });
  }, [suppliers, tierFilter, search]);

  const productStages = useMemo(() => {
    return stages
      .filter((s) => s.productId === activeProductId)
      .sort((a, b) => a.sequenceOrder - b.sequenceOrder);
  }, [stages, activeProductId]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const compositions: Array<{ materialId: string; percentage: number }> = [];
      const p1 = Number(prodForm.primaryPercent || 0);
      const p2 = Number(prodForm.secondaryPercent || 0);
      if (prodForm.primaryMaterialId && p1 > 0) {
        compositions.push({ materialId: prodForm.primaryMaterialId, percentage: p1 });
      }
      if (prodForm.secondaryMaterialId && p2 > 0) {
        compositions.push({ materialId: prodForm.secondaryMaterialId, percentage: p2 });
      }
      await apiRequest('/api/v1/products', {
        method: 'POST',
        body: {
          ...prodForm,
          weightGrams: Number(prodForm.weightGrams),
          quantity: Number(prodForm.quantity),
          compositions: compositions.length > 0 ? compositions : undefined,
        },
      });
      setShowModal(false);
      setFeedback({ type: 'ok', text: `Created SKU ${prodForm.sku.toUpperCase()} and stored composition in PostgreSQL.` });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not create product' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/materials', { method: 'POST', body: matForm });
      setShowModal(false);
      setMatForm({
        name: '',
        materialCode: '',
        fibreCategory: 'Organic Cotton',
        originCountry: 'BGD',
        supplierName: '',
        batchCode: '',
        organic: true,
        recycled: false,
        certificationRef: '',
      });
      setFeedback({ type: 'ok', text: 'Material registered in fibre master catalog.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to register material' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/suppliers', { method: 'POST', body: supForm });
      setShowModal(false);
      setFeedback({ type: 'ok', text: 'Supplier facility added to traceability network.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to add supplier' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySupplier = async (id: string, verificationStatus: 'APPROVED' | 'REJECTED') => {
    setFeedback(null);
    try {
      await apiRequest(`/api/v1/suppliers/${id}/verify`, {
        method: 'PATCH',
        body: { verificationStatus },
      });
      setFeedback({ type: 'ok', text: `Supplier verification updated to ${verificationStatus}.` });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Verification update failed' });
    }
  };

  const handleCreateStage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/supply-chain', {
        method: 'POST',
        body: {
          ...stageForm,
          productId: stageForm.productId || activeProductId,
          distanceKm: Number(stageForm.distanceKm || 0),
          sequenceOrder: Number(stageForm.sequenceOrder || 1),
        },
      });
      setShowModal(false);
      setFeedback({ type: 'ok', text: 'Supply chain tier stage logged.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to log stage' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-medium underline">
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW 1: PRODUCTS & SKUS */}
      {activeView === 'products' && (
        <>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Product & SKU Catalog</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Manage export garment styles, 100%-validated fibre compositions, and Digital Product Passport readiness.
              </p>
            </div>
            <button
              onClick={() => {
                setProdForm((prev) => ({ ...prev, primaryMaterialId: prev.primaryMaterialId || materials[0]?.id || '' }));
                setShowModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New Product SKU
            </button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, style number, or brand..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {['ALL', 'ACTIVE', 'DRAFT', 'ARCHIVED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">SKU / Style</th>
                  <th className="px-4 py-3">Product & Brand</th>
                  <th className="px-4 py-3">Fibre Composition</th>
                  <th className="px-4 py-3 text-right">Weight</th>
                  <th className="px-4 py-3">Traceability</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Passport Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-mono text-xs font-semibold text-slate-900">{p.sku}</div>
                      <div className="mt-0.5 font-mono text-xs text-slate-500">{p.styleNumber}</div>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {p.brandName} · {p.category} · {p.countryOfManufacture}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-slate-700">
                      {p.compositions.length === 0 ? (
                        <span className="text-slate-400">No fibres assigned</span>
                      ) : (
                        <div className="space-y-0.5">
                          {p.compositions.map((c) => (
                            <div key={c.id} className="tabular-nums">
                              <span className="font-mono font-medium">{c.percentage}%</span> {c.fibreCategory}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right align-top font-mono text-xs text-slate-700 tabular-nums">
                      {p.weightGrams} g
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-slate-600 tabular-nums">
                      {p.stageCount} tiers logged
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs font-medium">
                      <span
                        className={
                          p.status === 'ACTIVE'
                            ? 'text-emerald-700'
                            : p.status === 'DRAFT'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right align-top">
                      <div className="flex items-center justify-end gap-2">
                        {p.latestPassportUid && (
                          <button
                            onClick={() => onOpenPublicPassport(p.latestPassportUid!)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Consumer View
                          </button>
                        )}
                        <button
                          onClick={() => onGeneratePassport(p.id)}
                          className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          <QrCode className="h-3 w-3" />
                          {p.latestPassportUid ? 'New Version' : 'Publish DPP'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                      No matching garment SKUs found. Create a new product SKU to begin traceability.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* VIEW 2: MATERIALS & FIBRES */}
      {activeView === 'materials' && (
        <>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Material & Fibre Registry</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Certified organic, recycled, and virgin yarns with batch codes and chain-of-custody references.
              </p>
            </div>
            <button
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Register Material
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Material Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Origin & Mill</th>
                  <th className="px-4 py-3">Attributes</th>
                  <th className="px-4 py-3">Transaction Cert / Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materials.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">{m.materialCode}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{m.name}</td>
                    <td className="px-4 py-3 text-slate-700">{m.fibreCategory}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <span className="font-mono font-medium text-slate-800">{m.originCountry}</span>
                      {m.supplierName ? ` · ${m.supplierName}` : ''}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {[m.organic && 'Organic', m.recycled && 'Recycled'].filter(Boolean).join(' · ') || 'Conventional'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {m.certificationRef || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* VIEW 3: MULTI-TIER SUPPLY CHAIN TRACEABILITY */}
      {activeView === 'supply-chain' && (
        <>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Multi-Tier Supply Chain Traceability</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                End-to-end Tier 4 (Raw Fibre) through Tier 1 (CMT) and Export freight chain per product batch.
              </p>
            </div>
            <button
              onClick={() => {
                setStageForm((prev) => ({ ...prev, productId: activeProductId }));
                setShowModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Log Supply Stage
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
            <label className="text-xs font-semibold text-slate-700">Inspect Garment SKU:</label>
            <select
              value={activeProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name} ({p.brandName})
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
            {productStages.map((stage, idx) => (
              <div key={stage.id} className="flex flex-col gap-3 p-5 md:flex-row md:items-start md:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 font-mono text-xs font-semibold text-slate-700">
                    0{idx + 1}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-emerald-800">{TIER_LABELS[stage.tier] || stage.tier}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{stage.countryCode}</span>
                      {stage.batchReference && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">Batch {stage.batchReference}</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900">{stage.processName}</h3>
                    <p className="text-sm text-slate-700">{stage.facilityName}</p>
                    {stage.notes && <p className="mt-1 text-xs text-slate-500">{stage.notes}</p>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-start gap-1 text-xs md:items-end">
                  <span className={stage.verified ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                    {stage.verified ? 'Evidence Verified' : 'Pending Audit'}
                  </span>
                  {stage.transportMode && (
                    <span className="font-mono text-slate-500 tabular-nums">
                      {stage.transportMode.replace('_', ' ')}
                      {stage.distanceKm ? ` · ${Number(stage.distanceKm).toLocaleString()} km` : ''}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {productStages.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Layers className="h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">No supply chain tiers mapped for this SKU</p>
                <p className="mt-1 text-xs text-slate-500">Add Tier 4 ginning through Tier 1 sewing stages to enable full DPP traceability.</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* VIEW 4: SUPPLIERS DIRECTORY */}
      {activeView === 'suppliers' && (
        <>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Supplier & Partner Facility Directory</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Verify Tier 1–4 spinning mills, wet processors, trim makers, and cotton cooperatives.
              </p>
            </div>
            <button
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Supplier
            </button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search supplier name, city, or process..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {['ALL', 'TIER_1', 'TIER_2', 'TIER_3', 'TIER_4'].map((t) => (
                <button
                  key={t}
                  onClick={() => setTierFilter(t)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    tierFilter === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t === 'ALL' ? 'All Tiers' : t.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Facility Name</th>
                  <th className="px-4 py-3">Tier & Process</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Certifications</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSuppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">{s.name}</div>
                      <div className="mt-0.5 font-mono text-xs text-slate-500">
                        {s.registrationId || 'Unregistered'}
                        {s.contactEmail ? ` · ${s.contactEmail}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-mono text-xs font-semibold text-slate-700">{s.tier.replace('_', ' ')}</div>
                      <div className="text-xs text-slate-500">{s.facilityType}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      {s.city}, <span className="font-mono">{s.countryCode}</span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{s.certificationsSummary || '—'}</td>
                    <td className="px-4 py-3.5 text-xs font-medium">
                      <span
                        className={
                          s.verificationStatus === 'APPROVED'
                            ? 'text-emerald-700'
                            : s.verificationStatus === 'PENDING'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }
                      >
                        {s.verificationStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {s.verificationStatus !== 'APPROVED' && (
                          <button
                            onClick={() => handleVerifySupplier(s.id, 'APPROVED')}
                            className="inline-flex items-center gap-1 rounded border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                        )}
                        {s.verificationStatus !== 'REJECTED' && (
                          <button
                            onClick={() => handleVerifySupplier(s.id, 'REJECTED')}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Flag
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* CREATION MODALS */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">
                {activeView === 'products' && 'Create Garment Product SKU'}
                {activeView === 'materials' && 'Register Certified Material'}
                {activeView === 'suppliers' && 'Add Supply Chain Partner'}
                {activeView === 'supply-chain' && 'Log Multi-Tier Supply Stage'}
              </h2>
              <button onClick={() => setShowModal(false)} className="text-xs font-medium text-slate-500 hover:text-slate-900">
                Close
              </button>
            </div>

            {activeView === 'products' && (
              <form onSubmit={handleCreateProduct} className="mt-4 space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">SKU *</label>
                    <input required value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} placeholder="DGK-HOOD-320" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Style Number *</label>
                    <input required value={prodForm.styleNumber} onChange={(e) => setProdForm({ ...prodForm, styleNumber: e.target.value })} placeholder="NT-AW26-320" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Garment Name *</label>
                    <input required value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} placeholder="Organic French Terry Hoodie" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Buyer Brand *</label>
                    <input required value={prodForm.brandName} onChange={(e) => setProdForm({ ...prodForm, brandName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Category *</label>
                    <input required value={prodForm.category} onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Weight (g) *</label>
                    <input required type="number" value={prodForm.weightGrams} onChange={(e) => setProdForm({ ...prodForm, weightGrams: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Origin (ISO-3) *</label>
                    <input required maxLength={3} value={prodForm.countryOfManufacture} onChange={(e) => setProdForm({ ...prodForm, countryOfManufacture: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Fibre Composition (Must total 100%)</span>
                    <span className={`font-mono ${Number(prodForm.primaryPercent) + Number(prodForm.secondaryPercent) === 100 ? 'text-emerald-700' : 'text-red-700'}`}>
                      Total: {Number(prodForm.primaryPercent) + Number(prodForm.secondaryPercent)}%
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <select value={prodForm.primaryMaterialId} onChange={(e) => setProdForm({ ...prodForm, primaryMaterialId: e.target.value })} className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs">
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    <input type="number" min="1" max="100" value={prodForm.primaryPercent} onChange={(e) => setProdForm({ ...prodForm, primaryPercent: e.target.value })} className="rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs" />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <select value={prodForm.secondaryMaterialId} onChange={(e) => setProdForm({ ...prodForm, secondaryMaterialId: e.target.value })} className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs">
                      <option value="">No secondary fibre</option>
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    <input type="number" min="0" max="99" value={prodForm.secondaryPercent} onChange={(e) => setProdForm({ ...prodForm, secondaryPercent: e.target.value })} className="rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Care Instructions</label>
                  <input value={prodForm.careInstructions} onChange={(e) => setProdForm({ ...prodForm, careInstructions: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">Cancel</button>
                  <button disabled={submitting} type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60">
                    {submitting ? 'Saving...' : 'Save Product'}
                  </button>
                </div>
              </form>
            )}

            {activeView === 'materials' && (
              <form onSubmit={handleCreateMaterial} className="mt-4 space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Material Code *</label>
                    <input required value={matForm.materialCode} onChange={(e) => setMatForm({ ...matForm, materialCode: e.target.value })} placeholder="MAT-LINEN-180" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Fibre Category *</label>
                    <input required value={matForm.fibreCategory} onChange={(e) => setMatForm({ ...matForm, fibreCategory: e.target.value })} placeholder="European Flax Linen" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Full Specification Name *</label>
                  <input required value={matForm.name} onChange={(e) => setMatForm({ ...matForm, name: e.target.value })} placeholder="Masters of Linen Wet-Spun Yarn 24/1" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Origin ISO-3 *</label>
                    <input required maxLength={3} value={matForm.originCountry} onChange={(e) => setMatForm({ ...matForm, originCountry: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Transaction Cert Reference</label>
                    <input value={matForm.certificationRef} onChange={(e) => setMatForm({ ...matForm, certificationRef: e.target.value })} placeholder="GOTS-TC-2026-..." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
                <div className="flex items-center gap-6 pt-1 text-xs">
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={matForm.organic} onChange={(e) => setMatForm({ ...matForm, organic: e.target.checked })} />
                    Organic Certified
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={matForm.recycled} onChange={(e) => setMatForm({ ...matForm, recycled: e.target.checked })} />
                    Recycled Content
                  </label>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">Cancel</button>
                  <button disabled={submitting} type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">Save Material</button>
                </div>
              </form>
            )}

            {activeView === 'suppliers' && (
              <form onSubmit={handleCreateSupplier} className="mt-4 space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Supplier Legal Name *</label>
                  <input required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Supply Chain Tier *</label>
                    <select value={supForm.tier} onChange={(e) => setSupForm({ ...supForm, tier: e.target.value as any })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                      <option value="TIER_1">Tier 1 (CMT / Trims)</option>
                      <option value="TIER_2">Tier 2 (Knitting / Dyeing)</option>
                      <option value="TIER_3">Tier 3 (Spinning Mill)</option>
                      <option value="TIER_4">Tier 4 (Farm / Ginning)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Facility Type *</label>
                    <input required value={supForm.facilityType} onChange={(e) => setSupForm({ ...supForm, facilityType: e.target.value })} placeholder="Yarn Spinning & Dyeing" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">City *</label>
                    <input required value={supForm.city} onChange={(e) => setSupForm({ ...supForm, city: e.target.value })} placeholder="Narayanganj" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Country ISO-3 *</label>
                    <input required maxLength={3} value={supForm.countryCode} onChange={(e) => setSupForm({ ...supForm, countryCode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Registration / BGMEA ID</label>
                    <input value={supForm.registrationId} onChange={(e) => setSupForm({ ...supForm, registrationId: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Certifications Summary</label>
                    <input value={supForm.certificationsSummary} onChange={(e) => setSupForm({ ...supForm, certificationsSummary: e.target.value })} placeholder="GOTS, ZDHC Level 3" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">Cancel</button>
                  <button disabled={submitting} type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">Save Supplier</button>
                </div>
              </form>
            )}

            {activeView === 'supply-chain' && (
              <form onSubmit={handleCreateStage} className="mt-4 space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Tier *</label>
                    <select value={stageForm.tier} onChange={(e) => setStageForm({ ...stageForm, tier: e.target.value as any })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                      <option value="TIER_4">Tier 4 (Raw Fibre)</option>
                      <option value="TIER_3">Tier 3 (Spinning)</option>
                      <option value="TIER_2">Tier 2 (Knitting/Dyeing)</option>
                      <option value="TIER_1">Tier 1 (CMT Assembly)</option>
                      <option value="EXPORT">Export Freight</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Sequence Order *</label>
                    <input required type="number" min="1" value={stageForm.sequenceOrder} onChange={(e) => setStageForm({ ...stageForm, sequenceOrder: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Process Name *</label>
                  <input required value={stageForm.processName} onChange={(e) => setStageForm({ ...stageForm, processName: e.target.value })} placeholder="Low-Liquor Reactive Dyeing" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Facility Name *</label>
                    <input required value={stageForm.facilityName} onChange={(e) => setStageForm({ ...stageForm, facilityName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Country ISO-3 *</label>
                    <input required maxLength={3} value={stageForm.countryCode} onChange={(e) => setStageForm({ ...stageForm, countryCode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Batch Ref</label>
                    <input value={stageForm.batchReference} onChange={(e) => setStageForm({ ...stageForm, batchReference: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Transport Mode</label>
                    <select value={stageForm.transportMode} onChange={(e) => setStageForm({ ...stageForm, transportMode: e.target.value as any })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                      <option value="ROAD_TRUCK">Road Truck</option>
                      <option value="SEA_FREIGHT">Sea Freight</option>
                      <option value="RAIL">Rail</option>
                      <option value="AIR_FREIGHT">Air Freight</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Distance (km)</label>
                    <input type="number" value={stageForm.distanceKm} onChange={(e) => setStageForm({ ...stageForm, distanceKm: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">Cancel</button>
                  <button disabled={submitting} type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">Save Stage</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
