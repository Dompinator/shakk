import {
  applyMove,
  coordToIdx,
  createInitialBoard,
  findKingIdx,
  getAllLegalMoves,
  getLegalMovesForSquare,
  idxToAlgebraic,
  idxToCoord,
  isSquareAttacked,
} from './chessEngine';
import { RULES_BY_ID } from './rules500';
import {
  Color,
  GameReviewReport,
  LegalMove,
  MatchGameState,
  MoveClassification,
  MoveRecord,
  PieceType,
  PlayerReviewStats,
  ReviewedMove,
} from './types';

export const CLASSIFICATION_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
];

export const CLASSIFICATION_META: Record<
  MoveClassification,
  {
    label: string;
    glyph: string;
    color: string;
    bg: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  brilliant: {
    label: 'Brilliant',
    glyph: '!!',
    color: '#22D3EE',
    bg: 'rgba(34, 211, 238, 0.14)',
    badgeBg: '#1BACA6',
    badgeText: '#FFFFFF',
  },
  great: {
    label: 'Great',
    glyph: '!',
    color: '#60A5FA',
    bg: 'rgba(96, 165, 250, 0.14)',
    badgeBg: '#5C8BB0',
    badgeText: '#FFFFFF',
  },
  best: {
    label: 'Best',
    glyph: '★',
    color: '#9ED16A',
    bg: 'rgba(129, 182, 76, 0.16)',
    badgeBg: '#81B64C',
    badgeText: '#141311',
  },
  excellent: {
    label: 'Excellent',
    glyph: '✓',
    color: '#A3E635',
    bg: 'rgba(163, 230, 53, 0.12)',
    badgeBg: '#74A33E',
    badgeText: '#FFFFFF',
  },
  good: {
    label: 'Good',
    glyph: '·',
    color: '#A8B899',
    bg: 'rgba(168, 184, 153, 0.1)',
    badgeBg: '#6F8560',
    badgeText: '#FFFFFF',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    glyph: '?!',
    color: '#FACC15',
    bg: 'rgba(250, 204, 21, 0.14)',
    badgeBg: '#F0C133',
    badgeText: '#1A160B',
  },
  mistake: {
    label: 'Mistake',
    glyph: '?',
    color: '#FB923C',
    bg: 'rgba(251, 146, 60, 0.15)',
    badgeBg: '#E6912C',
    badgeText: '#FFFFFF',
  },
  blunder: {
    label: 'Blunder',
    glyph: '??',
    color: '#F87171',
    bg: 'rgba(248, 113, 113, 0.16)',
    badgeBg: '#CA3431',
    badgeText: '#FFFFFF',
  },
};

function getRuleAdjustedValues(ruleIds: string[]): Record<PieceType, number> {
  const hasShortKnight = ruleIds.includes('R001');
  const hasSwap = ruleIds.includes('R002');
  const hasRookBishop = ruleIds.includes('R004');
  const hasQueenHorse = ruleIds.includes('R007');
  const hasKingQueen = ruleIds.includes('R009');
  const hasUndoPawn = ruleIds.includes('R011');

  const knightVal = hasShortKnight ? 275 : 320;
  const bishopVal = 335;

  return {
    P: hasUndoPawn ? 110 : 100,
    N: hasSwap ? bishopVal : knightVal,
    B: hasSwap ? knightVal : bishopVal,
    R: hasRookBishop ? 335 : 500,
    Q: hasQueenHorse ? 980 : 900,
    K: hasKingQueen ? 450 : 0,
  };
}

/**
 * Static board evaluation in centipawns from White's perspective (+ = White ahead).
 */
export function evaluatePositionStatic(state: MatchGameState): number {
  if (state.status === 'finished') {
    if (state.winner === 'w') return 99900;
    if (state.winner === 'b') return -99900;
    return 0;
  }

  const values = getRuleAdjustedValues(state.ruleIds);
  let score = 0;

  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p) continue;
    const [r, c] = idxToCoord(i);
    const sign = p.color === 'w' ? 1 : -1;

    let val = values[p.type];
    const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - c);
    const centerBonus = (7 - centerDist) * 4;

    if (p.type === 'P') {
      const advancement = p.color === 'w' ? 6 - r : r - 1;
      val += advancement * 9 + (c >= 2 && c <= 5 ? 10 : 0);
    } else if (p.type === 'N' || p.type === 'B') {
      val += centerBonus * 1.4;
    } else if (p.type === 'R') {
      if ((p.color === 'w' && r === 1) || (p.color === 'b' && r === 6)) val += 22;
    } else if (p.type === 'Q') {
      val += centerBonus * 0.6;
    } else if (p.type === 'K') {
      if (state.ruleIds.includes('R009')) {
        val += centerBonus * 1.2;
      } else {
        // Prefer safer back-rank king in early/midgame
        const homeRow = state.ruleIds.includes('R005')
          ? p.color === 'w' ? 6 : 1
          : p.color === 'w' ? 7 : 0;
        if (r === homeRow && (c <= 2 || c >= 6)) val += 24;
      }
    }

    score += sign * val;
  }

  // Slight tempo bonus for side to move
  score += state.turn === 'w' ? 12 : -12;
  return Math.round(score);
}

/**
 * Evaluates a position after `movingColor` has just moved, looking 1 ply ahead
 * at the opponent's best reply (and 1 capture recapture check so hanging pieces
 * are penalized accurately). Returns score from `movingColor`'s perspective.
 */
function evaluateAfterMoveForMover(afterState: MatchGameState, movingColor: Color): number {
  const perspective = movingColor === 'w' ? 1 : -1;

  if (afterState.status === 'finished') {
    if (afterState.winner === movingColor) return 99900;
    if (afterState.winner === 'draw') return 0;
    return -99900;
  }

  const enemy: Color = movingColor === 'w' ? 'b' : 'w';
  const enemyMoves = getAllLegalMoves(afterState, enemy);

  if (enemyMoves.length === 0) {
    const enemyKing = findKingIdx(afterState.board, enemy);
    const inCheck = enemyKing !== -1 && isSquareAttacked(afterState, enemyKing, movingColor);
    if (inCheck) {
      const reverseMate = afterState.ruleIds.includes('R010');
      return reverseMate ? -99900 : 99900;
    }
    return 0;
  }

  const values = getRuleAdjustedValues(afterState.ruleIds);

  // Rank opponent replies quickly (captures & promotions first) and inspect top candidates
  const scoredReplies = enemyMoves
    .map((em) => {
      const target = afterState.board[em.to];
      const mover = afterState.board[em.from];
      let priority = 0;
      if (target) priority += values[target.type] * 2 - (mover ? values[mover.type] * 0.2 : 0);
      if (em.promotion) priority += values[em.promotion];
      if (em.triggeredRuleIds.length > 0) priority += 45;
      return { em, priority };
    })
    .sort((a, b) => b.priority - a.priority);

  // Evaluate top 6 tactical/active replies
  const candidates = scoredReplies.slice(0, 6);
  let worstForMover = Infinity;

  for (const { em } of candidates) {
    const replyRes = applyMoveLight(afterState, em);
    let evalWhite = evaluatePositionStatic(replyRes);

    // Quick recapture check: if opponent captured on `em.to`, check if `movingColor` can recapture
    if (em.isCapture && replyRes.status === 'active') {
      const capturer = replyRes.board[em.to];
      if (capturer && isSquareAttacked(replyRes, em.to, movingColor)) {
        // Estimate recapture recovery (conservative 85% of capturer's value)
        const recaptureBonus = Math.round(values[capturer.type] * 0.85);
        evalWhite += movingColor === 'w' ? recaptureBonus : -recaptureBonus;
      }
    }

    const moverScore = evalWhite * perspective;
    if (moverScore < worstForMover) {
      worstForMover = moverScore;
    }
  }

  return worstForMover === Infinity ? evaluatePositionStatic(afterState) * perspective : worstForMover;
}

/**
 * Fast board transition for search evaluation (avoids full mate scan inside leaf nodes).
 */
function applyMoveLight(state: MatchGameState, move: LegalMove): MatchGameState {
  const board = state.board.map((p) => (p ? { ...p } : null));
  const movingColor = state.turn;
  const enemyColor: Color = movingColor === 'w' ? 'b' : 'w';
  const piece = board[move.from];
  if (!piece) return state;

  board[move.to] = {
    ...piece,
    type: move.promotion || piece.type,
    moved: true,
  };
  board[move.from] = null;

  if (move.isEnPassant) {
    const capSq =
      move.epCaptureSquare !== undefined
        ? move.epCaptureSquare
        : coordToIdx(movingColor === 'w' ? idxToCoord(move.to)[0] + 1 : idxToCoord(move.to)[0] - 1, idxToCoord(move.to)[1]);
    board[capSq] = null;
  }

  if (move.isCastle) {
    const [hr] = idxToCoord(move.from);
    if (move.isCastle === 'K') {
      board[coordToIdx(hr, 5)] = board[coordToIdx(hr, 7)];
      board[coordToIdx(hr, 7)] = null;
    } else {
      board[coordToIdx(hr, 3)] = board[coordToIdx(hr, 0)];
      board[coordToIdx(hr, 0)] = null;
    }
  }

  if (move.isOppositeCastle) {
    const { rookFrom, rookTo } = move.isOppositeCastle;
    const oppRook = board[rookFrom];
    if (oppRook) {
      board[rookTo] = { ...oppRook, moved: true, cursedTurns: 1 };
      board[rookFrom] = null;
    }
  }

  // Handle R013 Pawn Stop in search
  if (state.ruleIds.includes('R013')) {
    for (let r = 1; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const wIdx = coordToIdx(r, c);
        const bIdx = coordToIdx(r - 1, c);
        const wp = board[wIdx];
        const bp = board[bIdx];
        if (wp?.type === 'P' && wp.color === 'w' && bp?.type === 'P' && bp.color === 'b') {
          board[wIdx] = null;
          board[bIdx] = null;
        }
      }
    }
  }

  const wKing = findKingIdx(board, 'w');
  const bKing = findKingIdx(board, 'b');
  if (wKing === -1 || bKing === -1) {
    return {
      ...state,
      board,
      turn: enemyColor,
      status: 'finished',
      winner: wKing === -1 ? 'b' : 'w',
    };
  }

  return {
    ...state,
    board,
    turn: enemyColor,
    moveNumber: state.moveNumber + 1,
  };
}

function matchRecordedMove(state: MatchGameState, rec: MoveRecord): LegalMove | null {
  const candidates = getLegalMovesForSquare(state, rec.from);
  if (candidates.length === 0) return null;

  const promoMatch = rec.notation.match(/=([QRBN])/);
  const promoType = promoMatch ? (promoMatch[1] as PieceType) : undefined;
  const isOppCastle = rec.notation.startsWith('O-O*');

  const exact = candidates.find((c) => {
    if (c.to !== rec.to) return false;
    if (promoType && c.promotion !== promoType) return false;
    if (isOppCastle && !c.isOppositeCastle) return false;
    return true;
  });

  if (exact) return exact;
  return candidates.find((c) => c.to === rec.to) || null;
}

function formatMoveShort(state: MatchGameState, move: LegalMove): string {
  const piece = state.board[move.from];
  if (!piece) return `${idxToAlgebraic(move.from)}${idxToAlgebraic(move.to)}`;
  if (move.isOppositeCastle) return 'O-O*';
  if (move.isCastle === 'K') return 'O-O';
  if (move.isCastle === 'Q') return 'O-O-O';
  const prefix = piece.type === 'P' ? '' : piece.type;
  const cap = move.isCapture ? 'x' : '';
  const promo = move.promotion ? `=${move.promotion}` : '';
  return `${prefix}${idxToAlgebraic(move.from)}${cap}${idxToAlgebraic(move.to)}${promo}`;
}

function cpToWinProb(cp: number): number {
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 1 / (1 + Math.exp(-0.00368 * clamped));
}

function computeMoveAccuracy(bestCp: number, playedCp: number): number {
  const cpLoss = Math.max(0, bestCp - playedCp);
  const wpLoss = Math.max(0, cpToWinProb(bestCp) - cpToWinProb(playedCp));
  const wpScore = 103.1668 * Math.exp(-7.2 * wpLoss) - 3.1668;
  const cpScore = 100 * Math.exp(-0.0042 * cpLoss);
  const blended = wpScore * 0.55 + cpScore * 0.45;
  return Math.max(0, Math.min(100, blended));
}

function estimateGameElo(
  accuracy: number,
  moveCount: number,
  counts: Record<MoveClassification, number>,
  result: 'win' | 'loss' | 'draw'
): number {
  if (moveCount === 0) return 800;
  const base = 300 + Math.pow(accuracy / 100, 1.6) * 2050;
  const resultAdj = result === 'win' ? 115 : result === 'loss' ? -85 : 0;
  const styleAdj = counts.brilliant * 80 + counts.great * 30 - counts.blunder * 75 - counts.mistake * 25;
  const raw = base + resultAdj + styleAdj;
  // Dampen short games (< 6 moves per side) toward 1000 so quick resignations stay sensible
  const weight = Math.min(1, moveCount / 6);
  const damped = 1000 * (1 - weight) + raw * weight;
  const clamped = Math.max(250, Math.min(2750, damped));
  return Math.round(clamped / 50) * 50;
}

function emptyCounts(): Record<MoveClassification, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
}

export function generateGameReview(
  ruleIds: string[],
  moves: MoveRecord[],
  finalWinner: 'w' | 'b' | 'draw' | 'none',
  finalWinReason: string
): GameReviewReport {
  const initialState: MatchGameState = {
    board: createInitialBoard(ruleIds),
    turn: 'w',
    moveNumber: 1,
    castlingRights: 'KQkq',
    enPassantTarget: -1,
    ruleIds: [...ruleIds],
    discoveredRules: [],
    ruleState: {},
    status: 'active',
    winner: 'none',
    winReason: '',
    lastFrom: -1,
    lastTo: -1,
    lastEvent: 'Match start.',
  };

  const snapshots: MatchGameState[] = [initialState];
  const evalTimeline: number[] = [evaluatePositionStatic(initialState)];
  const reviewedMoves: ReviewedMove[] = [];

  const wAccuracies: number[] = [];
  const bAccuracies: number[] = [];
  const wCounts = emptyCounts();
  const bCounts = emptyCounts();

  let curState = initialState;

  for (let i = 0; i < moves.length; i++) {
    const rec = moves[i];
    const matched = matchRecordedMove(curState, rec);
    if (!matched) break;

    const movingColor = curState.turn;
    const perspective = movingColor === 'w' ? 1 : -1;
    const values = getRuleAdjustedValues(ruleIds);

    // Evaluate played move cleanly
    const { nextState, newlyDiscovered } = applyMove(curState, matched);
    const evalBeforeWhite = evalTimeline[evalTimeline.length - 1];
    const playedEvalMover = evaluateAfterMoveForMover(nextState, movingColor);
    const evalAfterWhite =
      nextState.status === 'finished'
        ? nextState.winner === 'w'
          ? 99900
          : nextState.winner === 'b'
          ? -99900
          : 0
        : playedEvalMover * perspective;

    // Compare against top legal alternative moves
    const allLegal = getAllLegalMoves(curState, movingColor);
    const rankedCandidates = allLegal
      .map((cand) => {
        const target = curState.board[cand.to];
        const mover = curState.board[cand.from];
        let prio = 0;
        if (target) prio += values[target.type] * 2 - (mover ? values[mover.type] * 0.1 : 0);
        if (cand.promotion) prio += values[cand.promotion];
        if (cand.isOppositeCastle) prio += 140;
        if (cand.triggeredRuleIds.length > 0) prio += 30;
        return { cand, prio };
      })
      .sort((a, b) => b.prio - a.prio)
      .slice(0, 6);

    let bestEvalMover = playedEvalMover;
    let secondBestMover = -Infinity;
    let bestCand = matched;

    for (const { cand } of rankedCandidates) {
      const sameMove =
        cand.from === matched.from &&
        cand.to === matched.to &&
        cand.promotion === matched.promotion;
      const candScore = sameMove
        ? playedEvalMover
        : evaluateAfterMoveForMover(applyMoveLight(curState, cand), movingColor);

      if (candScore > bestEvalMover) {
        secondBestMover = bestEvalMover;
        bestEvalMover = candScore;
        bestCand = cand;
      } else if (!sameMove && candScore > secondBestMover) {
        secondBestMover = candScore;
      }
    }

    const cpLoss = Math.max(0, bestEvalMover - playedEvalMover);
    const secondGap = secondBestMover === -Infinity ? 0 : Math.max(0, bestEvalMover - secondBestMover);
    const bestMoveNotation = formatMoveShort(curState, bestCand);

    // Detect sacrifice for Brilliant (!!)
    const movedPiece = curState.board[matched.from];
    const capturedPiece = curState.board[matched.to];
    const enemy: Color = movingColor === 'w' ? 'b' : 'w';
    const movedVal = movedPiece ? values[movedPiece.type] : 0;
    const capVal = capturedPiece ? values[capturedPiece.type] : 0;
    const landedAttacked = nextState.status === 'active' && isSquareAttacked(nextState, matched.to, enemy);
    const isMaterialSacrifice = movedVal >= 300 && landedAttacked && capVal + 110 < movedVal;
    const isCursedBrilliant =
      matched.isOppositeCastle ||
      (nextState.status === 'finished' && nextState.winner === movingColor && curState.ruleIds.includes('R010')) ||
      (matched.triggeredRuleIds.includes('R013') && playedEvalMover >= bestEvalMover - 20 && cpLoss <= 20);

    let classification: MoveClassification;
    if (playedEvalMover <= -90000 && bestEvalMover > -5000) {
      classification = 'blunder';
    } else if (bestEvalMover >= 90000 && playedEvalMover < 90000) {
      classification = playedEvalMover < 150 ? 'blunder' : 'mistake';
    } else if (
      cpLoss <= 25 &&
      playedEvalMover >= -100 &&
      (isMaterialSacrifice || isCursedBrilliant) &&
      i >= 2
    ) {
      classification = 'brilliant';
    } else if (
      cpLoss <= 20 &&
      (secondGap >= 150 || (evalBeforeWhite * perspective < 50 && playedEvalMover >= 220))
    ) {
      classification = 'great';
    } else if (cpLoss <= 15) {
      classification = 'best';
    } else if (cpLoss <= 45) {
      classification = 'excellent';
    } else if (cpLoss <= 100) {
      classification = 'good';
    } else if (cpLoss <= 220) {
      classification = 'inaccuracy';
    } else if (cpLoss <= 450) {
      classification = 'mistake';
    } else {
      classification = 'blunder';
    }

    const acc = computeMoveAccuracy(bestEvalMover, playedEvalMover);
    if (movingColor === 'w') {
      wAccuracies.push(acc);
      wCounts[classification]++;
    } else {
      bAccuracies.push(acc);
      bCounts[classification]++;
    }

    // Build concise coach comment
    const discoveredTitles = newlyDiscovered
      .map((r) => r.title)
      .concat(
        rec.triggeredRuleIds
          .filter((id) => !newlyDiscovered.some((r) => r.id === id))
          .map((id) => RULES_BY_ID[id]?.title)
          .filter((t): t is string => Boolean(t))
      );

    let comment = '';
    if (classification === 'brilliant') {
      comment = isCursedBrilliant
        ? `Brilliant! Weaponized ${discoveredTitles[0] || 'a hidden rule'} at the perfect moment.`
        : 'Brilliant sacrifice! Kept full control while putting maximum pressure on.';
    } else if (classification === 'great') {
      comment = 'Great move! Found the only strong continuation in a sharp position.';
    } else if (classification === 'best') {
      comment = discoveredTitles.length > 0
        ? `Best move — uncovered ${discoveredTitles[0]}.`
        : 'Best move in the position.';
    } else if (classification === 'excellent') {
      comment = 'Excellent move, nearly matching the top line.';
    } else if (classification === 'good') {
      comment = `Good move, though ${bestMoveNotation} was slightly sharper.`;
    } else if (classification === 'inaccuracy') {
      comment = `Inaccuracy. ${bestMoveNotation} kept a stronger edge.`;
    } else if (classification === 'mistake') {
      comment = `Mistake that lost significant ground. Best was ${bestMoveNotation}.`;
    } else {
      comment = `Blunder! ${bestMoveNotation} was much stronger here.`;
    }

    snapshots.push(nextState);
    evalTimeline.push(evalAfterWhite);
    reviewedMoves.push({
      moveIndex: i,
      moveNumber: rec.moveNumber,
      color: movingColor,
      notation: rec.notation,
      from: rec.from,
      to: rec.to,
      classification,
      evalBefore: evalBeforeWhite,
      evalAfter: evalAfterWhite,
      cpLoss,
      bestMoveNotation,
      triggeredRuleIds: rec.triggeredRuleIds,
      comment,
    });

    curState = nextState;
  }

  // Ensure final snapshot preserves match-end status (e.g. resignation)
  if (snapshots.length > 0 && finalWinner !== 'none') {
    const last = snapshots[snapshots.length - 1];
    if (last.status !== 'finished') {
      snapshots[snapshots.length - 1] = {
        ...last,
        status: 'finished',
        winner: finalWinner,
        winReason: finalWinReason,
      };
    }
  }

  const avg = (arr: number[]) =>
    arr.length === 0 ? 75 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  const wAcc = avg(wAccuracies);
  const bAcc = avg(bAccuracies);

  const wRes = finalWinner === 'w' ? 'win' : finalWinner === 'b' ? 'loss' : 'draw';
  const bRes = finalWinner === 'b' ? 'win' : finalWinner === 'w' ? 'loss' : 'draw';

  const white: PlayerReviewStats = {
    accuracy: wAcc,
    estimatedElo: estimateGameElo(wAcc, wAccuracies.length, wCounts, wRes),
    counts: wCounts,
  };
  const black: PlayerReviewStats = {
    accuracy: bAcc,
    estimatedElo: estimateGameElo(bAcc, bAccuracies.length, bCounts, bRes),
    counts: bCounts,
  };

  return {
    snapshots,
    evalTimeline,
    reviewedMoves,
    white,
    black,
    winner: finalWinner,
    winReason: finalWinReason,
  };
}

export function formatEvalLabel(cpWhite: number): string {
  if (Math.abs(cpWhite) >= 90000) {
    return cpWhite > 0 ? 'M' : '-M';
  }
  const pawns = cpWhite / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}
