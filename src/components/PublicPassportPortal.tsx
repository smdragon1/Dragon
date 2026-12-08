import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Droplets,
  Leaf,
  MapPin,
  Recycle,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { PublicPassportPayload } from '../types/api';

interface PublicPassportPortalProps {
  passportUid: string;
  onBack: () => void;
}

interface PublicPassportResponse {
  passportUid: string;
  versionNumber: number;
  status: string;
  nfcTagUid: string | null;
  scanCount: number;
  publishedAt: string | null;
  payload: PublicPassportPayload;
}

export const PublicPassportPortal: React.FC<PublicPassportPortalProps> = ({
  passportUid,
  onBack,
}) => {
  const [data, setData] = useState<PublicPassportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<PublicPassportResponse>(
      `/api/v1/public/passports/${encodeURIComponent(passportUid)}`,
      { publicRoute: true }
    )
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || 'Digital Product Passport not found');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [passportUid]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-12">
        <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">Loading verified Digital Product Passport...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-12">
        <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center">
          <h1 className="text-lg font-semibold text-slate-900">Passport Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{error || 'This identifier could not be verified.'}</p>
          <button
            onClick={onBack}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Return to Garment Passport
          </button>
        </div>
      </div>
    );
  }

  const p = data.payload;
  const barColors = ['bg-emerald-700', 'bg-slate-800', 'bg-teal-600', 'bg-slate-400'];

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-xl">
        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Platform
          </button>
          <span className="font-mono text-xs text-slate-500">EU ESPR Consumer View · v{data.versionNumber}</span>
        </div>

        {/* Garment Hangtag Card */}
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Header Identity */}
          <header className="border-b border-slate-200 bg-slate-900 px-6 py-6 text-white">
            <div className="flex items-center justify-between gap-2 text-xs text-emerald-300">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <ShieldCheck className="h-4 w-4" />
                Verified Digital Product Passport
              </span>
              <span className="font-mono text-slate-300">{data.passportUid}</span>
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white">{p.productName}</h1>
            <p className="mt-1 text-sm text-slate-300">
              {p.brandName} · {p.category}
              {p.color ? ` · ${p.color}` : ''}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs text-slate-300">
              <span>SKU: {p.sku}</span>
              <span>Batch: {p.batchCode || 'Standard'}</span>
              <span>Origin: {p.countryOfManufacture}</span>
              <span>Weight: {p.weightGrams} g</span>
            </div>
          </header>

          {/* Environmental Footprint Strip */}
          <section className="grid grid-cols-2 divide-x divide-slate-200 border-b border-slate-200 bg-slate-50">
            <div className="p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Leaf className="h-3.5 w-3.5 text-emerald-700" />
                Carbon Footprint
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {p.totalCo2eKg} <span className="text-xs font-normal text-slate-500">kg CO2e</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">Scope 1–3 product-allocated</p>
            </div>
            <div className="p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Droplets className="h-3.5 w-3.5 text-teal-700" />
                Water Footprint
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {p.totalWaterLiters} <span className="text-xs font-normal text-slate-500">Liters</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">Metered wet processing</p>
            </div>
          </section>

          <div className="divide-y divide-slate-200">
            {/* Manufacturer */}
            <section className="p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Manufacturer & Production Origin
              </h2>
              <div className="mt-2 flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{p.manufacturerLegalName}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {p.manufacturerCity ? `${p.manufacturerCity}, ` : ''}{p.countryOfManufacture}
                  </div>
                </div>
                {p.manufacturerBgmeaId && (
                  <span className="font-mono text-xs text-slate-600">{p.manufacturerBgmeaId}</span>
                )}
              </div>
            </section>

            {/* Material Composition */}
            <section className="p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Verified Material Composition
              </h2>
              <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                {p.materials.map((m, idx) => (
                  <div
                    key={idx}
                    style={{ width: `${m.percentage}%` }}
                    className={barColors[idx % barColors.length]}
                  />
                ))}
              </div>
              <ul className="mt-4 space-y-2.5 text-sm">
                {p.materials.map((m, idx) => (
                  <li key={idx} className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900">{m.name}</div>
                      <div className="text-xs text-slate-500">
                        Origin {m.originCountry}
                        {m.organic ? ' · Certified Organic' : ''}
                        {m.recycled ? ' · Recycled Content' : ''}
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {m.percentage}%
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Supply Chain Traceability Journey */}
            <section className="p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Supply Chain Journey (Tier 4 → Export)
              </h2>
              <ol className="mt-3 space-y-3">
                {p.supplyChain.map((stage, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span className="mt-0.5 font-mono text-xs font-semibold text-emerald-700">
                      0{idx + 1}
                    </span>
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900">{stage.processName}</span>
                        <span className="font-mono text-xs text-slate-500">{stage.countryCode}</span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {stage.tier.replace('_', ' ')} · {stage.facilityName}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {/* Verified Public Certificates */}
            {p.certificates.length > 0 && (
              <section className="p-6">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Verified Sustainability Certifications
                </h2>
                <div className="mt-3 space-y-2.5">
                  {p.certificates.map((cert, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-3 text-sm">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                        <div>
                          <div className="font-medium text-slate-900">{cert.certificateType}</div>
                          <div className="text-xs text-slate-500">
                            {cert.issuedBy}
                            {cert.certificateNumber ? ` · #${cert.certificateNumber}` : ''}
                          </div>
                        </div>
                      </div>
                      {cert.expiryDate && (
                        <span className="font-mono text-xs text-slate-500">Valid {cert.expiryDate}</span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Durability & Quality */}
            {p.qualityTests.length > 0 && (
              <section className="p-6">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Durability & Lab Quality Results
                </h2>
                <div className="mt-3 divide-y divide-slate-100 text-xs">
                  {p.qualityTests.map((t, idx) => (
                    <div key={idx} className="flex items-center justify-between py-2">
                      <div>
                        <span className="font-medium text-slate-900">{t.testType}</span>
                        <span className="ml-2 font-mono text-slate-500">{t.testStandard}</span>
                      </div>
                      <span className="font-mono font-medium text-emerald-700">
                        {t.measuredValue} · {t.passed ? 'Pass' : 'Fail'}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Care, Repair & Circularity */}
            <section className="space-y-3 p-6 text-xs text-slate-700">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Care, Repair & End-of-Life Recycling
              </h2>
              <div className="flex items-start gap-2.5">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <span className="font-semibold text-slate-900">Care:</span> {p.careInstructions}
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <span className="font-semibold text-slate-900">Repairability:</span> {p.repairInstructions}
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Recycle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  <span className="font-semibold text-slate-900">Recycling:</span> {p.recyclingInstructions}
                </div>
              </div>
            </section>
          </div>

          <footer className="border-t border-slate-200 bg-slate-50 px-6 py-4 text-[11px] text-slate-500">
            Public consumer snapshot published {data.publishedAt ? new Date(data.publishedAt).toLocaleDateString() : 'verified'}. Commercial pricing, private supplier contracts, and confidential worker records are strictly excluded from public view.
          </footer>
        </article>
      </div>
    </div>
  );
};
