import React, { useState } from 'react';
import { Calculator, Plus, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  ChemicalItem,
  EnvironmentalRecordItem,
  ProductItem,
  QualityTestItem,
} from '../types/api';
import { apiRequest } from '../lib/apiClient';

interface EsgEnvironmentSectionProps {
  activeView: 'carbon' | 'water' | 'waste' | 'chemicals' | 'quality';
  environmental: EnvironmentalRecordItem[];
  chemicals: ChemicalItem[];
  qualityTests: QualityTestItem[];
  products: ProductItem[];
  onRefresh: () => Promise<void>;
}

export const EsgEnvironmentSection: React.FC<EsgEnvironmentSectionProps> = ({
  activeView,
  environmental,
  chemicals,
  qualityTests,
  products,
  onRefresh,
}) => {
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Strategy Pattern Carbon Calculator State
  const [carbonCalc, setCarbonCalc] = useState({
    strategyType: 'SCOPE_2_ELECTRICITY' as 'SCOPE_1_FUEL' | 'SCOPE_2_ELECTRICITY' | 'SCOPE_3_TRANSPORT',
    subType: 'BD_NATIONAL_GRID',
    activityQuantity: '4.5',
    activityUnit: 'kWh',
    category: 'Knitting & Sewing Electricity Allocation',
    reportingPeriod: '2026-Q4',
    productId: products[0]?.id || '',
    notes: '',
  });
  const [lastCalcResult, setLastCalcResult] = useState<{ scope: string; co2eKg: number; emissionFactor: number; methodology: string } | null>(null);

  // Water / ETP Form State
  const [waterForm, setWaterForm] = useState({
    recordType: 'WASTEWATER' as 'WATER' | 'WASTEWATER',
    productId: '',
    category: 'Biological ETP Outlet Lab Sample',
    activityQuantity: '1150',
    activityUnit: 'm³/day',
    waterLiters: '',
    recycledPercent: '45',
    phLevel: '7.3',
    bodMgL: '16.5',
    codMgL: '68.0',
    tssMgL: '19.0',
    methodology: 'ZDHC Wastewater Guidelines v2.1 & BD DoE ECR 2023',
    reportingPeriod: '2026-11',
  });

  // Waste / Energy Form State
  const [wasteForm, setWasteForm] = useState({
    recordType: 'WASTE' as 'WASTE' | 'ENERGY',
    category: 'Cutting Room Cotton Jhut Textile Scrap',
    activityQuantity: '2450',
    activityUnit: 'kg',
    recycledPercent: '92',
    methodology: 'Circular Fashion Partnership Segregation Ledger',
    reportingPeriod: '2026-Q4',
  });

  // Chemical Form State
  const [chemForm, setChemForm] = useState({
    chemicalName: '',
    casNumber: '',
    supplierName: '',
    usageProcess: 'Wet Dyeing',
    reachStatus: 'COMPLIANT' as 'COMPLIANT' | 'SVHC_MONITORED' | 'RESTRICTED',
    mrslZdhcLevel: 'Level 3' as 'Level 3' | 'Level 2' | 'Level 1' | 'Non-Conformant',
    sdsReference: '',
    monthlyUsageKg: '50',
  });

  // Quality Test Form State
  const [qualForm, setQualForm] = useState({
    productId: products[0]?.id || '',
    testType: 'COLOUR_FASTNESS',
    testStandard: 'ISO 105-C06',
    measuredValue: 'Grade 4-5',
    thresholdSpec: '≥ Grade 4',
    passed: true,
    labName: 'Intertek Dhaka Lab',
    testDate: new Date().toISOString().slice(0, 10),
  });

  const handleStrategyChange = (strategyType: 'SCOPE_1_FUEL' | 'SCOPE_2_ELECTRICITY' | 'SCOPE_3_TRANSPORT') => {
    if (strategyType === 'SCOPE_1_FUEL') {
      setCarbonCalc({ ...carbonCalc, strategyType, subType: 'NATURAL_GAS_M3', activityUnit: 'm³', category: 'Factory Boiler Natural Gas' });
    } else if (strategyType === 'SCOPE_2_ELECTRICITY') {
      setCarbonCalc({ ...carbonCalc, strategyType, subType: 'BD_NATIONAL_GRID', activityUnit: 'kWh', category: 'Sewing & Knitting Grid Electricity' });
    } else {
      setCarbonCalc({ ...carbonCalc, strategyType, subType: 'SEA_FREIGHT', activityUnit: 'ton-km', category: 'Export Container Maritime Freight' });
    }
  };

  const handleCalculateCarbon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const data = await apiRequest<{ calculation: any }>('/api/v1/environmental/calculate-carbon', {
        method: 'POST',
        body: {
          ...carbonCalc,
          activityQuantity: Number(carbonCalc.activityQuantity),
          productId: carbonCalc.productId || null,
          persist: true,
        },
      });
      setLastCalcResult(data.calculation);
      setFeedback({ type: 'ok', text: `Calculated ${data.calculation.co2eKg} kg CO2e (${data.calculation.scope}) and saved to PostgreSQL.` });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Calculation failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveWater = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/environmental', {
        method: 'POST',
        body: {
          ...waterForm,
          scope: waterForm.productId ? 'PRODUCT_LEVEL' : 'FACTORY_LEVEL',
          productId: waterForm.productId || null,
          activityQuantity: Number(waterForm.activityQuantity),
          waterLiters: waterForm.waterLiters ? Number(waterForm.waterLiters) : null,
          recycledPercent: waterForm.recycledPercent ? Number(waterForm.recycledPercent) : null,
          phLevel: waterForm.recordType === 'WASTEWATER' ? Number(waterForm.phLevel) : null,
          bodMgL: waterForm.recordType === 'WASTEWATER' ? Number(waterForm.bodMgL) : null,
          codMgL: waterForm.recordType === 'WASTEWATER' ? Number(waterForm.codMgL) : null,
          tssMgL: waterForm.recordType === 'WASTEWATER' ? Number(waterForm.tssMgL) : null,
        },
      });
      setFeedback({ type: 'ok', text: `${waterForm.recordType} telemetry persisted to PostgreSQL.` });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to save water record' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/environmental', {
        method: 'POST',
        body: {
          ...wasteForm,
          scope: 'FACTORY_LEVEL',
          activityQuantity: Number(wasteForm.activityQuantity),
          recycledPercent: Number(wasteForm.recycledPercent),
        },
      });
      setFeedback({ type: 'ok', text: 'Factory waste/energy record persisted.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Save failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveChemical = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/chemicals', {
        method: 'POST',
        body: { ...chemForm, monthlyUsageKg: Number(chemForm.monthlyUsageKg) },
      });
      setChemForm({
        chemicalName: '',
        casNumber: '',
        supplierName: '',
        usageProcess: 'Wet Dyeing',
        reachStatus: 'COMPLIANT',
        mrslZdhcLevel: 'Level 3',
        sdsReference: '',
        monthlyUsageKg: '50',
      });
      setFeedback({ type: 'ok', text: 'Chemical added to REACH / ZDHC MRSL inventory.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to register chemical' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveQuality = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/quality-tests', {
        method: 'POST',
        body: { ...qualForm, productId: qualForm.productId || products[0]?.id },
      });
      setFeedback({ type: 'ok', text: 'Garment durability lab result saved.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to save lab test' });
    } finally {
      setSubmitting(false);
    }
  };

  const carbonRecords = environmental.filter((r) => r.recordType === 'CARBON');
  const waterRecords = environmental.filter((r) => r.recordType === 'WATER' || r.recordType === 'WASTEWATER');
  const wasteEnergyRecords = environmental.filter((r) => r.recordType === 'WASTE' || r.recordType === 'ENERGY');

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
          <button onClick={() => setFeedback(null)} className="text-xs font-medium underline">Dismiss</button>
        </div>
      )}

      {/* CARBON MANAGEMENT + LIVE STRATEGY CALCULATOR */}
      {activeView === 'carbon' && (
        <>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Carbon Accounting & GHG Scope Calculator</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Reproducible Scope 1, Scope 2, and Scope 3 emission calculations backed by IPCC, GHG Protocol, and GLEC factors.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleCalculateCarbon} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-1">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Calculator className="h-4 w-4 text-emerald-700" />
                <h2 className="text-sm font-semibold text-slate-900">Calculate & Log Emission</h2>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Calculation Strategy</label>
                <select
                  value={carbonCalc.strategyType}
                  onChange={(e) => handleStrategyChange(e.target.value as any)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="SCOPE_1_FUEL">Scope 1 · Stationary Fuel Combustion</option>
                  <option value="SCOPE_2_ELECTRICITY">Scope 2 · Electricity Grid / Solar</option>
                  <option value="SCOPE_3_TRANSPORT">Scope 3 · Freight Transport (GLEC)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Emission Factor Profile</label>
                <select
                  value={carbonCalc.subType}
                  onChange={(e) => setCarbonCalc({ ...carbonCalc, subType: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  {carbonCalc.strategyType === 'SCOPE_1_FUEL' && (
                    <>
                      <option value="NATURAL_GAS_M3">Natural Gas (2.02 kg CO2e / m³)</option>
                      <option value="DIESEL_LITERS">Diesel Generator (2.68 kg CO2e / L)</option>
                      <option value="LPG_KG">LPG (2.98 kg CO2e / kg)</option>
                    </>
                  )}
                  {carbonCalc.strategyType === 'SCOPE_2_ELECTRICITY' && (
                    <>
                      <option value="BD_NATIONAL_GRID">Bangladesh Grid (0.620 kg CO2e / kWh)</option>
                      <option value="SOLAR_ROOFTOP">Captive Rooftop Solar (0.041 kg CO2e / kWh)</option>
                      <option value="EU_GRID_AVG">EU-27 Grid Average (0.251 kg CO2e / kWh)</option>
                    </>
                  )}
                  {carbonCalc.strategyType === 'SCOPE_3_TRANSPORT' && (
                    <>
                      <option value="SEA_FREIGHT">Maritime Sea Freight (0.016 kg / tkm)</option>
                      <option value="ROAD_TRUCK">Heavy Road Freight (0.096 kg / tkm)</option>
                      <option value="RAIL">Intermodal Rail (0.028 kg / tkm)</option>
                      <option value="AIR_FREIGHT">Air Freight (0.602 kg / tkm)</option>
                    </>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Activity Quantity</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={carbonCalc.activityQuantity}
                    onChange={(e) => setCarbonCalc({ ...carbonCalc, activityQuantity: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Unit</label>
                  <input
                    required
                    value={carbonCalc.activityUnit}
                    onChange={(e) => setCarbonCalc({ ...carbonCalc, activityUnit: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Allocate to Product SKU</label>
                <select
                  value={carbonCalc.productId}
                  onChange={(e) => setCarbonCalc({ ...carbonCalc, productId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Factory-Level Allocation (Unassigned)</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Activity Description</label>
                <input
                  required
                  value={carbonCalc.category}
                  onChange={(e) => setCarbonCalc({ ...carbonCalc, category: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <button
                disabled={submitting}
                type="submit"
                className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                {submitting ? 'Calculating...' : 'Calculate & Save CO2e Record'}
              </button>

              {lastCalcResult && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="font-semibold text-slate-900">
                    Computed: <span className="font-mono text-emerald-700">{lastCalcResult.co2eKg} kg CO2e</span>
                  </div>
                  <div className="mt-1 text-slate-600">{lastCalcResult.methodology}</div>
                </div>
              )}
            </form>

            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white lg:col-span-2">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Scope</th>
                    <th className="px-4 py-3">Activity & Methodology</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3 text-right">CO2e (kg)</th>
                    <th className="px-4 py-3">Period</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {carbonRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                        {(r.scope || 'N/A').replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{r.category}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{r.methodology}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {Number(r.activityQuantity).toFixed(2)} {r.activityUnit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                        {Number(r.co2eKg || 0).toFixed(3)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{r.reportingPeriod}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* WATER & ETP WASTEWATER */}
      {activeView === 'water' && (
        <>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Water Footprint & ETP Wastewater Lab</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Separate product-level wet-processing water usage from factory Effluent Treatment Plant (ETP) discharge monitoring (BD DoE ECR 2023).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleSaveWater} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">Log Water or ETP Lab Reading</h2>
              <div>
                <label className="block text-xs font-medium text-slate-700">Record Type</label>
                <select value={waterForm.recordType} onChange={(e) => setWaterForm({ ...waterForm, recordType: e.target.value as any })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  <option value="WASTEWATER">Factory ETP Discharge (pH/BOD/COD/TSS)</option>
                  <option value="WATER">Product Water Footprint (Liters / Garment)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Description</label>
                <input required value={waterForm.category} onChange={(e) => setWaterForm({ ...waterForm, category: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              </div>
              {waterForm.recordType === 'WATER' ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Liters / Unit</label>
                    <input required type="number" step="0.1" value={waterForm.waterLiters} onChange={(e) => setWaterForm({ ...waterForm, waterLiters: e.target.value, activityQuantity: e.target.value, activityUnit: 'liters' })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">ETP Recycled %</label>
                    <input type="number" value={waterForm.recycledPercent} onChange={(e) => setWaterForm({ ...waterForm, recycledPercent: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">pH (Limit 6.5–8.5)</label>
                    <input type="number" step="0.1" value={waterForm.phLevel} onChange={(e) => setWaterForm({ ...waterForm, phLevel: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">BOD mg/L (&lt;30)</label>
                    <input type="number" step="0.1" value={waterForm.bodMgL} onChange={(e) => setWaterForm({ ...waterForm, bodMgL: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">COD mg/L (&lt;150)</label>
                    <input type="number" step="0.1" value={waterForm.codMgL} onChange={(e) => setWaterForm({ ...waterForm, codMgL: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">TSS mg/L (&lt;50)</label>
                    <input type="number" step="0.1" value={waterForm.tssMgL} onChange={(e) => setWaterForm({ ...waterForm, tssMgL: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
              )}
              <button disabled={submitting} type="submit" className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">
                Save Water / ETP Record
              </button>
            </form>

            <div className="space-y-4 lg:col-span-2">
              {waterRecords.map((r) => {
                const isEtp = r.recordType === 'WASTEWATER';
                const bodOk = !r.bodMgL || Number(r.bodMgL) <= 30;
                const codOk = !r.codMgL || Number(r.codMgL) <= 150;
                return (
                  <div key={r.id} className="rounded-lg border border-slate-200 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-medium text-slate-500">
                          {r.recordType} · {r.scope?.replace('_', ' ')} · Period {r.reportingPeriod}
                        </div>
                        <h3 className="mt-0.5 text-sm font-semibold text-slate-900">{r.category}</h3>
                      </div>
                      <span className={`text-xs font-medium ${bodOk && codOk ? 'text-emerald-700' : 'text-red-700'}`}>
                        {isEtp ? (bodOk && codOk ? 'Within DoE Statutory Limits' : 'Exceeds Limit') : `${Number(r.waterLiters || 0).toFixed(1)} L / garment`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{r.methodology}</p>
                    {isEtp ? (
                      <div className="mt-4 grid grid-cols-4 gap-3 border-t border-slate-100 pt-3 font-mono text-xs tabular-nums">
                        <div><span className="block text-slate-500">pH</span><span className="font-semibold text-slate-900">{r.phLevel}</span></div>
                        <div><span className="block text-slate-500">BOD</span><span className="font-semibold text-slate-900">{r.bodMgL} mg/L</span></div>
                        <div><span className="block text-slate-500">COD</span><span className="font-semibold text-slate-900">{r.codMgL} mg/L</span></div>
                        <div><span className="block text-slate-500">TSS</span><span className="font-semibold text-slate-900">{r.tssMgL} mg/L</span></div>
                      </div>
                    ) : (
                      <div className="mt-3 border-t border-slate-100 pt-3 font-mono text-xs text-slate-700 tabular-nums">
                        ETP Recycled Water Share: {r.recycledPercent || 0}%
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* WASTE & RENEWABLE ENERGY */}
      {activeView === 'waste' && (
        <>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Solid Waste (Jhut) & Renewable Energy</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Track post-industrial textile clipping diversion rates and captive rooftop solar PV energy generation.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleSaveWaste} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">Log Waste or Energy Stream</h2>
              <select value={wasteForm.recordType} onChange={(e) => setWasteForm({ ...wasteForm, recordType: e.target.value as any })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="WASTE">Solid Textile / Packaging Waste</option>
                <option value="ENERGY">Renewable / Grid Energy Telemetry</option>
              </select>
              <input required value={wasteForm.category} onChange={(e) => setWasteForm({ ...wasteForm, category: e.target.value })} placeholder="Stream description" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" value={wasteForm.activityQuantity} onChange={(e) => setWasteForm({ ...wasteForm, activityQuantity: e.target.value })} placeholder="Quantity" className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                <input required value={wasteForm.activityUnit} onChange={(e) => setWasteForm({ ...wasteForm, activityUnit: e.target.value })} placeholder="kg / kWh" className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
              </div>
              <input type="number" value={wasteForm.recycledPercent} onChange={(e) => setWasteForm({ ...wasteForm, recycledPercent: e.target.value })} placeholder="Recycled / Renewable %" className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
              <button disabled={submitting} type="submit" className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">
                Save Record
              </button>
            </form>

            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white lg:col-span-2">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Stream & Methodology</th>
                    <th className="px-4 py-3 text-right">Volume</th>
                    <th className="px-4 py-3 text-right">Circular / Renewable %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {wasteEnergyRecords.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">{r.recordType}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{r.category}</div>
                        <div className="text-xs text-slate-500">{r.methodology}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {Number(r.activityQuantity).toLocaleString()} {r.activityUnit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                        {r.recycledPercent || 0}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* CHEMICAL COMPLIANCE (CAS / REACH / ZDHC MRSL) */}
      {activeView === 'chemicals' && (
        <>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Chemical Inventory — REACH & ZDHC MRSL</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Monitor dyestuffs, softeners, and auxiliaries by CAS number, SDS documentation, and restricted substance alerts.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleSaveChemical} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">Add Chemical Formulation</h2>
              <input required value={chemForm.chemicalName} onChange={(e) => setChemForm({ ...chemForm, chemicalName: e.target.value })} placeholder="Formulation Name *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <input required value={chemForm.casNumber} onChange={(e) => setChemForm({ ...chemForm, casNumber: e.target.value })} placeholder="CAS Number *" className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                <input required type="number" value={chemForm.monthlyUsageKg} onChange={(e) => setChemForm({ ...chemForm, monthlyUsageKg: e.target.value })} placeholder="kg / month" className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
              </div>
              <input required value={chemForm.supplierName} onChange={(e) => setChemForm({ ...chemForm, supplierName: e.target.value })} placeholder="Chemical Supplier *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <select value={chemForm.reachStatus} onChange={(e) => setChemForm({ ...chemForm, reachStatus: e.target.value as any })} className="rounded-lg border border-slate-300 px-2 py-2 text-xs">
                  <option value="COMPLIANT">REACH Compliant</option>
                  <option value="SVHC_MONITORED">SVHC Monitored</option>
                  <option value="RESTRICTED">Restricted Alert</option>
                </select>
                <select value={chemForm.mrslZdhcLevel} onChange={(e) => setChemForm({ ...chemForm, mrslZdhcLevel: e.target.value as any })} className="rounded-lg border border-slate-300 px-2 py-2 text-xs">
                  <option value="Level 3">ZDHC Level 3</option>
                  <option value="Level 2">ZDHC Level 2</option>
                  <option value="Level 1">ZDHC Level 1</option>
                  <option value="Non-Conformant">Non-Conformant</option>
                </select>
              </div>
              <button disabled={submitting} type="submit" className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">
                <Plus className="h-3.5 w-3.5" /> Register Chemical
              </button>
            </form>

            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white lg:col-span-2">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Chemical & CAS</th>
                    <th className="px-4 py-3">Process & Supplier</th>
                    <th className="px-4 py-3">REACH / ZDHC</th>
                    <th className="px-4 py-3 text-right">Usage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {chemicals.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 font-medium text-slate-900">
                          {c.restrictedAlert && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />}
                          {c.chemicalName}
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-slate-500">CAS {c.casNumber} · {c.sdsReference || 'No SDS'}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{c.usageProcess}</div>
                        <div className="text-slate-400">{c.supplierName}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className={`font-medium ${c.restrictedAlert ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {c.reachStatus.replace('_', ' ')}
                        </div>
                        <div className="font-mono text-slate-500">ZDHC {c.mrslZdhcLevel}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {Number(c.monthlyUsageKg).toFixed(1)} kg/mo
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* QUALITY & DURABILITY LAB TESTS */}
      {activeView === 'quality' && (
        <>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Quality & Durability Lab Testing</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              ISO and ASTM physical durability test evidence linked directly to Digital Product Passports.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleSaveQuality} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">Record Lab Test</h2>
              <select value={qualForm.productId} onChange={(e) => setQualForm({ ...qualForm, productId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input required value={qualForm.testType} onChange={(e) => setQualForm({ ...qualForm, testType: e.target.value })} placeholder="Test Type" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <input required value={qualForm.testStandard} onChange={(e) => setQualForm({ ...qualForm, testStandard: e.target.value })} placeholder="ISO Standard" className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input required value={qualForm.measuredValue} onChange={(e) => setQualForm({ ...qualForm, measuredValue: e.target.value })} placeholder="Measured Result" className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                <input required value={qualForm.thresholdSpec} onChange={(e) => setQualForm({ ...qualForm, thresholdSpec: e.target.value })} placeholder="Threshold Spec" className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
              </div>
              <input required value={qualForm.labName} onChange={(e) => setQualForm({ ...qualForm, labName: e.target.value })} placeholder="Accredited Lab" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <label className="inline-flex items-center gap-2 text-xs">
                <input type="checkbox" checked={qualForm.passed} onChange={(e) => setQualForm({ ...qualForm, passed: e.target.checked })} />
                Passed buyer & ISO threshold
              </label>
              <button disabled={submitting} type="submit" className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">
                Save Lab Result
              </button>
            </form>

            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white lg:col-span-2">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Test & Standard</th>
                    <th className="px-4 py-3">Measured vs Spec</th>
                    <th className="px-4 py-3">Accredited Lab</th>
                    <th className="px-4 py-3">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {qualityTests.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{t.testType.replace(/_/g, ' ')}</div>
                        <div className="font-mono text-xs text-slate-500">{t.testStandard}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                        {t.measuredValue} <span className="text-slate-400">({t.thresholdSpec})</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {t.labName} · <span className="font-mono">{t.testDate}</span>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">
                        <span className={`inline-flex items-center gap-1 ${t.passed ? 'text-emerald-700' : 'text-red-700'}`}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t.passed ? 'Pass' : 'Fail'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
