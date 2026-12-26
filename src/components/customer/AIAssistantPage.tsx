import React, { useState } from 'react';
import { ArrowRight, Loader2, RotateCcw, Send, Sparkles, Trash2 } from 'lucide-react';
import type { AIChatResponse, AIRecommendedService } from '../../../shared/types';
import { formatDuration, formatPkr } from '../../../shared/phone';
import { apiRequest } from '../../lib/api';
import { SalonImage } from '../ui/SalonImage';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  recommendedServices?: AIRecommendedService[];
  calculatedTotalPkr?: number;
  calculatedTotalMinutes?: number;
  disclaimer?: string;
  failed?: boolean;
  originalPrompt?: string;
}

const SUGGESTED_PROMPTS = [
  'Recommend services within PKR 5,000.',
  'I need makeup and hairstyling for a wedding.',
  'Mujhe 3000 rupay ke andar facial aur hair services chahiye.',
  'Which services can be completed within two hours?',
];

const INITIAL_WELCOME: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Welcome to the Beautique AI Beauty Assistant. Ask me in English, Urdu, or Roman Urdu for personalized recommendations based on your budget, occasion, or available time. Every suggested service and price comes directly from our live salon menu.',
};

interface AIAssistantPageProps {
  onBookRecommended: (serviceIds: string[]) => void;
  onExploreServices: () => void;
}

export const AIAssistantPage: React.FC<AIAssistantPageProps> = ({
  onBookRecommended,
  onExploreServices,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendMessage = async (textRaw: string) => {
    const text = textRaw.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
    };
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome' && !m.failed)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await apiRequest<AIChatResponse>('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({ message: text, history: historyPayload }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          recommendedServices: res.recommendedServices,
          calculatedTotalPkr: res.calculatedTotalPkr,
          calculatedTotalMinutes: res.calculatedTotalMinutes,
          disclaimer: res.disclaimer,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Sorry, the AI assistant could not respond right now. Standard booking remains fully available.',
          failed: true,
          originalPrompt: text,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-5 sm:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Database-Grounded Recommendations
          </div>
          <h1 className="font-serif text-4xl font-medium text-[#292929]">
            Beautique AI Beauty Assistant
          </h1>
          <p className="text-sm text-[#595552] mt-1">
            Supports English, Urdu (اردو), and Roman Urdu. Prices and durations are verified server-side.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMessages([INITIAL_WELCOME])}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E8DFD5] bg-white text-[#595552] hover:text-[#292929] cursor-pointer whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear Chat
        </button>
      </div>

      {/* Suggested Questions */}
      <div className="flex flex-wrap gap-2 mb-6">
        {SUGGESTED_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(q)}
            className="text-left px-3.5 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white text-[#292929] hover:border-[#B76E79] transition-smooth cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Window */}
      <div className="bg-white rounded-2xl border border-[#E8DFD5] shadow-soft overflow-hidden flex flex-col min-h-[460px] max-h-[70vh]">
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#292929] text-white'
                    : msg.failed
                    ? 'bg-[#FCEEEE] text-[#8A2E2E] border border-[#EAC2C2]'
                    : 'bg-[#FFFCF7] text-[#292929] border border-[#E8DFD5]'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
                {msg.disclaimer && (
                  <p className="mt-2 pt-2 border-t border-[#E8DFD5] text-xs text-[#595552]">
                    {msg.disclaimer}{' '}
                    <button
                      type="button"
                      onClick={onExploreServices}
                      className="underline text-[#B76E79] cursor-pointer"
                    >
                      Browse Services & Prices
                    </button>
                  </p>
                )}
                {msg.failed && msg.originalPrompt && (
                  <button
                    type="button"
                    onClick={() => sendMessage(msg.originalPrompt!)}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium underline cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Retry
                  </button>
                )}
              </div>

              {/* Interactive Verified Service Recommendations */}
              {msg.recommendedServices && msg.recommendedServices.length > 0 && (
                <div className="mt-3 w-full max-w-[92%] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {msg.recommendedServices.map((srv) => (
                      <div
                        key={srv.serviceId}
                        className="rounded-xl border border-[#E8DFD5] bg-white overflow-hidden flex flex-col"
                      >
                        <SalonImage
                          src={srv.image}
                          alt={srv.name}
                          label={srv.name}
                          aspectClass="aspect-[16/9]"
                        />
                        <div className="p-3.5 flex-1 flex flex-col">
                          <p className="text-[11px] text-[#595552] tabular-nums">
                            {srv.categoryName} · {formatDuration(srv.durationMinutes)}
                          </p>
                          <p className="font-serif text-lg font-medium text-[#292929] leading-snug">
                            {srv.name}
                          </p>
                          <p className="text-xs text-[#595552] mt-1 flex-1">{srv.reason}</p>
                          <p className="text-sm font-semibold text-[#292929] mt-2 tabular-nums">
                            {formatPkr(srv.pricePkr)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl bg-[#F5E1E6]/50 border border-[#E8DFD5] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-[#292929] tabular-nums">
                      <span className="font-semibold">Backend-verified total:</span>{' '}
                      {formatPkr(msg.calculatedTotalPkr || 0)} · {formatDuration(msg.calculatedTotalMinutes || 0)}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onBookRecommended(msg.recommendedServices!.map((s) => s.serviceId))
                      }
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#B76E79] text-white text-xs font-semibold hover:bg-[#9B5661] transition-smooth whitespace-nowrap cursor-pointer"
                    >
                      Book Recommended Services
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#595552]">
              <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" />
              Consulting our live menu and policies...
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="border-t border-[#E8DFD5] p-4 bg-[#FFFCF7] flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about budgets, bridal packages, or hair & skincare in English, Urdu, or Roman Urdu..."
            aria-label="Message the Beautique AI Beauty Assistant"
            className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-[#E8DFD5] bg-white focus:border-[#B76E79]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#B76E79] text-white text-sm font-medium hover:bg-[#9B5661] disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
