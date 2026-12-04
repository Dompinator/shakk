import React, { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { ALL_RULES } from '../engine/rules500';
import { RuleCategory } from '../engine/types';
import { RuleIllustration } from './RuleIllustration';

interface Props {
  open: boolean;
  discoveredCodexIds: string[];
  isDompinator: boolean;
  onOpenPage: (ruleId: string, allUnlockedIds: string[]) => void;
  onClose: () => void;
}

const TIER_DESC: Record<'All' | RuleCategory, string> = {
  All: 'Rules you have uncovered across matches. Only 5 rules are applied per match.',
  Basic: 'Simple piece movement changes.',
  Weird: 'Unexpected tactical moves and board setup twists.',
  Cursed: 'Strange, uncanny rules that warp normal chess expectations.',
  Hallucination: 'Rare reality-breaking rules that feel impossible.',
};

const CATEGORY_TEXT: Record<RuleCategory, string> = {
  Basic: 'text-[#9ED16A]',
  Weird: 'text-sky-400',
  Cursed: 'text-amber-400',
  Hallucination: 'text-fuchsia-400',
};

export const CodexModal: React.FC<Props> = ({
  open,
  discoveredCodexIds,
  isDompinator,
  onOpenPage,
  onClose,
}) => {
  const [category, setCategory] = useState<'All' | RuleCategory>('All');
  const [query, setQuery] = useState('');

  const unlockedSet = useMemo(() => {
    if (isDompinator) return new Set(ALL_RULES.map((r) => r.id));
    return new Set(discoveredCodexIds);
  }, [discoveredCodexIds, isDompinator]);

  const unlockedRules = useMemo(() => {
    return ALL_RULES.filter((r) => unlockedSet.has(r.id));
  }, [unlockedSet]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return unlockedRules.filter((r) => {
      if (category !== 'All' && r.category !== category) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [unlockedRules, category, query]);

  if (!open) return null;

  const unlockedIds = unlockedRules.map((r) => r.id);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[85vh] bg-[#22201D] border border-[#3A3631] rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#33302B] flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-xl font-bold text-[#F4F1EA]">
                Grand Rulebook
              </h2>
              <span className="text-xs font-mono-tabular text-[#9E9990]">
                {unlockedRules.length} / {ALL_RULES.length} Discovered
              </span>
            </div>
            <p className="text-xs text-[#9E9990] mt-0.5">
              {isDompinator
                ? 'Dompinator archive — all rules unlocked.'
                : TIER_DESC[category]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#9E9990] hover:text-white hover:bg-[#2F2C28] transition-colors cursor-pointer"
            aria-label="Close rulebook"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {unlockedRules.length > 0 && (
          <div className="px-6 py-3 border-b border-[#33302B] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-[#1A1816] p-1 rounded-lg">
              {(['All', 'Basic', 'Weird', 'Cursed', 'Hallucination'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    category === cat
                      ? 'bg-[#34312D] text-[#F4F1EA]'
                      : 'text-[#9E9990] hover:text-[#F4F1EA]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-[#7D786F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search discovered rules..."
                className="w-full pl-9 pr-3 py-1.5 bg-[#1A1816] border border-[#36322D] rounded-lg text-sm text-[#F4F1EA] placeholder:text-[#7D786F] focus:outline-none focus:border-[#81B64C]"
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-[#2E2B27]">
          {unlockedRules.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-3">
              <BookOpen className="w-9 h-9 text-[#66625B] mx-auto" />
              <div className="space-y-1">
                <p className="font-display text-lg font-semibold text-[#F4F1EA]">
                  No rules discovered yet
                </p>
                <p className="text-xs text-[#9E9990] max-w-sm mx-auto leading-relaxed">
                  You cannot read the Grand Rulebook until you uncover rules by playing or accidentally triggering them during a match.
                </p>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[#8E8980]">
              No discovered rules matched this filter.
            </div>
          ) : (
            filtered.map((rule) => (
              <button
                key={rule.id}
                type="button"
                onClick={() => onOpenPage(rule.id, unlockedIds)}
                className="w-full text-left px-6 py-3.5 flex items-center gap-4 hover:bg-[#2A2723] transition-colors cursor-pointer"
              >
                <RuleIllustration
                  ruleId={rule.id}
                  className="w-20 h-15 rounded-md overflow-hidden border border-[#3D3832] shrink-0"
                />
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono-tabular text-[#8E8980]">{rule.id}</span>
                    <span aria-hidden="true" className="text-[#56524B]">·</span>
                    <span className={`font-semibold ${CATEGORY_TEXT[rule.category]}`}>{rule.category}</span>
                    {rule.rare && (
                      <>
                        <span aria-hidden="true" className="text-[#56524B]">·</span>
                        <span className="text-fuchsia-300 font-medium">Rare</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#F4F1EA]">{rule.title}</p>
                  <p className="text-xs text-[#BDB8AF]">{rule.description}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
