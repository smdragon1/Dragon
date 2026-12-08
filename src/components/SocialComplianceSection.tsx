import React, { useState } from 'react';
import { Lock, CheckCircle2, XCircle, Plus, Shield } from 'lucide-react';
import {
  DocumentItem,
  GrievanceItem,
  ProductItem,
  RegulatoryAssessmentItem,
  SocialRecordItem,
} from '../types/api';
import { apiRequest } from '../lib/apiClient';

interface SocialComplianceSectionProps {
  activeView: 'social' | 'grievances' | 'documents' | 'regulatory';
  socialRecords: SocialRecordItem[];
  grievances: GrievanceItem[];
  documents: DocumentItem[];
  regulatory: RegulatoryAssessmentItem[];
  products: ProductItem[];
  onRefresh: () => Promise<void>;
}

export const SocialComplianceSection: React.FC<SocialComplianceSectionProps> = ({
  activeView,
  socialRecords,
  grievances,
  documents,
  regulatory,
  products,
  onRefresh,
}) => {
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [regFilter, setRegFilter] = useState<string>('ALL');

  // Social Audit Form
  const [socialForm, setSocialForm] = useState({
    facilityName: 'Dhaka Green Knitwear Ltd. (Gazipur Main Plant)',
    recordType: 'SOCIAL_AUDIT',
    standardName: 'amfori BSCI / WRAP / RSC',
    auditorName: '',
    auditDate: new Date().toISOString().slice(0, 10),
    ratingOrMetric: '',
    findingsSummary: '',
    correctiveActionPlan: '',
    status: 'VERIFIED',
  });

  // Grievance Form
  const [grvForm, setGrvForm] = useState({
    category: 'SAFETY',
    severity: 'MEDIUM',
    anonymous: true,
    description: '',
  });

  // Document Form
  const [docForm, setDocForm] = useState({
    productId: '',
    docType: 'CERTIFICATE',
    title: '',
    certificateType: 'GOTS',
    certificateNumber: '',
    issuedBy: 'Control Union Certifications',
    expiryDate: '2027-12-31',
    isPublicSafe: true,
  });

  const [reviewComment, setReviewComment] = useState<Record<string, string>>({});

  const handleSaveSocial = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/social', { method: 'POST', body: socialForm });
      setSocialForm({ ...socialForm, auditorName: '', ratingOrMetric: '', findingsSummary: '', correctiveActionPlan: '' });
      setFeedback({ type: 'ok', text: 'Social compliance & safety audit record stored.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not save social record' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/grievances', { method: 'POST', body: grvForm });
      setGrvForm({ category: 'SAFETY', severity: 'MEDIUM', anonymous: true, description: '' });
      setFeedback({ type: 'ok', text: 'Confidential grievance submitted to internal welfare desk.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Submission failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveGrievance = async (id: string, status: 'INVESTIGATING' | 'RESOLVED') => {
    try {
      await apiRequest(`/api/v1/grievances/${id}`, {
        method: 'PATCH',
        body: {
          status,
          resolutionNotes: status === 'RESOLVED' ? 'Remediation verified by worker welfare committee.' : 'Assigned to factory compliance officer.',
        },
      });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Status update failed' });
    }
  };

  const handleSubmitDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/v1/documents', {
        method: 'POST',
        body: { ...docForm, productId: docForm.productId || null },
      });
      setDocForm({ ...docForm, title: '', certificateNumber: '' });
      setFeedback({ type: 'ok', text: 'Certificate submitted into verification queue.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to register document' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyDoc = async (id: string, verificationStatus: 'APPROVED' | 'REJECTED') => {
    setFeedback(null);
    try {
      await apiRequest(`/api/v1/documents/${id}/verify`, {
        method: 'PATCH',
        body: {
          verificationStatus,
          reviewerComments: reviewComment[id]?.trim() || (verificationStatus === 'APPROVED' ? 'Verified against issuing body registry.' : 'Missing valid expiry signature.'),
        },
      });
      setFeedback({ type: 'ok', text: `Document marked ${verificationStatus}.` });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Verification failed' });
    }
  };

  const handleUpdateRegStatus = async (id: string, status: RegulatoryAssessmentItem['status'], evidenceNotes: string | null) => {
    try {
      await apiRequest(`/api/v1/regulatory/${id}`, {
        method: 'PATCH',
        body: { status, evidenceNotes },
      });
      setFeedback({ type: 'ok', text: 'Regulatory rule status updated.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Update failed' });
    }
  };

  const filteredReg = regulatory.filter((r) => regFilter === 'ALL' || r.requirementClass === regFilter);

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

      {/* WORKER RIGHTS, SOCIAL AUDITS & GOVERNANCE */}
      {activeView === 'social' && (
        <>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Worker Rights, Social Audits & Governance</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Evidence-backed tracking for amfori BSCI, RSC fire & building safety, Bangladesh Labour Act wages, and anti-bribery governance.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleSaveSocial} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">Log Social Audit / CAP</h2>
              <select value={socialForm.recordType} onChange={(e) => setSocialForm({ ...socialForm, recordType: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="SOCIAL_AUDIT">Social Audit (BSCI / WRAP / SMETA)</option>
                <option value="WAGE_COMPLIANCE">Wage & Overtime Compliance</option>
                <option value="SAFETY_INSPECTION">Fire / Electrical / Structural Safety</option>
                <option value="GOVERNANCE">Ethics & Anti-Corruption Governance</option>
              </select>
              <input required value={socialForm.standardName} onChange={(e) => setSocialForm({ ...socialForm, standardName: e.target.value })} placeholder="Standard or Policy Name *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <input required value={socialForm.ratingOrMetric} onChange={(e) => setSocialForm({ ...socialForm, ratingOrMetric: e.target.value })} placeholder="Rating / Metric *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <input required type="date" value={socialForm.auditDate} onChange={(e) => setSocialForm({ ...socialForm, auditDate: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
              </div>
              <textarea required rows={3} value={socialForm.findingsSummary} onChange={(e) => setSocialForm({ ...socialForm, findingsSummary: e.target.value })} placeholder="Verified audit findings summary *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <textarea rows={2} value={socialForm.correctiveActionPlan} onChange={(e) => setSocialForm({ ...socialForm, correctiveActionPlan: e.target.value })} placeholder="Corrective Action Plan (CAP)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <button disabled={submitting} type="submit" className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">
                Save Audit Evidence
              </button>
            </form>

            <div className="space-y-4 lg:col-span-2">
              {socialRecords.map((rec) => (
                <div key={rec.id} className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-500">
                        {rec.recordType.replace(/_/g, ' ')} · {rec.facilityName} · <span className="font-mono">{rec.auditDate}</span>
                      </div>
                      <h3 className="mt-0.5 text-sm font-semibold text-slate-900">{rec.standardName}</h3>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-xs font-semibold text-slate-900">{rec.ratingOrMetric}</div>
                      <div className={`text-xs font-medium ${rec.status === 'VERIFIED' ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {rec.status.replace(/_/g, ' ')}
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">{rec.findingsSummary}</p>
                  {rec.correctiveActionPlan && (
                    <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">CAP:</span> {rec.correctiveActionPlan}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* CONFIDENTIAL WORKER GRIEVANCE DESK */}
      {activeView === 'grievances' && (
        <>
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Worker Grievance & Welfare Channel</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Protected intake for workplace safety, overtime, wages, and non-retaliation remediation.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              Tenant-Private · Never exposed in Public Passports
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleSubmitGrievance} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">Submit Confidential Report</h2>
              <div className="grid grid-cols-2 gap-2">
                <select value={grvForm.category} onChange={(e) => setGrvForm({ ...grvForm, category: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  <option value="SAFETY">Occupational Safety</option>
                  <option value="WAGES">Wages & Payroll</option>
                  <option value="OVERTIME">Working Hours / Overtime</option>
                  <option value="HARASSMENT">Harassment / Respect</option>
                  <option value="DISCRIMINATION">Discrimination</option>
                  <option value="ASSOCIATION">Freedom of Association</option>
                </select>
                <select value={grvForm.severity} onChange={(e) => setGrvForm({ ...grvForm, severity: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
              </div>
              <textarea required rows={4} value={grvForm.description} onChange={(e) => setGrvForm({ ...grvForm, description: e.target.value })} placeholder="Describe issue, production line, and requested remedy..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={grvForm.anonymous} onChange={(e) => setGrvForm({ ...grvForm, anonymous: e.target.checked })} />
                Keep submitter identity anonymous in audit logs
              </label>
              <button disabled={submitting} type="submit" className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800">
                Log Confidential Grievance
              </button>
            </form>

            <div className="space-y-4 lg:col-span-2">
              {grievances.map((g) => (
                <div key={g.id} className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">{g.referenceCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{g.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={g.severity === 'HIGH' || g.severity === 'CRITICAL' ? 'font-semibold text-red-700' : 'text-slate-700'}>
                        {g.severity} Severity
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{g.anonymous ? 'Anonymous' : 'Identified'}</span>
                    </div>
                    <span className={`text-xs font-semibold ${g.status === 'RESOLVED' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {g.status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-800">{g.description}</p>
                  {g.resolutionNotes && (
                    <p className="mt-2 text-xs text-slate-600">Resolution: {g.resolutionNotes}</p>
                  )}
                  {g.status !== 'RESOLVED' && (
                    <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                      {g.status === 'OPEN' && (
                        <button onClick={() => handleResolveGrievance(g.id, 'INVESTIGATING')} className="rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                          Start Investigation
                        </button>
                      )}
                      <button onClick={() => handleResolveGrievance(g.id, 'RESOLVED')} className="rounded bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-800">
                        Mark Resolved
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* CERTIFICATES & VERIFICATION QUEUE */}
      {activeView === 'documents' && (
        <>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Certificates & Evidence Verification Queue</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Only Approved, non-expired, public-safe Scope & Transaction Certificates appear on published Consumer Passports.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleSubmitDoc} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">Register Certificate / Report</h2>
              <input required value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} placeholder="Document Title *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <select value={docForm.certificateType} onChange={(e) => setDocForm({ ...docForm, certificateType: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-2 text-xs">
                  <option value="GOTS">GOTS</option>
                  <option value="OCS">OCS</option>
                  <option value="GRS">GRS</option>
                  <option value="OEKO_TEX">OEKO-TEX 100</option>
                  <option value="BSCI">amfori BSCI</option>
                  <option value="WRAP">WRAP</option>
                  <option value="SA8000">SA8000</option>
                  <option value="TRANSACTION_CERT">Transaction Cert</option>
                </select>
                <input value={docForm.certificateNumber} onChange={(e) => setDocForm({ ...docForm, certificateNumber: e.target.value })} placeholder="Certificate #" className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
              </div>
              <input required value={docForm.issuedBy} onChange={(e) => setDocForm({ ...docForm, issuedBy: e.target.value })} placeholder="Issuing Certification Body *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-600">Expiry Date</label>
                  <input type="date" value={docForm.expiryDate} onChange={(e) => setDocForm({ ...docForm, expiryDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs" />
                </div>
                <div>
                  <label className="block text-xs text-slate-600">Link Product SKU</label>
                  <select value={docForm.productId} onChange={(e) => setDocForm({ ...docForm, productId: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                    <option value="">Company-Wide</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.sku}</option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={docForm.isPublicSafe} onChange={(e) => setDocForm({ ...docForm, isPublicSafe: e.target.checked })} />
                Authorized for Public Consumer DPP display
              </label>
              <button disabled={submitting} type="submit" className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">
                <Plus className="h-3.5 w-3.5" /> Submit for Verification
              </button>
            </form>

            <div className="space-y-4 lg:col-span-2">
              {documents.map((doc) => (
                <div key={doc.id} className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{doc.certificateType || doc.docType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{doc.certificateNumber || 'Pending ID'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{doc.isPublicSafe ? 'Public DPP Eligible' : 'B2B Confidential Only'}</span>
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-slate-900">{doc.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Issued by {doc.issuedBy} · Valid until <span className="font-mono">{doc.expiryDate || 'N/A'}</span>
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        doc.verificationStatus === 'APPROVED'
                          ? 'text-emerald-700'
                          : doc.verificationStatus === 'PENDING'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }`}
                    >
                      {doc.verificationStatus}
                    </span>
                  </div>

                  {doc.reviewerComments && (
                    <p className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                      Reviewer ({doc.reviewerEmail}): {doc.reviewerComments}
                    </p>
                  )}

                  {doc.verificationStatus === 'PENDING' && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={reviewComment[doc.id] || ''}
                        onChange={(e) => setReviewComment({ ...reviewComment, [doc.id]: e.target.value })}
                        placeholder="Add verification note (e.g., Registry check passed)..."
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleVerifyDoc(doc.id, 'APPROVED')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => handleVerifyDoc(doc.id, 'REJECTED')}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* REGULATORY COMPLIANCE ENGINE */}
      {activeView === 'regulatory' && (
        <>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Regulatory Compliance Engine</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Configurable readiness matrix strictly separating statutory legal mandates, voluntary certifications, and buyer-specific requirements.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {[
                { id: 'ALL', label: 'All Rules' },
                { id: 'LEGAL', label: 'Legal' },
                { id: 'VOLUNTARY_CERT', label: 'Voluntary' },
                { id: 'BUYER_REQUIREMENT', label: 'Buyer Spec' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setRegFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    regFilter === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
            {filteredReg.map((rule) => (
              <div key={rule.id} className="flex flex-col gap-3 p-5 md:flex-row md:items-start md:justify-between">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <Shield className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-mono font-semibold text-slate-800">{rule.ruleCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rule.framework.replace(/_/g, ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rule.requirementClass.replace(/_/g, ' ')}</span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{rule.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">{rule.evidenceNotes}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <select
                    value={rule.status}
                    onChange={(e) => handleUpdateRegStatus(rule.id, e.target.value as any, rule.evidenceNotes)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium focus:outline-none ${
                      rule.status === 'COMPLIANT'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : rule.status === 'GAP_IDENTIFIED'
                        ? 'border-red-200 bg-red-50 text-red-800'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    <option value="COMPLIANT">Compliant</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="GAP_IDENTIFIED">Gap Identified</option>
                    <option value="NOT_APPLICABLE">Not Applicable</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
