import React from 'react';
import { formatEvalLabel } from '../engine/gameReview';

interface Props {
  evalWhiteCp: number;
  flipped: boolean;
}

export const EvalBar: React.FC<Props> = ({ evalWhiteCp, flipped }) => {
  // Map centipawns to White percentage [5%, 95%] using smooth sigmoid-like curve
  const clamped = Math.max(-1200, Math.min(1200, evalWhiteCp));
  const whiteShare =
    Math.abs(evalWhiteCp) >= 90000
      ? evalWhiteCp > 0
        ? 98
        : 2
      : Math.round(50 + 46 * Math.tanh(clamped / 420));

  const label = formatEvalLabel(evalWhiteCp);
  const whiteAdvantage = evalWhiteCp >= 0;

  return (
    <div
      className="relative w-6 sm:w-7 self-stretch min-h-[260px] rounded-md overflow-hidden border border-[#3C3832] bg-[#262421] select-none shrink-0 flex flex-col"
      title={`Evaluation: ${label}`}
      aria-label={`Position evaluation ${label}`}
    >
      {flipped ? (
        <>
          <div
            className="w-full bg-[#EFECE4] transition-all duration-300 ease-out"
            style={{ height: `${whiteShare}%` }}
          />
          <div className="flex-1 w-full bg-[#24221E] transition-all duration-300 ease-out" />
        </>
      ) : (
        <>
          <div
            className="w-full bg-[#24221E] transition-all duration-300 ease-out"
            style={{ height: `${100 - whiteShare}%` }}
          />
          <div className="flex-1 w-full bg-[#EFECE4] transition-all duration-300 ease-out" />
        </>
      )}

      {/* Score label pinned to advantaged side */}
      <span
        className={`absolute left-0 right-0 text-center text-[10px] font-mono-tabular font-bold px-0.5 pointer-events-none ${
          flipped
            ? whiteAdvantage
              ? 'top-1.5 text-[#1F1D19]'
              : 'bottom-1.5 text-[#EFECE4]'
            : whiteAdvantage
            ? 'bottom-1.5 text-[#1F1D19]'
            : 'top-1.5 text-[#EFECE4]'
        }`}
      >
        {label}
      </span>
    </div>
  );
};
