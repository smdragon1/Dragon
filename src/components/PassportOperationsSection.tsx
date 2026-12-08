import React, { useState } from 'react';
import {
  QrCode,
  ExternalLink,
  Download,
  Printer,
  Copy,
  Check,
  Nfc,
  Plug,
  Building2,
  FileSpreadsheet,
} from 'lucide-react';
import {
  AuditLogItem,
  DigitalProductPassportItem,
  ProductItem,
  TeamMember,
  WorkspaceUser,
} from '../types/api';
import { apiRequest, downloadAuthenticatedReport } from '../lib/apiClient';

interface PassportOperationsSectionProps {
  activeView: 'passports' | 'integrations' | 'audit' | 'company';
  passports: DigitalProductPassportItem[];
  products: ProductItem[];
  auditLogs: AuditLogItem[];
  user: WorkspaceUser;
  team: TeamMember[];
  onRefresh: () => Promise<void>;
  onRefreshProfile: () => Promise<void>;
  onOpenPublicPassport: (uid: string) => void;
}

export const PassportOperationsSection: React.FC<PassportOperationsSectionProps> = ({
  activeView,
  passports,
  products,
  auditLogs,
  user,
  team,
  onRefresh,
  onRefreshProfile,
  onOpenPublicPassport,
}) => {
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Passport Generation State
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [nfcUidInput, setNfcUidInput] = useState('');
  const [copiedUid, setCopiedUid] = useState<string | null>(null);
  const [editingNfc, setEditingNfc] = useState<Record<string, string>>({});

  // ERP Integration Test State
  const [erpForm, setErpForm] = useState({
    provider: 'ODOO' as 'ODOO' | 'SAP' | 'ORACLE' | 'DYNAMICS',
    endpointUrl: '',
    apiKey: '',
  });
  const [erpResult, setErpResult] = useState<{
    provider: string;
    reachable: boolean;
    statusCode: number | null;
    message: string;
    checkedAt: string;
  } | null>(null);

  // Company Profile Edit State
  const [companyForm, setCompanyForm] = useState({
    legalName: user.company.legalName,
    companyType: user.company.companyType,
    countryCode: user.company.countryCode,
    city: user.company.city || '',
    addressLine: user.company.addressLine || '',
    bgmeaOrBkmeaId: user.company.bgmeaOrBkmeaId || '',
    brandWebsite: user.company.brandWebsite || '',
  });
  const [selectedRole, setSelectedRole] = useState(user.role);

  const handleGeneratePassport = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProductId = selectedProdId || products[0]?.id;
    if (!targetProductId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await apiRequest<DigitalProductPassportItem>(
        `/api/v1/passports/generate/${targetProductId}`,
        {
          method: 'POST',
          body: { nfcTagUid: nfcUidInput.trim() || undefined },
        }
      );
      setNfcUidInput('');
      setFeedback({
        type: 'ok',
        text: `Published Digital Product Passport ${created.passportUid} (v${created.versionNumber}).`,
      });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to generate passport' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveNfc = async (passportId: string) => {
    const val = editingNfc[passportId]?.trim();
    if (!val) return;
    try {
      await apiRequest(`/api/v1/passports/${passportId}/nfc`, {
        method: 'PATCH',
        body: { nfcTagUid: val },
      });
      setEditingNfc((prev) => ({ ...prev, [passportId]: '' }));
      setFeedback({ type: 'ok', text: `Mapped NFC tag ${val.toUpperCase()} to passport.` });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to map NFC tag' });
    }
  };

  const handleCopyUrl = async (uid: string) => {
    const fullUrl = `${window.location.origin}/p/${encodeURIComponent(uid)}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUid(uid);
      setTimeout(() => setCopiedUid(null), 2000);
    } catch {
      setFeedback({ type: 'err', text: `Public URL: ${fullUrl}` });
    }
  };

  const handleTestErp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErpResult(null);
    try {
      const res = await apiRequest<any>('/api/v1/integrations/test', {
        method: 'POST',
        body: erpForm,
      });
      setErpResult(res);
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Connectivity test failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/company', { method: 'PATCH', body: companyForm });
      setFeedback({ type: 'ok', text: 'Company legal profile updated in PostgreSQL.' });
      await onRefreshProfile();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to update company' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateRole = async (newRole: string) => {
    setSelectedRole(newRole);
    try {
      await apiRequest('/api/v1/me/role', { method: 'PATCH', body: { role: newRole } });
      setFeedback({ type: 'ok', text: `Active workspace role updated to ${newRole}.` });
      await onRefreshProfile();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Role switch failed' });
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm no-print ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-medium underline">Dismiss</button>
        </div>
      )}

      {/* DIGITAL PRODUCT PASSPORTS & QR/NFC STUDIO */}
      {activeView === 'passports' && (
        <>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center no-print">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Digital Product Passport & QR/NFC Studio</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Publish versioned ESPR-aligned passports with persistent URLs, downloadable QR hangtag labels, and NFC tag mapping.
              </p>
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Print QR Hangtags
            </button>
          </div>

          <form
            onSubmit={handleGeneratePassport}
            className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-5 md:grid-cols-4 md:items-end no-print"
          >
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Select Garment SKU to Issue Passport</label>
              <select
                value={selectedProdId || products[0]?.id || ''}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} ({p.brandName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Optional NFC Tag UID</label>
              <input
                value={nfcUidInput}
                onChange={(e) => setNfcUidInput(e.target.value)}
                placeholder="04:A2:7C:19:E4:5B:80"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <button
              disabled={submitting || products.length === 0}
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap"
            >
              <QrCode className="h-4 w-4" />
              {submitting ? 'Publishing...' : 'Publish Passport'}
            </button>
          </form>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {passports.map((dpp) => {
              const payload = dpp.publicPayloadJson;
              const qrUrl = `/api/v1/public/passports/${encodeURIComponent(dpp.passportUid)}/qr`;
              return (
                <div key={dpp.id} className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex flex-col gap-5 sm:flex-row">
                    {/* Scannable QR Hangtag Block */}
                    <div className="flex shrink-0 flex-col items-center rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <img
                        src={qrUrl}
                        alt={`QR code for ${dpp.passportUid}`}
                        className="h-32 w-32 rounded bg-white p-1"
                      />
                      <span className="mt-2 font-mono text-[10px] font-semibold text-slate-700">
                        {dpp.passportUid}
                      </span>
                      <a
                        href={qrUrl}
                        download={`${dpp.passportUid}.png`}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline no-print"
                      >
                        <Download className="h-3 w-3" /> PNG Label
                      </a>
                    </div>

                    {/* Passport Metadata & Actions */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          Version <span className="font-mono font-semibold text-slate-800">v{dpp.versionNumber}</span> · {dpp.status}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600">{dpp.scanCount} scans</span>
                      </div>
                      <h3 className="mt-1 text-base font-semibold text-slate-900">
                        {payload?.productName || 'Garment Passport'}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {payload?.brandName} · SKU <span className="font-mono">{payload?.sku}</span> · Made in {payload?.countryOfManufacture}
                      </p>

                      <div className="mt-3 grid grid-cols-2 gap-3 border-y border-slate-100 py-3 font-mono text-xs tabular-nums">
                        <div>
                          <span className="block font-sans text-[11px] text-slate-500">Carbon Footprint</span>
                          <span className="font-semibold text-slate-900">{Number(dpp.totalCo2eKg).toFixed(2)} kg CO2e</span>
                        </div>
                        <div>
                          <span className="block font-sans text-[11px] text-slate-500">Water Footprint</span>
                          <span className="font-semibold text-slate-900">{Number(dpp.totalWaterLiters).toFixed(1)} L / unit</span>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <Nfc className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-mono">{dpp.nfcTagUid || 'No NFC tag bound'}</span>
                      </div>

                      <div className="mt-3 flex items-center gap-2 no-print">
                        <input
                          type="text"
                          value={editingNfc[dpp.id] || ''}
                          onChange={(e) => setEditingNfc({ ...editingNfc, [dpp.id]: e.target.value })}
                          placeholder="Bind/update NFC UID..."
                          className="flex-1 rounded border border-slate-200 px-2.5 py-1 font-mono text-xs"
                        />
                        <button
                          onClick={() => handleSaveNfc(dpp.id)}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Bind NFC
                        </button>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2 no-print">
                        <button
                          onClick={() => onOpenPublicPassport(dpp.passportUid)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open Consumer Portal
                        </button>
                        <button
                          onClick={() => handleCopyUrl(dpp.passportUid)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          {copiedUid === dpp.passportUid ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedUid === dpp.passportUid ? 'Copied URL' : 'Copy Public Link'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ENTERPRISE ERP INTEGRATIONS (ADAPTER PATTERN) */}
      {activeView === 'integrations' && (
        <>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">ERP & Supply Chain Integrations</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Adapter-based connectivity for SAP S/4HANA, Oracle NetSuite, Microsoft Dynamics 365, and Odoo ERP. All tests execute real HTTPS handshake verification.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form onSubmit={handleTestErp} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Plug className="h-4 w-4 text-emerald-700" />
                <h2 className="text-sm font-semibold text-slate-900">Verify Live ERP Adapter</h2>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">ERP Provider Adapter</label>
                <select
                  value={erpForm.provider}
                  onChange={(e) => setErpForm({ ...erpForm, provider: e.target.value as any })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="ODOO">Odoo ERP (Product Master & BOM)</option>
                  <option value="SAP">SAP S/4HANA (OData API_PRODUCT_SRV)</option>
                  <option value="ORACLE">Oracle NetSuite (REST Record Catalog)</option>
                  <option value="DYNAMICS">Microsoft Dynamics 365 (OData)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">HTTPS Base Endpoint URL</label>
                <input
                  required
                  type="url"
                  value={erpForm.endpointUrl}
                  onChange={(e) => setErpForm({ ...erpForm, endpointUrl: e.target.value })}
                  placeholder="https://erp.yourfactory.com"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">API Bearer Token / Credential</label>
                <input
                  required
                  type="password"
                  value={erpForm.apiKey}
                  onChange={(e) => setErpForm({ ...erpForm, apiKey: e.target.value })}
                  placeholder="Enter live ERP API key"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <button
                disabled={submitting}
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? 'Testing Handshake...' : 'Test Live Connectivity'}
              </button>

              {erpResult && (
                <div
                  className={`rounded-lg border p-4 text-xs ${
                    erpResult.reachable
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <div className="font-semibold">
                    {erpResult.provider} — {erpResult.reachable ? 'Connected' : 'Unreachable'}
                  </div>
                  <p className="mt-1">{erpResult.message}</p>
                  <div className="mt-1 font-mono text-[11px] opacity-75">Checked {new Date(erpResult.checkedAt).toLocaleTimeString()}</div>
                </div>
              )}
            </form>

            <div className="rounded-lg border border-slate-200 bg-white p-6">
              <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900">
                EU Digital Product Passport Registry Separation
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Under the EU Ecodesign for Sustainable Products Regulation (ESPR), full Digital Product Passport payloads remain hosted by the economic operator or authorized DPP service provider (this platform), while only unique product identifiers and compliance metadata sync to the central EU Registry once the European Commission publishes final textile delegated act endpoints.
              </p>
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-700">
                <div><span className="font-semibold text-slate-900">Hosting Status:</span> Live persistent URLs active (<span className="font-mono">/p/DPP-BD-*</span>)</div>
                <div><span className="font-semibold text-slate-900">EU Central Registry Sync:</span> Deferred pending official Commission API specification</div>
                <div><span className="font-semibold text-slate-900">Outbound Security:</span> HTTPS-only with private/loopback IP blocking</div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* REPORTS & IMMUTABLE AUDIT TRAIL */}
      {activeView === 'audit' && (
        <>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Reports Export & Immutable Audit Trail</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Download compliance datasets in CSV or JSON format and inspect every tenant mutation recorded in PostgreSQL.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { id: 'passports', label: 'Published Passports' },
              { id: 'products', label: 'Garment SKU Master' },
              { id: 'environmental', label: 'ESG Carbon & Water' },
              { id: 'documents', label: 'Certificates Ledger' },
            ].map((ds) => (
              <div key={ds.id} className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                  {ds.label}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => downloadAuthenticatedReport(ds.id, 'csv')}
                    className="flex-1 rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    CSV
                  </button>
                  <button
                    onClick={() => downloadAuthenticatedReport(ds.id, 'json')}
                    className="flex-1 rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    JSON
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {new Date(log.occurredAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{log.entityType}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{log.actorEmail}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* COMPANY PROFILE, RBAC & TEAM */}
      {activeView === 'company' && (
        <>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Company Tenant & Role Permissions</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Manage legal manufacturer identity embedded on Digital Product Passports and review multi-tenant RBAC access.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleUpdateCompany} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 lg:col-span-2">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Building2 className="h-4 w-4 text-emerald-700" />
                <h2 className="text-sm font-semibold text-slate-900">Legal Organization Profile</h2>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Legal Name *</label>
                  <input required value={companyForm.legalName} onChange={(e) => setCompanyForm({ ...companyForm, legalName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Organization Type</label>
                  <select value={companyForm.companyType} onChange={(e) => setCompanyForm({ ...companyForm, companyType: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    <option value="GARMENT_FACTORY">Garment Factory (Tier 1)</option>
                    <option value="TEXTILE_MILL">Textile / Spinning Mill</option>
                    <option value="BUYING_HOUSE">Buying House / Exporter</option>
                    <option value="FASHION_BRAND">Fashion Brand / EU Importer</option>
                    <option value="SUPPLIER_COMPANY">Material Supplier</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">BGMEA / BKMEA ID</label>
                  <input value={companyForm.bgmeaOrBkmeaId} onChange={(e) => setCompanyForm({ ...companyForm, bgmeaOrBkmeaId: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">City</label>
                  <input value={companyForm.city} onChange={(e) => setCompanyForm({ ...companyForm, city: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Country ISO-3</label>
                  <input maxLength={3} value={companyForm.countryCode} onChange={(e) => setCompanyForm({ ...companyForm, countryCode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Factory / Head Office Address</label>
                <input value={companyForm.addressLine} onChange={(e) => setCompanyForm({ ...companyForm, addressLine: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <button disabled={submitting} type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">
                Save Organization Profile
              </button>
            </form>

            <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
              <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900">Your Active RBAC Role</h2>
              <div>
                <label className="block text-xs font-medium text-slate-700">Workspace Role</label>
                <select
                  value={selectedRole}
                  onChange={(e) => handleUpdateRole(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                >
                  <option value="COMPANY_ADMIN">Company Admin</option>
                  <option value="FACTORY_MANAGER">Factory Manager</option>
                  <option value="ESG_MANAGER">ESG Manager</option>
                  <option value="COMPLIANCE_MANAGER">Compliance Manager</option>
                  <option value="AUDITOR">External Auditor</option>
                  <option value="BRAND_ADMIN">Brand Admin</option>
                  <option value="BUYER">International Buyer</option>
                </select>
              </div>
              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-700">Authorized Tenant Members ({team.length})</h3>
                <div className="mt-2 space-y-2">
                  {team.map((m) => (
                    <div key={m.id} className="text-xs">
                      <div className="font-medium text-slate-900">{m.fullName}</div>
                      <div className="text-slate-500">
                        {m.email} · <span className="font-mono">{m.role}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
