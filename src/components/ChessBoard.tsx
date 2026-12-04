import React, { useState } from 'react';
import { Snowflake } from 'lucide-react';
import { FILES, RANKS, findKingIdx, idxToCoord, isSquareAttacked } from '../engine/chessEngine';
import { CLASSIFICATION_META } from '../engine/gameReview';
import { Color, LegalMove, MatchGameState, MoveClassification, PieceType } from '../engine/types';
import { ChessPieceSvg } from './ChessPieceSvg';

export type BoardTheme = 'green' | 'walnut' | 'slate';

const BOARD_THEMES: Record<BoardTheme, { light: string; dark: string; lightText: string; darkText: string }> = {
  green: {
    light: '#EEEED2',
    dark: '#769656',
    lightText: '#769656',
    darkText: '#EEEED2',
  },
  walnut: {
    light: '#F0D9B5',
    dark: '#B58863',
    lightText: '#B58863',
    darkText: '#F0D9B5',
  },
  slate: {
    light: '#DEE3E6',
    dark: '#8CA2AD',
    lightText: '#8CA2AD',
    darkText: '#DEE3E6',
  },
};

interface Props {
  gameState: MatchGameState;
  playerSide: Color | 'both';
  flipped: boolean;
  theme: BoardTheme;
  selectedSquare: number | null;
  legalMovesForSelected: LegalMove[];
  readOnly?: boolean;
  reviewBadge?: { square: number; classification: MoveClassification } | null;
  onSelectSquare: (idx: number) => void;
  onExecuteMove: (move: LegalMove) => void;
}

export const ChessBoard: React.FC<Props> = ({
  gameState,
  playerSide,
  flipped,
  theme,
  selectedSquare,
  legalMovesForSelected,
  readOnly = false,
  reviewBadge = null,
  onSelectSquare,
  onExecuteMove,
}) => {
  const [pendingPromoMoves, setPendingPromoMoves] = useState<LegalMove[] | null>(null);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [rightDragFrom, setRightDragFrom] = useState<number | null>(null);
  const [markedSquares, setMarkedSquares] = useState<number[]>([]);
  const [arrows, setArrows] = useState<Array<{ from: number; to: number }>>([]);

  const palette = BOARD_THEMES[theme];
  const canInteract =
    !readOnly &&
    gameState.status === 'active' &&
    (playerSide === 'both' || playerSide === gameState.turn);

  const activeKingIdx = findKingIdx(gameState.board, gameState.turn);
  const kingInCheck =
    activeKingIdx !== -1 &&
    isSquareAttacked(gameState, activeKingIdx, gameState.turn === 'w' ? 'b' : 'w');

  const movesByTarget = new Map<number, LegalMove[]>();
  for (const m of legalMovesForSelected) {
    const arr = movesByTarget.get(m.to) || [];
    arr.push(m);
    movesByTarget.set(m.to, arr);
  }

  const clearAnnotations = () => {
    if (markedSquares.length > 0) setMarkedSquares([]);
    if (arrows.length > 0) setArrows([]);
  };

  const handleSquareClick = (idx: number) => {
    clearAnnotations();
    if (!canInteract) return;

    const targetMoves = movesByTarget.get(idx);
    if (selectedSquare !== null && targetMoves && targetMoves.length > 0) {
      if (targetMoves.length > 1 && targetMoves.some((m) => m.promotion)) {
        setPendingPromoMoves(targetMoves);
        return;
      }
      setPendingPromoMoves(null);
      onExecuteMove(targetMoves[0]);
      return;
    }

    setPendingPromoMoves(null);
    onSelectSquare(idx);
  };

  const handleDropOnSquare = (targetIdx: number) => {
    if (!canInteract || dragFromIdx === null) return;
    const targetMoves = movesByTarget.get(targetIdx);
    if (targetMoves && targetMoves.length > 0) {
      if (targetMoves.length > 1 && targetMoves.some((m) => m.promotion)) {
        setPendingPromoMoves(targetMoves);
      } else {
        onExecuteMove(targetMoves[0]);
      }
    }
    setDragFromIdx(null);
  };

  const handleRightMouseDown = (idx: number, e: React.MouseEvent) => {
    if (e.button === 2) {
      setRightDragFrom(idx);
    }
  };

  const handleRightMouseUp = (idx: number, e: React.MouseEvent) => {
    if (e.button !== 2 || rightDragFrom === null) return;
    const start = rightDragFrom;
    setRightDragFrom(null);

    if (start === idx) {
      setMarkedSquares((prev) =>
        prev.includes(idx) ? prev.filter((s) => s !== idx) : [...prev, idx]
      );
    } else {
      setArrows((prev) => {
        const exists = prev.some((a) => a.from === start && a.to === idx);
        return exists
          ? prev.filter((a) => !(a.from === start && a.to === idx))
          : [...prev, { from: start, to: idx }];
      });
    }
  };

  const getVisualCenter = (idx: number): [number, number] => {
    const [bRow, bCol] = idxToCoord(idx);
    const vRow = flipped ? 7 - bRow : bRow;
    const vCol = flipped ? 7 - bCol : bCol;
    return [vCol * 100 + 50, vRow * 100 + 50];
  };

  const displayIndices = Array.from({ length: 64 }, (_, visualPos) => {
    const vRow = Math.floor(visualPos / 8);
    const vCol = visualPos % 8;
    const bRow = flipped ? 7 - vRow : vRow;
    const bCol = flipped ? 7 - vCol : vCol;
    return {
      idx: bRow * 8 + bCol,
      vRow,
      vCol,
      bRow,
      bCol,
    };
  });

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative w-full aspect-square max-w-[600px] select-none rounded-md overflow-hidden shadow-[0_14px_38px_rgba(0,0,0,0.55)] ring-1 ring-white/10"
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayIndices.map(({ idx, vRow, vCol, bRow, bCol }) => {
          const isLight = (bRow + bCol) % 2 === 0;
          const piece = gameState.board[idx];
          const isSelected = !readOnly && selectedSquare === idx;
          const isLastMove = gameState.lastFrom === idx || gameState.lastTo === idx;
          const isKingCheckedSquare = kingInCheck && idx === activeKingIdx;
          const isMarked = markedSquares.includes(idx);
          const targetMoves = readOnly ? undefined : movesByTarget.get(idx);
          const isLegalTarget = Boolean(targetMoves && targetMoves.length > 0);
          const isCaptureTarget = Boolean(isLegalTarget && piece);
          const isOppositeCastleTarget = Boolean(isLegalTarget && targetMoves![0].isOppositeCastle);
          const sqReviewBadge = reviewBadge && reviewBadge.square === idx ? reviewBadge : null;

          let bg = isLight ? palette.light : palette.dark;
          if (isSelected) {
            bg = isLight ? '#F6F669' : '#BACA2B';
          } else if (isLastMove) {
            bg = isLight ? '#F5F682' : '#B9CA43';
          }

          const showRankCoord = vCol === 0;
          const showFileCoord = vRow === 7;
          const coordColor = isLight ? palette.lightText : palette.darkText;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleSquareClick(idx)}
              onMouseDown={(e) => handleRightMouseDown(idx, e)}
              onMouseUp={(e) => handleRightMouseUp(idx, e)}
              onDragOver={(e) => {
                if (isLegalTarget) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDropOnSquare(idx);
              }}
              style={{ backgroundColor: bg }}
              className="relative flex items-center justify-center w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300 cursor-pointer transition-[filter] duration-100"
              aria-label={`${FILES[bCol]}${RANKS[bRow]}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
            >
              {/* Right-Click Tactical Square Highlight */}
              {isMarked && (
                <span className="absolute inset-0 bg-[#EB6150]/55 pointer-events-none" />
              )}

              {/* King in Check Glow */}
              {isKingCheckedSquare && (
                <span
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(235, 35, 35, 0.85) 0%, rgba(210, 20, 20, 0.45) 55%, rgba(200, 0, 0, 0) 78%)',
                  }}
                />
              )}

              {/* Rank & File Coordinates (Chess.com style inside edge squares) */}
              {showRankCoord && (
                <span
                  style={{ color: coordColor }}
                  className="absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none"
                >
                  {RANKS[bRow]}
                </span>
              )}
              {showFileCoord && (
                <span
                  style={{ color: coordColor }}
                  className="absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none"
                >
                  {FILES[bCol]}
                </span>
              )}

              {/* Chess Piece */}
              {piece && (
                <div
                  draggable={canInteract && piece.color === gameState.turn && piece.frozenTurns === 0}
                  onDragStart={() => {
                    clearAnnotations();
                    setDragFromIdx(idx);
                    onSelectSquare(idx);
                  }}
                  onDragEnd={() => setDragFromIdx(null)}
                  className={`relative z-10 w-[86%] h-[86%] transition-transform duration-150 ${
                    isSelected ? 'scale-[1.05]' : canInteract ? 'hover:scale-[1.03]' : ''
                  } ${piece.frozenTurns > 0 ? 'opacity-75 saturate-50' : ''}`}
                >
                  <ChessPieceSvg type={piece.type} color={piece.color} />
                  {piece.frozenTurns > 0 && (
                    <span
                      title="Frozen for 1 turn"
                      className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-sky-500 text-white flex items-center justify-center shadow"
                    >
                      <Snowflake className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
              )}

              {/* Chess.com-style Classification Badge on Reviewed Move Destination */}
              {sqReviewBadge && (
                <span
                  className="absolute -top-1 -right-1 z-30 min-w-[20px] h-5 px-1 rounded-full flex items-center justify-center font-mono-tabular text-[10px] font-extrabold shadow-md ring-2 ring-[#161512] pointer-events-none"
                  style={{
                    backgroundColor: CLASSIFICATION_META[sqReviewBadge.classification].badgeBg,
                    color: CLASSIFICATION_META[sqReviewBadge.classification].badgeText,
                  }}
                >
                  {CLASSIFICATION_META[sqReviewBadge.classification].glyph}
                </span>
              )}

              {/* Legal Move Indicators (Chess.com dots & capture rings) */}
              {isLegalTarget && !isCaptureTarget && !isOppositeCastleTarget && (
                <span className="absolute z-20 w-[30%] h-[30%] rounded-full bg-black/20 pointer-events-none transition-transform duration-100" />
              )}

              {isCaptureTarget && (
                <span className="absolute z-20 w-[88%] h-[88%] rounded-full border-[5px] sm:border-[6px] border-black/22 pointer-events-none" />
              )}

              {isOppositeCastleTarget && (
                <span className="absolute z-20 w-[32%] h-[32%] rounded-full bg-black/20 ring-2 ring-amber-400/75 pointer-events-none" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tactical SVG Arrow Overlay */}
      {arrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          className="absolute inset-0 z-25 w-full h-full pointer-events-none"
        >
          <defs>
            <marker
              id="shakk-arrowhead"
              markerWidth="4"
              markerHeight="4"
              refX="2.4"
              refY="2"
              orient="auto"
            >
              <polygon points="0 0, 4 2, 0 4" fill="rgba(255, 170, 0, 0.85)" />
            </marker>
          </defs>
          {arrows.map((a, i) => {
            const [x1, y1] = getVisualCenter(a.from);
            const [x2, y2] = getVisualCenter(a.to);
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy) || 1;
            const endX = x2 - (dx / len) * 20;
            const endY = y2 - (dy / len) * 20;
            const startX = x1 + (dx / len) * 14;
            const startY = y1 + (dy / len) * 14;
            return (
              <line
                key={`${a.from}-${a.to}-${i}`}
                x1={startX}
                y1={startY}
                x2={endX}
                y2={endY}
                stroke="rgba(255, 170, 0, 0.85)"
                strokeWidth="15"
                strokeLinecap="round"
                markerEnd="url(#shakk-arrowhead)"
              />
            );
          })}
        </svg>
      )}

      {/* Pawn Promotion Selector Overlay */}
      {pendingPromoMoves && pendingPromoMoves.length > 0 && (
        <div className="absolute inset-0 z-30 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-[#262421] border border-[#3E3B36] rounded-xl p-4 shadow-2xl space-y-3">
            <p className="text-sm font-semibold text-[#F4F1EA] text-center">
              Promote Pawn
            </p>
            <div className="flex items-center gap-2">
              {(['Q', 'R', 'B', 'N'] as PieceType[]).map((promoType) => {
                const matchMove = pendingPromoMoves.find((m) => m.promotion === promoType);
                if (!matchMove) return null;
                return (
                  <button
                    key={promoType}
                    type="button"
                    onClick={() => {
                      setPendingPromoMoves(null);
                      onExecuteMove(matchMove);
                    }}
                    className="w-14 h-14 bg-[#34312D] hover:bg-[#45413B] rounded-lg p-1.5 transition-colors cursor-pointer"
                    aria-label={`Promote to ${promoType}`}
                  >
                    <ChessPieceSvg type={promoType} color={gameState.turn} />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromoMoves(null)}
              className="w-full py-1.5 text-xs text-[#B7B2A8] hover:text-white transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
