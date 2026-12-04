import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, Sparkles } from 'lucide-react';
import { RULES_BY_ID } from '../engine/rules500';
import { RuleCategory } from '../engine/types';

interface Props {
  ruleIds: string[];
  discoveredRules: string[];
  hasNewDiscovery: boolean;
  onOpenRulePage: (ruleId: string) => void;
  onClearNewFlag: () => void;
}

const CATEGORY_TEXT_COLOR: Record<RuleCategory, string> = {
  Basic: 'text-[#9ED16A]',
  Weird: 'text-sky-400',
  Cursed: 'text-amber-400',
  Hallucination: 'text-fuchsia-400',
};

export const RulebookDock: React.FC<Props> = ({
  ruleIds,
  discoveredRules,
  hasNewDiscovery,
  onOpenRulePage,
  onClearNewFlag,
}) => {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | RuleCategory>('all');

  const discoveredEntries = useMemo(() => {
    return discoveredRules
      .map((id, index) => ({
        slot: index + 1,
        id,
        rule: RULES_BY_ID[id],
      }))
      .filter((entry) => Boolean(entry.rule));
  }, [discoveredRules]);

  const filteredEntries = useMemo(() => {
    if (filter === 'all') return discoveredEntries;
    return discoveredEntries.filter((e) => e.rule.category === filter);
  }, [discoveredEntries, filter]);

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5 max-w-[calc(100vw-2rem)]">
      {/* Expanded Bottom-Right Rulebook Drawer */}
      {open && (
        <div className="animate-rule-reveal w-[380px] max-w-[calc(100vw-2rem)] max-h-[68vh] flex flex-col bg-[#22201D] border border-[#3C3833] rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.65)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#33302B] flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#F4F1EA] leading-tight">
                Match Rulebook
              </h2>
              <p className="text-xs text-[#9E9990] font-mono-tabular">
                {discoveredRules.length} / {ruleIds.length} active rules discovered
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-[#9E9990] hover:text-white hover:bg-[#2F2C28] transition-colors cursor-pointer"
              aria-label="Collapse rulebook"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {discoveredEntries.length > 0 && (
            <div className="px-3 py-2 border-b border-[#33302B] flex items-center gap-1 overflow-x-auto">
              {(['all', 'Basic', 'Weird', 'Cursed', 'Hallucination'] as const).map((tab) => {
                const active = filter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#3A3631] text-[#F4F1EA]'
                        : 'text-[#9E9990] hover:text-[#F4F1EA] hover:bg-[#2C2925]'
                    }`}
                  >
                    {tab === 'all' ? `Found (${discoveredEntries.length})` : tab}
                  </button>
                );
              })}
            </div>
          )}

          {/* Rules List — Empty until someone plays/triggers a rule */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#2E2B27]">
            {discoveredEntries.length === 0 ? (
              <div className="p-8 text-center space-y-1.5">
                <p className="text-sm font-medium text-[#D6D1C7]">
                  The Rulebook is empty
                </p>
                <p className="text-xs text-[#8E8980] leading-relaxed">
                  {ruleIds.length} rules are active in this match, but none have been triggered yet.
                </p>
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8E8980]">
                No {filter} rules have been discovered in this match yet.
              </div>
            ) : (
              filteredEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onOpenRulePage(entry.id)}
                  className="w-full text-left px-4 py-3 space-y-1 bg-[#262421]/60 hover:bg-[#2E2B27] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[#8E8980]">
                        Page {entry.slot}
                      </span>
                      <span aria-hidden="true" className="text-[#56524B]">·</span>
                      <span className={`font-semibold ${CATEGORY_TEXT_COLOR[entry.rule.category]}`}>
                        {entry.rule.category}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#9E9990]">Open Page</span>
                  </div>
                  <p className="text-sm font-semibold text-[#F4F1EA]">
                    {entry.rule.title}
                  </p>
                  <p className="text-xs text-[#BDB8AF] leading-relaxed">
                    {entry.rule.description}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Collapsed / Toggle Button anchored in bottom-right corner */}
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (hasNewDiscovery) onClearNewFlag();
        }}
        className="flex items-center gap-3 px-4 py-2.5 bg-[#262421] hover:bg-[#2E2C28] border border-[#3E3A35] rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.5)] text-sm font-semibold text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <BookOpen className="w-4 h-4 text-[#81B64C] shrink-0" />
        <span>Rulebook</span>
        <span className="text-[#6E6A63]" aria-hidden="true">·</span>
        <span className="font-mono-tabular text-xs text-[#C7C2B9]">
          {discoveredRules.length}/{ruleIds.length}
        </span>
        {hasNewDiscovery && (
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        )}
      </button>
    </div>
  );
};
