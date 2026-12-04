import React from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { RULES_BY_ID } from '../engine/rules500';
import { ChessRule, RuleCategory } from '../engine/types';
import { RuleIllustration } from './RuleIllustration';

interface Props {
  open: boolean;
  pageIds: string[];
  activeRuleId: string | null;
  onSelectPage: (ruleId: string) => void;
  onClose: () => void;
}

const CATEGORY_INK: Record<RuleCategory, string> = {
  Basic: 'text-[#3D6B1E]',
  Weird: 'text-[#1E5684]',
  Cursed: 'text-[#9A4212]',
  Hallucination: 'text-[#7B1E6E]',
};

export const RulePageModal: React.FC<Props> = ({
  open,
  pageIds,
  activeRuleId,
  onSelectPage,
  onClose,
}) => {
  if (!open || pageIds.length === 0) return null;

  const currentId = activeRuleId && pageIds.includes(activeRuleId) ? activeRuleId : pageIds[pageIds.length - 1];
  const currentIdx = pageIds.indexOf(currentId);
  const rule: ChessRule | undefined = RULES_BY_ID[currentId];

  if (!rule) return null;

  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx < pageIds.length - 1;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="animate-rule-reveal w-full max-w-md bg-[#F4EAD2] text-[#261D14] border-2 border-[#4A3826] rounded-xl shadow-[0_24px_60px_rgba(0,0,0,0.7)] overflow-hidden">
        {/* Parchment Book Header */}
        <div className="px-5 py-3.5 border-b border-[#D5C39F] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono-tabular text-[#6B5640]">
              Page {currentIdx + 1} of {pageIds.length}
            </span>
            <span aria-hidden="true" className="text-[#B6A17D]">·</span>
            <span className={`font-bold ${CATEGORY_INK[rule.category]}`}>
              {rule.category} Rule
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5D4935] hover:text-[#261D14] hover:bg-[#E4D5B3] transition-colors cursor-pointer"
            aria-label="Close rule page"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dedicated Rule Page Content */}
        <div className="p-5 space-y-4">
          <RuleIllustration
            ruleId={rule.id}
            className="w-full aspect-[4/3] rounded-lg overflow-hidden border border-[#C8B48D] shadow-inner"
          />

          <div className="space-y-2 text-center px-1">
            <h2 className="font-display text-2xl font-bold text-[#221910] leading-tight text-balance">
              {rule.title}
            </h2>
            <p className="text-sm text-[#433323] leading-relaxed">
              {rule.description}
            </p>
          </div>
        </div>

        {/* Book Page Navigation Footer */}
        <div className="px-5 py-3.5 bg-[#EADBB9] border-t border-[#D5C39F] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={() => hasPrev && onSelectPage(pageIds[currentIdx - 1])}
              className="px-2.5 py-1.5 rounded-md text-xs font-semibold text-[#3C2D1E] hover:bg-[#DECBA3] disabled:opacity-35 disabled:pointer-events-none flex items-center gap-1 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={() => hasNext && onSelectPage(pageIds[currentIdx + 1])}
              className="px-2.5 py-1.5 rounded-md text-xs font-semibold text-[#3C2D1E] hover:bg-[#DECBA3] disabled:opacity-35 disabled:pointer-events-none flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-[#2A2016] hover:bg-[#3B2E20] text-[#F4EAD2] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Back to Board
          </button>
        </div>
      </div>
    </div>
  );
};
