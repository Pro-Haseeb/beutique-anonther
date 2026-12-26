import React, { useState } from 'react';
import { Loader2, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import type { AIBusinessInsightsResponse } from '../../../shared/types';
import { formatPkr } from '../../../shared/phone';
import { apiRequest } from '../../lib/api';

export const AdminAIInsights: React.FC = () => {
  const [data, setData] = useState<AIBusinessInsightsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runInsights = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<AIBusinessInsightsResponse>('/api/admin/ai-insights', {
        method: 'POST',
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate insights.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            AI Business Insights
          </h1>
          <p className="text-xs text-[#595552] mt-1">
            All figures are calculated deterministically on the backend. Only anonymized aggregates are shared with OpenRouter.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={runInsights}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#292929] text-white hover:bg-[#B76E79] disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : data ? <RefreshCw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
          {loading ? 'Analyzing...' : data ? 'Refresh Insights' : 'Generate Insights'}
        </button>
      </div>

      <div className="p-4 rounded-xl bg-white border border-[#E8DFD5] text-xs text-[#595552] flex items-start gap-3">
        <ShieldCheck className="w-4 h-4 text-[#215C44] shrink-0 mt-0.5" />
        <span>
          Privacy Safeguard: Customer names, phone numbers, email addresses, and internal administrator notes are strictly excluded from AI analysis requests.
        </span>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-[#FCEEEE] border border-[#EAC2C2] text-sm text-[#8A2E2E]">
          {error}
        </div>
      )}

      {!data && !loading && (
        <div className="py-16 px-6 text-center rounded-xl bg-white border border-[#E8DFD5]">
          <Sparkles className="w-7 h-7 text-[#B76E79] mx-auto mb-3 stroke-[1.5]" />
          <h2 className="font-serif text-2xl font-medium text-[#292929] mb-2">
            Ready to Analyze Anonymized Salon Performance
          </h2>
          <p className="text-sm text-[#595552] max-w-md mx-auto">
            Click Generate Insights to review service demand, peak booking hours, retention trends, cancellation rates, and suggested promotional opportunities.
          </p>
        </div>
      )}

      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Recorded Revenue', value: formatPkr(data.metricsSnapshot.recordedRevenuePkr) },
              { label: 'Cancellation Rate', value: `${data.metricsSnapshot.cancellationRatePercent}%` },
              { label: 'No-Show Rate', value: `${data.metricsSnapshot.noShowRatePercent}%` },
              { label: 'Returning Rate', value: `${data.metricsSnapshot.returningCustomerRatePercent}%` },
            ].map((k) => (
              <div key={k.label} className="rounded-xl bg-white border border-[#E8DFD5] p-4">
                <p className="text-xs text-[#595552]">{k.label}</p>
                <p className="text-xl font-semibold text-[#292929] mt-1 tabular-nums">{k.value}</p>
              </div>
            ))}
          </div>

          <p className="text-xs text-[#595552] bg-[#F7F1E8]/70 border border-[#E8DFD5] rounded-lg p-3.5">
            Source: <strong>{data.source === 'openrouter' ? 'OpenRouter AI' : 'Deterministic Backend Analytics'}</strong> · {data.disclaimer}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.insights.map((ins, i) => (
              <article key={i} className="rounded-xl bg-white border border-[#E8DFD5] p-5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#B76E79] font-semibold">{ins.category}</span>
                  <span className="text-[#595552] capitalize">Suggestion · {ins.priority} priority</span>
                </div>
                <h3 className="font-serif text-2xl font-medium text-[#292929] leading-snug">
                  {ins.title}
                </h3>
                <p className="text-xs text-[#595552] leading-relaxed">
                  <strong className="text-[#292929]">Observed:</strong> {ins.observation}
                </p>
                <p className="text-xs text-[#292929] leading-relaxed pt-2 border-t border-[#E8DFD5]">
                  <strong>Suggested action:</strong> {ins.suggestion}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
