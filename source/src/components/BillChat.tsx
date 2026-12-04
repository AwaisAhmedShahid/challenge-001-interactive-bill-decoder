"use client";

import {
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  MessageSquare,
  RotateCw,
  Send,
} from "lucide-react";
import { useState } from "react";
import type { ExtractedBill } from "@/lib/schemas";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolsUsed?: string[];
}

interface BillChatProps {
  bill: ExtractedBill | null;
  imageDataUrl: string | null;
  mimeType: string | null;
  provider?: string;
  modelName?: string;
  apiKey?: string;
  azureEndpoint?: string;
}

const ALL_SUGGESTED_QUESTIONS = [
  "Is this a net-metered (solar) connection or a standard connection? How did you tell?",
  "How much of my bill is taxes?",
  "How much fuel adjustment am I being charged (shown as FPA or FCA on the bill), and for which month?",
  "If I don't pay on time, what late payment surcharges will be added?",
  "Which month in the last 12 months had the highest units consumed?",
  "Am I consuming more units than in the same month last year?",
  "What are my average monthly units consumed, and how does this month compare?",
  "How many more units do I consume in summer (June-August) than in winter (December-February)?",
  "Looking at the payments for the 12 months shown on the bill, have I been paying every bill?",
  "Have my units consumed gone up or down over the last 3 months?",
  "Based on the 12 months trend, how many units should I expect to consume next month?",
  "If I wanted to spread my electricity cost evenly across the year, how much should I set aside each month?",
  "If I consume the same units as last month, what would my bill be roughly?",
];

export function BillChat({
  bill,
  imageDataUrl,
  mimeType,
  provider,
  modelName,
  apiKey,
  azureEndpoint,
}: BillChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);
  const [showAllPrompts, setShowAllPrompts] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visiblePrompts = showAllPrompts
    ? ALL_SUGGESTED_QUESTIONS
    : ALL_SUGGESTED_QUESTIONS.slice(0, 4);

  const askQuestion = async (questionText: string, isRetry = false) => {
    const trimmed = questionText.trim();
    if (!trimmed || !bill || isAsking) return;

    setError(null);
    setLastQuestion(trimmed);
    if (!isRetry) {
      const userMsg: ChatMessage = {
        id: `${Date.now()}-u`,
        role: "user",
        content: trimmed,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput("");
    }
    setIsAsking(true);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bill,
          question: trimmed,
          imageBase64: imageDataUrl ?? undefined,
          mimeType: mimeType ?? undefined,
          provider: provider || undefined,
          modelName: modelName || undefined,
          apiKey: apiKey || undefined,
          azureEndpoint: azureEndpoint || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to get answer.");
      }

      const assistantMsg: ChatMessage = {
        id: `${Date.now()}-a`,
        role: "assistant",
        content: data.answer,
        toolsUsed: data.toolsUsed ?? [],
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to get answer from AI."
      );
    } finally {
      setIsAsking(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="flex min-w-0 w-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">
            Ask About This Bill (Level 2 Q&amp;A)
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[10px] font-semibold text-teal-800">
          <Calculator className="h-3 w-3" aria-hidden="true" />
          Code-Verified Math
        </span>
      </div>

      {/* Quick Prompts */}
      <div className="border-b border-slate-100 bg-slate-50/40 px-4 py-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Quick Questions
          </span>
          <button
            type="button"
            onClick={() => setShowAllPrompts((s) => !s)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900"
          >
            {showAllPrompts ? (
              <>
                Show fewer <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                All {ALL_SUGGESTED_QUESTIONS.length} questions{" "}
                <ChevronDown className="h-3 w-3" />
              </>
            )}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {visiblePrompts.map((q) => (
            <button
              key={q}
              type="button"
              disabled={!bill || isAsking}
              onClick={() => askQuestion(q)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] text-slate-700 transition-all hover:border-teal-500 hover:bg-teal-50/60 disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <div className="max-h-96 min-h-[190px] space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="flex h-36 flex-col items-center justify-center text-center">
            <p className="text-xs font-medium text-slate-700">
              {bill
                ? "Click a quick question above or type your own below."
                : "Decode a bill first to unlock math-verified Q&A."}
            </p>
            <p className="mt-1 max-w-sm text-[11px] text-slate-400">
              Strictly scoped to your uploaded electricity bill — every average, difference, percentage, and estimate is calculated deterministically.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`group relative max-w-[92%] break-words rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  m.role === "user"
                    ? "bg-teal-700 text-white shadow-xs"
                    : "border border-slate-200 bg-slate-50/90 text-slate-800"
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{m.content}</p>
                {m.role === "assistant" && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {m.toolsUsed && m.toolsUsed.length > 0 && (
                        <>
                          <Calculator
                            className="h-3 w-3 text-teal-600"
                            aria-hidden="true"
                          />
                          {m.toolsUsed.map((toolName) => (
                            <span
                              key={toolName}
                              className="rounded-md bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-teal-800"
                            >
                              {toolName}
                            </span>
                          ))}
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(m.id, m.content)}
                      aria-label="Copy answer"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {isAsking && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
            Running code-verified calculations and composing grounded answer...
          </div>
        )}
      </div>

      {error && (
        <div className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          <span>{error}</span>
          {lastQuestion && (
            <button
              type="button"
              onClick={() => askQuestion(lastQuestion, true)}
              className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
            >
              <RotateCw className="h-3 w-3" />
              Retry
            </button>
          )}
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(input);
        }}
        className="flex items-center gap-2 border-t border-slate-200/80 bg-white p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!bill || isAsking}
          aria-label="Ask a question about this bill"
          placeholder={
            bill
              ? "Ask anything about charges, taxes, FPA, solar net-metering, or usage..."
              : "Decode a bill first to enable Q&A..."
          }
          className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50"
        />
        <button
          type="submit"
          disabled={!bill || isAsking || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          Ask
        </button>
      </form>
    </div>
  );
}
