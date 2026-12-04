import React, { useMemo, useState } from 'react';
import { Check, Copy, Eye, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { CLASSIFICATION_META, CLASSIFICATION_ORDER } from '../engine/gameReview';
import { RULES_BY_ID } from '../engine/rules500';
import { GameReviewReport } from '../engine/types';

interface Props {
  open: boolean;
  report: GameReviewReport | null;
  whiteName: string;
  blackName: string;
  ruleIds: string[];
  discoveredRules: string[];
  onClose: () => void;
  onStartReviewMoves: () => void;
  onPlayAgain: () => void;
  playAgainLabel: string;
}

export const GameReviewModal: React.FC<Props> = ({
  open,
  report,
  whiteName,
  blackName,
  ruleIds,
  discoveredRules,
  onClose,
  onStartReviewMoves,
  onPlayAgain,
  playAgainLabel,
}) => {
  const [copied, setCopied] = useState(false);

  const svgPoints = useMemo(() => {
    if (!report || report.evalTimeline.length === 0) return { poly: '', zeroY: 36 };
    const w = 360;
    const h = 72;
    const vals = report.evalTimeline;
    const n = vals.length;
    const coords = vals.map((cp, idx) => {
      const x = n === 1 ? w / 2 : (idx / (n - 1)) * w;
      const clamped = Math.max(-900, Math.min(900, cp));
      const norm = Math.tanh(clamped / 400); // [-1, 1]
      const y = h / 2 - norm * (h / 2 - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const poly = `0,${h / 2} ${coords.join(' ')} ${w},${h / 2}`;
    return { poly, zeroY: h / 2 };
  }, [report]);

  if (!open || !report) return null;

  const resultHeadline =
    report.winner === 'draw'
      ? 'Match Drawn'
      : `${report.winner === 'w' ? whiteName : blackName} Won`;

  const visibleRows = CLASSIFICATION_ORDER;

  const handleCopySummary = () => {
    const lines = [
      `Shakk Match Summary — ${resultHeadline} (${report.winReason})`,
      `White (${whiteName}): ~${report.white.estimatedElo} ELO · ${report.white.accuracy}% Accuracy | !! ${report.white.counts.brilliant} | ★ ${report.white.counts.best} | ?? ${report.white.counts.blunder}`,
      `Black (${blackName}): ~${report.black.estimatedElo} ELO · ${report.black.accuracy}% Accuracy | !! ${report.black.counts.brilliant} | ★ ${report.black.counts.best} | ?? ${report.black.counts.blunder}`,
      `Active Rules: ${ruleIds.map((id) => RULES_BY_ID[id]?.title || id).join(', ')}`,
    ];
    navigator.clipboard.writeText(lines.join('\n')).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="animate-rule-reveal w-full max-w-xl max-h-[90vh] bg-[#22201D] border border-[#3E3A34] rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden">
        {/* Chess.com-style Result Header */}
        <div className="px-6 py-4 bg-[#1B1916] border-b border-[#34302B] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#81B64C]/18 border border-[#81B64C]/40 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-[#9ED16A]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold text-[#F4F1EA] truncate">
                {resultHeadline}
              </h2>
              <p className="text-xs text-[#A8A298] truncate">
                {report.winReason || 'Game Complete'} · Game Review
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#9E9990] hover:text-white hover:bg-[#2F2C28] transition-colors cursor-pointer"
            aria-label="Close game review"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Estimated ELO & Accuracy Scorecards */}
          <div className="grid grid-cols-2 gap-3">
            {/* White Card */}
            <div className="bg-[#1A1815] border border-[#34302B] rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-4 h-4 rounded-sm bg-[#F4F1EA] border border-black/20 shrink-0" />
                  <span className="text-xs font-semibold text-[#F4F1EA] truncate">
                    {whiteName}
                  </span>
                </div>
                {report.winner === 'w' && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#9ED16A]">
                    Winner
                  </span>
                )}
              </div>

              <div className="flex items-end justify-between gap-2 pt-0.5">
                <div>
                  <p className="text-[11px] text-[#8E8980]">Game Rating</p>
                  <p className="font-mono-tabular text-2xl font-bold text-[#F4F1EA] leading-none mt-1">
                    {report.white.estimatedElo}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#8E8980]">Accuracy</p>
                  <p className="font-mono-tabular text-sm font-bold text-[#9ED16A] mt-0.5">
                    {report.white.accuracy.toFixed(1)}%
                  </p>
                </div>
              </div>
            </div>

            {/* Black Card */}
            <div className="bg-[#1A1815] border border-[#34302B] rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-4 h-4 rounded-sm bg-[#3A3733] border border-white/15 shrink-0" />
                  <span className="text-xs font-semibold text-[#F4F1EA] truncate">
                    {blackName}
                  </span>
                </div>
                {report.winner === 'b' && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#9ED16A]">
                    Winner
                  </span>
                )}
              </div>

              <div className="flex items-end justify-between gap-2 pt-0.5">
                <div>
                  <p className="text-[11px] text-[#8E8980]">Game Rating</p>
                  <p className="font-mono-tabular text-2xl font-bold text-[#F4F1EA] leading-none mt-1">
                    {report.black.estimatedElo}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#8E8980]">Accuracy</p>
                  <p className="font-mono-tabular text-sm font-bold text-[#9ED16A] mt-0.5">
                    {report.black.accuracy.toFixed(1)}%
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Advantage Swing Graph */}
          {report.evalTimeline.length > 1 && (
            <div className="bg-[#181614] border border-[#302C27] rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#8E8980]">
                <span>Advantage Timeline</span>
                <span className="font-mono-tabular">{report.reviewedMoves.length} half-moves</span>
              </div>
              <svg viewBox="0 0 360 72" className="w-full h-16 rounded overflow-hidden bg-[#1D1B18]">
                <line x1="0" y1={svgPoints.zeroY} x2="360" y2={svgPoints.zeroY} stroke="#3B3731" strokeWidth="1" />
                <polygon points={svgPoints.poly} fill="rgba(239, 236, 228, 0.72)" />
              </svg>
            </div>
          )}

          {/* Chess.com Move Classification Table */}
          <div className="bg-[#1A1815] border border-[#34302B] rounded-xl overflow-hidden">
            <div className="grid grid-cols-[1fr_64px_64px] px-4 py-2 border-b border-[#2E2A25] text-[11px] font-semibold uppercase tracking-wider text-[#8E8980]">
              <span>Move Quality</span>
              <span className="text-center">White</span>
              <span className="text-center">Black</span>
            </div>
            <div className="divide-y divide-[#25221E]">
              {visibleRows.map((cls) => {
                const meta = CLASSIFICATION_META[cls];
                return (
                  <div
                    key={cls}
                    className="grid grid-cols-[1fr_64px_64px] items-center px-4 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-6 h-5 rounded flex items-center justify-center font-mono-tabular text-[11px] font-bold shrink-0"
                        style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
                      >
                        {meta.glyph}
                      </span>
                      <span className="font-medium text-[#E5E0D6]">{meta.label}</span>
                    </div>
                    <span
                      className="text-center font-mono-tabular font-bold"
                      style={{ color: report.white.counts[cls] > 0 ? meta.color : '#68645D' }}
                    >
                      {report.white.counts[cls]}
                    </span>
                    <span
                      className="text-center font-mono-tabular font-bold"
                      style={{ color: report.black.counts[cls] > 0 ? meta.color : '#68645D' }}
                    >
                      {report.black.counts[cls]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Match Rules Reveal */}
          <div className="bg-[#1A1815] border border-[#34302B] rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#EAE6DF] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Active Match Rules Reveal
              </span>
              <span className="font-mono-tabular text-[#8E8980]">
                {discoveredRules.length}/{ruleIds.length} Triggered
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {ruleIds.map((rId) => {
                const rule = RULES_BY_ID[rId];
                if (!rule) return null;
                const found = discoveredRules.includes(rId);
                return (
                  <div
                    key={rId}
                    className={`px-2.5 py-2 rounded-lg border text-xs ${
                      found
                        ? 'bg-[#26231F] border-[#4A443C] text-[#F4F1EA]'
                        : 'bg-[#151412] border-[#2A2723] text-[#8E8980]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold truncate">{rule.title}</span>
                      <span className="text-[10px] shrink-0">
                        {found ? 'Found' : 'Hidden'}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-80 truncate mt-0.5">{rule.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Action Footer */}
        <div className="px-5 py-4 bg-[#1B1916] border-t border-[#34302B] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handleCopySummary}
            className="px-3 py-2 rounded-lg bg-[#2A2723] hover:bg-[#36322D] text-xs font-medium text-[#D6D1C7] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#9ED16A]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied!' : 'Copy Score'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onStartReviewMoves}
              className="px-4 py-2 rounded-lg bg-[#34312D] hover:bg-[#433F3A] text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#9ED16A]" />
              <span>Review Moves</span>
            </button>
            <button
              type="button"
              onClick={onPlayAgain}
              className="px-4 py-2 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-xs font-semibold text-[#141311] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{playAgainLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
