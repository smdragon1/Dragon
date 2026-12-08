import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ArrowRight, Download, QrCode, AlertTriangle, FileCheck2, ShieldCheck } from 'lucide-react';
import { DashboardSummary, WorkspaceUser } from '../types/api';
import { downloadAuthenticatedReport } from '../lib/apiClient';

interface OverviewSectionProps {
  dashboard: DashboardSummary | null;
  loading: boolean;
  user: WorkspaceUser;
  onNavigate: (tab: string) => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  dashboard,
  loading,
  user,
  onNavigate,
}) => {
  if (loading || !dashboard) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-lg border border-slate-200 bg-white p-5">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-20 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-72 rounded-lg border border-slate-200 bg-white p-5" />
          <div className="h-72 rounded-lg border border-slate-200 bg-white p-5" />
        </div>
      </div>
    );
  }

  const { kpis, carbonByScope, waterByProduct, expiringDocuments, recentAudit } = dashboard;

  return (
    <div className="space-y-8">
      {/* Contextual Operational Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {user.company.legalName} · {user.company.city || user.company.countryCode}
            {user.company.bgmeaOrBkmeaId ? ` · ${user.company.bgmeaOrBkmeaId}` : ''}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Compliance & Traceability Overview
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => downloadAuthenticatedReport('passports', 'csv')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export DPP CSV
          </button>
          <button
            onClick={() => onNavigate('passports')}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
          >
            <QrCode className="h-3.5 w-3.5" />
            Issue New Passport
          </button>
        </div>
      </div>

      {/* Primary KPI Grid (Single Elevation, Tabular Numerals, Zero Pill Clutter) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Published Digital Passports</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {kpis.publishedPassports}
            </span>
            <span className="text-xs text-slate-500">
              across {kpis.totalProducts} SKUs
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="font-mono tabular-nums">{kpis.totalQrScans} consumer QR scans</span>
            <button onClick={() => onNavigate('passports')} className="font-medium text-emerald-700 hover:underline">
              Manage
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Tracked Product Emissions</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {kpis.trackedCo2eKg.toFixed(2)}
            </span>
            <span className="text-xs text-slate-500">kg CO2e</span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="font-mono tabular-nums">{kpis.avgRecycledWaterPercent}% avg ETP water reuse</span>
            <button onClick={() => onNavigate('carbon')} className="font-medium text-emerald-700 hover:underline">
              Calculator
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Verified Supply Chain Partners</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {kpis.verifiedSuppliers}/{kpis.totalSuppliers}
            </span>
            <span className="text-xs text-slate-500">Tier 1–4 facilities</span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              {kpis.regulatoryCompliantCount}/{kpis.regulatoryTotalCount} rules compliant
            </span>
            <button onClick={() => onNavigate('suppliers')} className="font-medium text-emerald-700 hover:underline">
              Directory
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Action Queue & Alerts</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {kpis.pendingVerifications + kpis.openGrievances + kpis.restrictedChemAlerts}
            </span>
            <span className="text-xs text-slate-500">items requiring review</span>
          </div>
          <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>{kpis.pendingVerifications} certs</span>
            <span aria-hidden="true">·</span>
            <span>{kpis.openGrievances} grievances</span>
            <span aria-hidden="true">·</span>
            <span className={kpis.restrictedChemAlerts > 0 ? 'font-medium text-amber-700' : ''}>
              {kpis.restrictedChemAlerts} MRSL
            </span>
          </div>
        </div>
      </div>

      {/* Analytics Row: Scope 1/2/3 Carbon & Water Reuse Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Carbon Emissions by GHG Scope</h2>
              <p className="mt-0.5 text-xs text-slate-500">Product-allocated kg CO2e across logged manufacturing batches</p>
            </div>
            <button
              onClick={() => onNavigate('carbon')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
            >
              Open Ledger <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-6 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={carbonByScope} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="scope" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="co2eKg" name="kg CO2e" fill="#047857" radius={[4, 4, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Product Water Footprint & ETP Reuse</h2>
              <p className="mt-0.5 text-xs text-slate-500">Blue water consumption (liters/garment) vs ETP recycled share</p>
            </div>
            <button
              onClick={() => onNavigate('water')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
            >
              ETP Lab <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-6 h-56 w-full">
            {waterByProduct.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No product water measurements logged yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={waterByProduct} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="waterLiters" name="Liters / Garment" fill="#0F172A" radius={[4, 4, 0, 0]} maxBarSize={42} />
                  <Bar dataKey="recycledPercent" name="ETP Recycled (%)" fill="#0D9488" radius={[4, 4, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Operational Ledgers: Certificate Expiries & Immutable Audit Trail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Certificate Validity Schedule</h2>
            <button
              onClick={() => onNavigate('documents')}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              Verification Queue
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {expiringDocuments.map((doc) => (
              <div key={doc.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-900">{doc.title}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                    <span>{doc.certificateType || doc.docType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{doc.certificateNumber || 'Unnumbered'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{doc.issuedBy}</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-xs text-slate-700 tabular-nums">
                    Exp {doc.expiryDate || 'N/A'}
                  </div>
                  <div
                    className={`mt-0.5 text-xs font-medium ${
                      doc.verificationStatus === 'APPROVED'
                        ? 'text-emerald-700'
                        : doc.verificationStatus === 'PENDING'
                        ? 'text-amber-700'
                        : 'text-red-700'
                    }`}
                  >
                    {doc.verificationStatus === 'APPROVED' ? 'Verified' : doc.verificationStatus === 'PENDING' ? 'Pending Review' : doc.verificationStatus}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Audit Trail</h2>
            <button
              onClick={() => onNavigate('audit')}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              Full Ledger
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentAudit.map((entry) => (
              <div key={entry.id} className="px-5 py-3.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-900">{entry.action.replace(/_/g, ' ')}</span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {new Date(entry.occurredAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">{entry.details}</p>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                  <span>{entry.actorEmail}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.entityType}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Compliance Shortcuts */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          onClick={() => onNavigate('chemicals')}
          className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <div className="text-sm font-semibold text-slate-900">MRSL & REACH Screening</div>
            <p className="mt-0.5 text-xs text-slate-600">
              {kpis.restrictedChemAlerts} monitored substance flagged in dye & finishing inventory.
            </p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('documents')}
          className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300"
        >
          <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <div>
            <div className="text-sm font-semibold text-slate-900">Evidence Verification</div>
            <p className="mt-0.5 text-xs text-slate-600">
              {kpis.pendingVerifications} Scope or Transaction Certificate awaiting reviewer sign-off.
            </p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('regulatory')}
          className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
          <div>
            <div className="text-sm font-semibold text-slate-900">EU ESPR & BD Compliance</div>
            <p className="mt-0.5 text-xs text-slate-600">
              Separate legal mandates, voluntary certifications, and buyer specifications.
            </p>
          </div>
        </button>
      </div>
    </div>
  );
};
