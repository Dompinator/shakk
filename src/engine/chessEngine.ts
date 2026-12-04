import { RULES_BY_ID, selectMatchRules } from './rules500';
import { ChessRule, Color, LegalMove, MatchGameState, Piece, PieceType } from './types';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export function idxToCoord(idx: number): [number, number] {
  return [Math.floor(idx / 8), idx % 8];
}

export function coordToIdx(r: number, c: number): number {
  return r * 8 + c;
}

export function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function idxToAlgebraic(idx: number): string {
  if (idx < 0 || idx > 63) return '-';
  const [r, c] = idxToCoord(idx);
  return `${FILES[c]}${RANKS[r]}`;
}

export function createInitialBoard(ruleIds: string[] = []): (Piece | null)[] {
  const board: (Piece | null)[] = Array(64).fill(null);
  const backRank: PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];

  const hasSwitchRows = ruleIds.includes('R005');
  const hasDoublePawns = ruleIds.includes('R006');
  const hasImRookified = ruleIds.includes('R012');
  const hasNoQueen = ruleIds.includes('R014');
  const hasQuadRooks = ruleIds.includes('R015');

  const bBackRow = hasSwitchRows ? 1 : 0;
  const bPawnRow = hasSwitchRows ? 0 : 1;
  const wBackRow = hasSwitchRows ? 6 : 7;
  const wPawnRow = hasSwitchRows ? 7 : 6;

  for (let c = 0; c < 8; c++) {
    let backType: PieceType | null = backRank[c];
    if (backType === 'Q') {
      if (hasNoQueen) {
        backType = null;
      } else if (hasImRookified) {
        backType = 'R';
      }
    }

    if (backType) {
      board[coordToIdx(bBackRow, c)] = { type: backType, color: 'b', moved: false, frozenTurns: 0, cursedTurns: 0 };
      board[coordToIdx(wBackRow, c)] = { type: backType, color: 'w', moved: false, frozenTurns: 0, cursedTurns: 0 };
    }

    const pawnRankType: PieceType = hasQuadRooks && (c === 0 || c === 7) ? 'R' : 'P';
    board[coordToIdx(bPawnRow, c)] = { type: pawnRankType, color: 'b', moved: false, frozenTurns: 0, cursedTurns: 0 };
    board[coordToIdx(wPawnRow, c)] = { type: pawnRankType, color: 'w', moved: false, frozenTurns: 0, cursedTurns: 0 };

    if (hasDoublePawns) {
      board[coordToIdx(2, c)] = { type: 'P', color: 'b', moved: false, frozenTurns: 0, cursedTurns: 0 };
      board[coordToIdx(5, c)] = { type: 'P', color: 'w', moved: false, frozenTurns: 0, cursedTurns: 0 };
    }
  }
  return board;
}

export function getStartingPieceCounts(ruleIds: string[]): Record<Color, Record<PieceType, number>> {
  const counts: Record<Color, Record<PieceType, number>> = {
    w: { P: 0, N: 0, B: 0, R: 0, Q: 0, K: 0 },
    b: { P: 0, N: 0, B: 0, R: 0, Q: 0, K: 0 },
  };
  for (const p of createInitialBoard(ruleIds)) {
    if (p) counts[p.color][p.type]++;
  }
  return counts;
}

export function encodeBoard(board: (Piece | null)[]): string[] {
  return board.map((p) => {
    if (!p) return '';
    return `${p.color}${p.type}:${p.moved ? 1 : 0}:${p.frozenTurns}:${p.cursedTurns}`;
  });
}

export function decodeBoard(encoded: string[]): (Piece | null)[] {
  return encoded.map((cell) => {
    if (!cell) return null;
    const [ct, moved, frozen, cursed] = cell.split(':');
    const color = ct[0] as Color;
    const type = ct[1] as PieceType;
    return {
      type,
      color,
      moved: moved === '1',
      frozenTurns: Number(frozen || 0),
      cursedTurns: Number(cursed || 0),
    };
  });
}

export function createInitialGameState(seed: number): MatchGameState {
  const ruleIds = selectMatchRules(seed);
  return {
    board: createInitialBoard(ruleIds),
    turn: 'w',
    moveNumber: 1,
    castlingRights: 'KQkq',
    enPassantTarget: -1,
    ruleIds,
    discoveredRules: [],
    ruleState: {
      seed,
    },
    status: 'active',
    winner: 'none',
    winReason: '',
    lastFrom: -1,
    lastTo: -1,
    lastEvent: 'Match began. 5 hidden rules are active — play to discover them.',
  };
}

function cloneBoard(board: (Piece | null)[]): (Piece | null)[] {
  return board.map((p) => (p ? { ...p } : null));
}

const STANDARD_KNIGHT_DELTAS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const ORTHO_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ALL_DIRS = [...ORTHO_DIRS, ...DIAG_DIRS];

function getKnightDeltasForColor(color: Color, shortKnightActive: boolean): Array<{ dr: number; dc: number; isShortened: boolean }> {
  const forwardSign = color === 'w' ? -1 : 1;
  return STANDARD_KNIGHT_DELTAS.map(([dr, dc]) => {
    if (!shortKnightActive) {
      return { dr, dc, isShortened: false };
    }
    const isForward = Math.sign(dr) === forwardSign;
    if (isForward) {
      // Moves 1 space less forward
      const shortenedDr = dr - forwardSign;
      return { dr: shortenedDr, dc, isShortened: true };
    }
    return { dr, dc, isShortened: false };
  });
}

function addMoveCandidate(
  map: Map<string, LegalMove>,
  from: number,
  to: number,
  isCapture: boolean,
  ruleIds: string[],
  extras?: Partial<LegalMove>
) {
  const promoKey = extras?.promotion || '';
  const oppKey = extras?.isOppositeCastle ? `OC${extras.isOppositeCastle.rookFrom}` : '';
  const key = `${from}-${to}-${promoKey}-${oppKey}`;
  if (!map.has(key)) {
    map.set(key, {
      from,
      to,
      isCapture,
      ...extras,
      triggeredRuleIds: [...ruleIds],
    });
  }
}

function getPseudoMovesForSquare(
  state: MatchGameState,
  from: number,
  includeCastles: boolean
): LegalMove[] {
  const piece = state.board[from];
  if (!piece || piece.frozenTurns > 0) return [];

  const activeSet = new Set(state.ruleIds);
  const hasShortKnight = activeSet.has('R001');
  const hasSwapBishopKnight = activeSet.has('R002');
  const hasEnPassantNoLimits = activeSet.has('R003');
  const hasRookAsBishop = activeSet.has('R004');
  const hasSwitchRows = activeSet.has('R005');
  const hasDoublePawns = activeSet.has('R006');
  const hasQueenHorse = activeSet.has('R007');
  const hasOppositeCastle = activeSet.has('R008');
  const hasKingOfQueens = activeSet.has('R009');
  const hasUndoPawn = activeSet.has('R011');
  const hasImRookified = activeSet.has('R012');
  const hasNoQueen = activeSet.has('R014');
  const hasQuadRooks = activeSet.has('R015');

  const [r, c] = idxToCoord(from);
  const moveMap = new Map<string, LegalMove>();
  const dirForward = piece.color === 'w' ? -1 : 1;
  const promoRow = piece.color === 'w' ? 0 : 7;

  const pushMoveOrPromo = (to: number, isCapture: boolean, triggered: string[], extras?: Partial<LegalMove>) => {
    const [tr, tc] = idxToCoord(to);
    const finalTriggers = [...triggered];
    if (hasNoQueen && (c === 3 || tc === 3)) {
      finalTriggers.push('R014');
    }
    if (piece.type === 'P' && tr === promoRow) {
      for (const promo of ['Q', 'R', 'B', 'N'] as PieceType[]) {
        addMoveCandidate(moveMap, from, to, isCapture, finalTriggers, { ...extras, promotion: promo });
      }
    } else {
      addMoveCandidate(moveMap, from, to, isCapture, finalTriggers, extras);
    }
  };

  // --- PAWN ---
  if (piece.type === 'P') {
    const setupRuleTriggers: string[] = [];
    if (hasDoublePawns) setupRuleTriggers.push('R006');
    if (hasSwitchRows) setupRuleTriggers.push('R005');

    const r1 = r + dirForward;
    if (inBounds(r1, c)) {
      const t1 = coordToIdx(r1, c);
      if (!state.board[t1]) {
        pushMoveOrPromo(t1, false, setupRuleTriggers);
        const startPawnRows = hasSwitchRows
          ? piece.color === 'w'
            ? hasDoublePawns ? [7, 5] : [7]
            : hasDoublePawns ? [0, 2] : [0]
          : piece.color === 'w'
          ? hasDoublePawns ? [6, 5] : [6]
          : hasDoublePawns ? [1, 2] : [1];
        const r2 = r + dirForward * 2;
        if (startPawnRows.includes(r) && !piece.moved && inBounds(r2, c)) {
          const t2 = coordToIdx(r2, c);
          if (!state.board[t2]) {
            pushMoveOrPromo(t2, false, setupRuleTriggers);
          }
        }
      }
    }

    // R011: Undo My Pawn! (Pawns can move 1 square straight backwards)
    if (hasUndoPawn) {
      const rBack = r - dirForward;
      if (inBounds(rBack, c)) {
        const tBack = coordToIdx(rBack, c);
        if (!state.board[tBack]) {
          pushMoveOrPromo(tBack, false, [...setupRuleTriggers, 'R011']);
        }
      }
    }

    for (const dc of [-1, 1]) {
      const cr = r + dirForward;
      const cc = c + dc;
      if (!inBounds(cr, cc)) continue;
      const ti = coordToIdx(cr, cc);
      const target = state.board[ti];
      if (target && target.color !== piece.color) {
        pushMoveOrPromo(ti, true, setupRuleTriggers);
      } else if (ti === state.enPassantTarget) {
        const epSq = coordToIdx(r, cc);
        pushMoveOrPromo(ti, true, setupRuleTriggers, { isEnPassant: true, epCaptureSquare: epSq });
      } else if (hasEnPassantNoLimits && !target) {
        // R003: En passant everywhere against any horizontally adjacent enemy pawn
        const adjSq = coordToIdx(r, cc);
        const adjPiece = state.board[adjSq];
        if (adjPiece && adjPiece.type === 'P' && adjPiece.color !== piece.color) {
          pushMoveOrPromo(ti, true, [...setupRuleTriggers, 'R003'], {
            isEnPassant: true,
            epCaptureSquare: adjSq,
          });
        }
      }
    }
  }

  // Helper for Knight leaps (honoring R001 Short Knight)
  const addKnightMoves = (baseTriggers: string[]) => {
    const deltas = getKnightDeltasForColor(piece.color, hasShortKnight);
    for (const { dr, dc, isShortened } of deltas) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const ti = coordToIdx(nr, nc);
      const target = state.board[ti];
      if (!target || target.color !== piece.color) {
        const triggers = isShortened ? [...baseTriggers, 'R001'] : [...baseTriggers];
        addMoveCandidate(moveMap, from, ti, Boolean(target), triggers);
      }
    }
  };

  // Helper for sliding rays
  const addSlideMoves = (dirs: number[][], baseTriggers: string[]) => {
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const ti = coordToIdx(nr, nc);
        const target = state.board[ti];
        if (!target) {
          addMoveCandidate(moveMap, from, ti, false, baseTriggers);
        } else {
          if (target.color !== piece.color) {
            addMoveCandidate(moveMap, from, ti, true, baseTriggers);
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  };

  // --- KNIGHT ---
  if (piece.type === 'N') {
    const triggers: string[] = [];
    if (hasSwitchRows) triggers.push('R005');
    if (hasSwapBishopKnight) {
      addSlideMoves(DIAG_DIRS, [...triggers, 'R002']);
    } else {
      addKnightMoves(triggers);
    }
  }

  // --- BISHOP ---
  if (piece.type === 'B') {
    const triggers: string[] = [];
    if (hasSwitchRows) triggers.push('R005');
    if (hasSwapBishopKnight) {
      addKnightMoves([...triggers, 'R002']);
    } else {
      addSlideMoves(DIAG_DIRS, triggers);
    }
  }

  // --- ROOK ---
  if (piece.type === 'R') {
    const triggers: string[] = [];
    if (hasSwitchRows) triggers.push('R005');
    if (hasImRookified) triggers.push('R012');
    if (hasQuadRooks) triggers.push('R015');
    if (hasRookAsBishop) {
      addSlideMoves(DIAG_DIRS, [...triggers, 'R004']);
    } else {
      addSlideMoves(ORTHO_DIRS, triggers);
    }
  }

  // --- QUEEN ---
  if (piece.type === 'Q') {
    const triggers: string[] = [];
    if (hasSwitchRows) triggers.push('R005');
    addSlideMoves(ALL_DIRS, triggers);
    if (hasQueenHorse) {
      // Queen Horse: option to move as a horse
      const deltas = getKnightDeltasForColor(piece.color, false);
      for (const { dr, dc } of deltas) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const ti = coordToIdx(nr, nc);
        const target = state.board[ti];
        if (!target || target.color !== piece.color) {
          addMoveCandidate(moveMap, from, ti, Boolean(target), [...triggers, 'R007']);
        }
      }
    }
  }

  // --- KING ---
  if (piece.type === 'K') {
    const triggers: string[] = [];
    if (hasSwitchRows) triggers.push('R005');
    if (hasNoQueen) triggers.push('R014');

    if (hasKingOfQueens) {
      for (const [dr, dc] of ALL_DIRS) {
        let nr = r + dr;
        let nc = c + dc;
        let dist = 1;
        while (inBounds(nr, nc)) {
          const ti = coordToIdx(nr, nc);
          const target = state.board[ti];
          const stepTriggers = dist > 1 ? [...triggers, 'R009'] : triggers;
          if (!target) {
            addMoveCandidate(moveMap, from, ti, false, stepTriggers);
          } else {
            if (target.color !== piece.color) {
              addMoveCandidate(moveMap, from, ti, true, stepTriggers);
            }
            break;
          }
          nr += dr;
          nc += dc;
          dist++;
        }
      }
    } else {
      for (const [dr, dc] of ALL_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const ti = coordToIdx(nr, nc);
        const target = state.board[ti];
        if (!target || target.color !== piece.color) {
          addMoveCandidate(moveMap, from, ti, Boolean(target), triggers);
        }
      }
    }

    if (includeCastles && !piece.moved) {
      const homeRow = hasSwitchRows ? (piece.color === 'w' ? 6 : 1) : (piece.color === 'w' ? 7 : 0);
      const enemy = piece.color === 'w' ? 'b' : 'w';

      // Standard Castle
      if (r === homeRow && c === 4) {
        const kRight = piece.color === 'w' ? 'K' : 'k';
        const qRight = piece.color === 'w' ? 'Q' : 'q';
        if (state.castlingRights.includes(kRight)) {
          const rRook = state.board[coordToIdx(homeRow, 7)];
          if (
            rRook && rRook.type === 'R' && rRook.color === piece.color && !rRook.moved &&
            !state.board[coordToIdx(homeRow, 5)] && !state.board[coordToIdx(homeRow, 6)]
          ) {
            if (
              !isSquareAttacked(state, coordToIdx(homeRow, 4), enemy) &&
              !isSquareAttacked(state, coordToIdx(homeRow, 5), enemy) &&
              !isSquareAttacked(state, coordToIdx(homeRow, 6), enemy)
            ) {
              addMoveCandidate(moveMap, from, coordToIdx(homeRow, 6), false, triggers, { isCastle: 'K' });
            }
          }
        }
        if (state.castlingRights.includes(qRight)) {
          const lRook = state.board[coordToIdx(homeRow, 0)];
          if (
            lRook && lRook.type === 'R' && lRook.color === piece.color && !lRook.moved &&
            !state.board[coordToIdx(homeRow, 1)] && !state.board[coordToIdx(homeRow, 2)] && !state.board[coordToIdx(homeRow, 3)]
          ) {
            if (
              !isSquareAttacked(state, coordToIdx(homeRow, 4), enemy) &&
              !isSquareAttacked(state, coordToIdx(homeRow, 3), enemy) &&
              !isSquareAttacked(state, coordToIdx(homeRow, 2), enemy)
            ) {
              addMoveCandidate(moveMap, from, coordToIdx(homeRow, 2), false, triggers, { isCastle: 'Q' });
            }
          }
        }
      }

      // R008: Opposite Castle (castle your King with the opponent's Rook!)
      if (hasOppositeCastle) {
        const enemyHomeRow = hasSwitchRows ? (piece.color === 'w' ? 1 : 6) : (piece.color === 'w' ? 0 : 7);
        const kingSideRookIdx = coordToIdx(enemyHomeRow, 7);
        const queenSideRookIdx = coordToIdx(enemyHomeRow, 0);

        const kOppRook = state.board[kingSideRookIdx];
        if (kOppRook && kOppRook.type === 'R' && kOppRook.color === enemy) {
          const kingDest = coordToIdx(enemyHomeRow, 6);
          const rookDest = coordToIdx(enemyHomeRow, 5);
          if (!state.board[kingDest] && !state.board[rookDest]) {
            addMoveCandidate(moveMap, from, kingDest, false, [...triggers, 'R008'], {
              isOppositeCastle: { rookFrom: kingSideRookIdx, rookTo: rookDest },
            });
          }
        }

        const qOppRook = state.board[queenSideRookIdx];
        if (qOppRook && qOppRook.type === 'R' && qOppRook.color === enemy) {
          const kingDest = coordToIdx(enemyHomeRow, 2);
          const rookDest = coordToIdx(enemyHomeRow, 3);
          if (!state.board[kingDest] && !state.board[rookDest]) {
            addMoveCandidate(moveMap, from, kingDest, false, [...triggers, 'R008'], {
              isOppositeCastle: { rookFrom: queenSideRookIdx, rookTo: rookDest },
            });
          }
        }
      }
    }
  }

  return Array.from(moveMap.values());
}

export function isSquareAttacked(
  state: MatchGameState,
  targetIdx: number,
  byColor: Color,
  ignorePieceAtIdx: number = -1
): boolean {
  for (let i = 0; i < 64; i++) {
    if (i === ignorePieceAtIdx) continue;
    const p = state.board[i];
    // Pieces with cursedTurns > 0 (e.g. Opposite Castle stunned Rook) do not count as giving check
    if (!p || p.color !== byColor || p.cursedTurns > 0) continue;
    const moves = getPseudoMovesForSquare(state, i, false);
    for (const m of moves) {
      if (m.to === targetIdx) {
        if (p.type === 'P' && !m.isCapture) continue;
        return true;
      }
    }
  }
  return false;
}

export function findKingIdx(board: (Piece | null)[], color: Color): number {
  return board.findIndex((p) => p && p.color === color && p.type === 'K');
}

export function getLegalMovesForSquare(state: MatchGameState, from: number): LegalMove[] {
  const piece = state.board[from];
  if (!piece || piece.color !== state.turn) return [];

  const pseudo = getPseudoMovesForSquare(state, from, true);
  const legal: LegalMove[] = [];

  for (const m of pseudo) {
    const targetPiece = state.board[m.to];
    if (targetPiece && targetPiece.type === 'K' && targetPiece.color !== piece.color) {
      legal.push(m);
      continue;
    }

    const simBoard = cloneBoard(state.board);
    simBoard[m.to] = {
      ...piece,
      type: m.promotion || piece.type,
      moved: true,
    };
    simBoard[m.from] = null;

    if (m.isEnPassant) {
      const capSq = m.epCaptureSquare !== undefined
        ? m.epCaptureSquare
        : coordToIdx(piece.color === 'w' ? idxToCoord(m.to)[0] + 1 : idxToCoord(m.to)[0] - 1, idxToCoord(m.to)[1]);
      simBoard[capSq] = null;
    }

    if (m.isCastle) {
      const [hr] = idxToCoord(m.from);
      if (m.isCastle === 'K') {
        simBoard[coordToIdx(hr, 5)] = simBoard[coordToIdx(hr, 7)];
        simBoard[coordToIdx(hr, 7)] = null;
      } else {
        simBoard[coordToIdx(hr, 3)] = simBoard[coordToIdx(hr, 0)];
        simBoard[coordToIdx(hr, 0)] = null;
      }
    }

    let ignoredRookIdx = -1;
    if (m.isOppositeCastle) {
      const { rookFrom, rookTo } = m.isOppositeCastle;
      const oppRook = simBoard[rookFrom];
      if (oppRook) {
        simBoard[rookTo] = { ...oppRook, moved: true, cursedTurns: 1 };
        simBoard[rookFrom] = null;
        ignoredRookIdx = rookTo;
      }
    }

    if (state.ruleIds.includes('R013')) {
      applyPawnStopOnBoard(simBoard);
    }

    const myKingIdx = findKingIdx(simBoard, piece.color);
    if (myKingIdx === -1) continue;

    const simState: MatchGameState = { ...state, board: simBoard };
    const enemy: Color = piece.color === 'w' ? 'b' : 'w';
    // During Opposite Castle, that enemy Rook explicitly does not count as check
    if (!isSquareAttacked(simState, myKingIdx, enemy, ignoredRookIdx)) {
      legal.push(m);
    }
  }

  return legal;
}

function applyPawnStopOnBoard(board: (Piece | null)[]): boolean {
  let triggered = false;
  for (let r = 1; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const wIdx = coordToIdx(r, c);
      const bIdx = coordToIdx(r - 1, c);
      const wp = board[wIdx];
      const bp = board[bIdx];
      if (wp && wp.type === 'P' && wp.color === 'w' && bp && bp.type === 'P' && bp.color === 'b') {
        board[wIdx] = null;
        board[bIdx] = null;
        triggered = true;
      }
    }
  }
  return triggered;
}

export function getAllLegalMoves(state: MatchGameState, color: Color): LegalMove[] {
  const tempState = { ...state, turn: color };
  const all: LegalMove[] = [];
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (p && p.color === color) {
      all.push(...getLegalMovesForSquare(tempState, i));
    }
  }
  return all;
}

export function applyMove(
  state: MatchGameState,
  move: LegalMove
): {
  nextState: MatchGameState;
  newlyDiscovered: ChessRule[];
  notation: string;
  eventSummary: string;
} {
  const board = cloneBoard(state.board);
  const movingColor = state.turn;
  const enemyColor: Color = movingColor === 'w' ? 'b' : 'w';
  const piece = board[move.from]!;
  const origType = piece.type;
  const captured = board[move.to];
  const wasEnemyCapture = Boolean(captured && captured.color !== movingColor) || Boolean(move.isEnPassant);

  let castlingRights = state.castlingRights;
  let enPassantTarget = -1;
  const triggeredIds = new Set<string>(move.triggeredRuleIds);
  const eventNotes: string[] = [];

  board[move.to] = {
    ...piece,
    type: move.promotion || piece.type,
    moved: true,
  };
  board[move.from] = null;

  if (move.isEnPassant) {
    const capSq = move.epCaptureSquare !== undefined
      ? move.epCaptureSquare
      : coordToIdx(movingColor === 'w' ? idxToCoord(move.to)[0] + 1 : idxToCoord(move.to)[0] - 1, idxToCoord(move.to)[1]);
    board[capSq] = null;
    if (move.triggeredRuleIds.includes('R003')) {
      eventNotes.push('En passeunt/No limits captured outside the standard spot!');
    }
  }

  if (move.isCastle) {
    const [hr] = idxToCoord(move.from);
    if (move.isCastle === 'K') {
      const rook = board[coordToIdx(hr, 7)];
      if (rook) {
        board[coordToIdx(hr, 5)] = { ...rook, moved: true };
        board[coordToIdx(hr, 7)] = null;
      }
    } else {
      const rook = board[coordToIdx(hr, 0)];
      if (rook) {
        board[coordToIdx(hr, 3)] = { ...rook, moved: true };
        board[coordToIdx(hr, 0)] = null;
      }
    }
  }

  if (move.isOppositeCastle) {
    const { rookFrom, rookTo } = move.isOppositeCastle;
    const oppRook = board[rookFrom];
    if (oppRook) {
      board[rookTo] = { ...oppRook, moved: true, cursedTurns: 1 };
      board[rookFrom] = null;
      eventNotes.push("Opposite Castle! Castled with opponent's Rook.");
    }
  }

  // Standard en-passant target on 2-square pawn push
  const [fr, fc] = idxToCoord(move.from);
  const [tr, tc] = idxToCoord(move.to);
  if (piece.type === 'P' && Math.abs(tr - fr) === 2) {
    enPassantTarget = coordToIdx((fr + tr) / 2, tc);
  }

  // R014: Trigger No Queen?... when interacting with the empty Queen square or d-file
  if (state.ruleIds.includes('R014') && (fc === 3 || tc === 3)) {
    triggeredIds.add('R014');
  }

  // R013: Pawn Stop — when 2 pawns face each other nose-to-nose, delete both
  if (state.ruleIds.includes('R013') && applyPawnStopOnBoard(board)) {
    triggeredIds.add('R013');
    eventNotes.push('Pawn Stop! Facing pawns deleted each other.');
    if (!board[move.to]) {
      enPassantTarget = -1;
    }
  }

  // Clear cursedTurns on opponent pieces that had a 1-turn check immunity from Opposite Castle
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.color === movingColor && p.cursedTurns > 0) {
      p.cursedTurns = Math.max(0, p.cursedTurns - 1);
    }
  }

  const hasSwitchRows = state.ruleIds.includes('R005');
  if (piece.type === 'K') {
    castlingRights = movingColor === 'w' ? castlingRights.replace(/[KQ]/g, '') : castlingRights.replace(/[kq]/g, '');
  }
  const wKRookSq = hasSwitchRows ? 55 : 63;
  const wQRookSq = hasSwitchRows ? 48 : 56;
  const bKRookSq = hasSwitchRows ? 15 : 7;
  const bQRookSq = hasSwitchRows ? 8 : 0;
  if (move.from === wKRookSq || move.to === wKRookSq) castlingRights = castlingRights.replace('K', '');
  if (move.from === wQRookSq || move.to === wQRookSq) castlingRights = castlingRights.replace('Q', '');
  if (move.from === bKRookSq || move.to === bKRookSq) castlingRights = castlingRights.replace('k', '');
  if (move.from === bQRookSq || move.to === bQRookSq) castlingRights = castlingRights.replace('q', '');

  // Check if Reverse Checkmate (R010) is in play before finalizing win condition
  const hasReverseCheckmate = state.ruleIds.includes('R010');

  // Record newly discovered rules (excluding R010 unless checkmate actually occurs below)
  const newlyDiscovered: ChessRule[] = [];
  const nextDiscovered = [...state.discoveredRules];
  for (const rId of triggeredIds) {
    if (rId === 'R010') continue;
    if (!nextDiscovered.includes(rId)) {
      nextDiscovered.push(rId);
      if (RULES_BY_ID[rId]) newlyDiscovered.push(RULES_BY_ID[rId]);
    }
  }

  const piecePrefix = origType === 'P' ? '' : origType;
  const captureSym = wasEnemyCapture ? 'x' : '';
  const promoSuffix = move.promotion ? `=${move.promotion}` : '';
  const notation = move.isOppositeCastle
    ? 'O-O*'
    : move.isCastle
    ? move.isCastle === 'K'
      ? 'O-O'
      : 'O-O-O'
    : `${piecePrefix}${idxToAlgebraic(move.from)}${captureSym}${idxToAlgebraic(move.to)}${promoSuffix}`;

  const nextStateBase: MatchGameState = {
    ...state,
    board,
    turn: enemyColor,
    moveNumber: state.moveNumber + 1,
    castlingRights,
    enPassantTarget,
    discoveredRules: nextDiscovered,
    ruleState: {
      ...state.ruleState,
    },
    lastFrom: move.from,
    lastTo: move.to,
    lastEvent:
      eventNotes.length > 0
        ? eventNotes[0]
        : newlyDiscovered.length > 0
        ? `Rule Discovered: ${newlyDiscovered[0].title}!`
        : `${movingColor === 'w' ? 'White' : 'Black'} played ${notation}`,
  };

  // Evaluate victory / checkmate / reverse checkmate / stalemate
  const wKing = findKingIdx(board, 'w');
  const bKing = findKingIdx(board, 'b');

  if (wKing === -1) {
    nextStateBase.status = 'finished';
    nextStateBase.winner = 'b';
    nextStateBase.winReason = 'White King was captured!';
  } else if (bKing === -1) {
    nextStateBase.status = 'finished';
    nextStateBase.winner = 'w';
    nextStateBase.winReason = 'Black King was captured!';
  } else {
    const oppMoves = getAllLegalMoves(nextStateBase, enemyColor);
    if (oppMoves.length === 0) {
      const oppKing = findKingIdx(board, enemyColor);
      const inCheck = isSquareAttacked(nextStateBase, oppKing, movingColor);
      nextStateBase.status = 'finished';
      if (inCheck) {
        if (hasReverseCheckmate) {
          // R010: Reverse Checkmate! The checkmated player wins!
          nextStateBase.winner = enemyColor;
          nextStateBase.winReason = 'Reverse Checkmate! Being checkmated won the match!';
          nextStateBase.lastEvent = `HALLUCINATION TRIGGERED: Reverse Checkmate! ${enemyColor === 'w' ? 'White' : 'Black'} wins by getting checkmated!`;
          if (!nextDiscovered.includes('R010')) {
            nextDiscovered.push('R010');
            if (RULES_BY_ID['R010']) newlyDiscovered.push(RULES_BY_ID['R010']);
          }
          triggeredIds.add('R010');
        } else {
          nextStateBase.winner = movingColor;
          nextStateBase.winReason = 'Checkmate!';
        }
      } else {
        nextStateBase.winner = 'draw';
        nextStateBase.winReason = 'Stalemate!';
      }
    }
  }

  return {
    nextState: nextStateBase,
    newlyDiscovered,
    notation: nextStateBase.status === 'finished' && nextStateBase.winReason.includes('Checkmate') ? `${notation}#` : notation,
    eventSummary: nextStateBase.lastEvent,
  };
}

const PIECE_VALUE: Record<PieceType, number> = {
  P: 100,
  N: 320,
  B: 330,
  R: 500,
  Q: 900,
  K: 10000,
};

export function pickBotMove(state: MatchGameState): LegalMove | null {
  const moves = getAllLegalMoves(state, state.turn);
  if (moves.length === 0) return null;

  let bestScore = -Infinity;
  let bestMoves: LegalMove[] = [];

  for (const m of moves) {
    let score = Math.random() * 14;
    const target = state.board[m.to];
    const mover = state.board[m.from]!;

    if (target && target.color !== state.turn) {
      score += PIECE_VALUE[target.type] * 1.2 - PIECE_VALUE[mover.type] * 0.1;
    }

    if (m.promotion === 'Q') score += 800;
    const [tr, tc] = idxToCoord(m.to);
    if (tr >= 2 && tr <= 5 && tc >= 2 && tc <= 5) score += 20;
    if (m.triggeredRuleIds.length > 0) score += 16;
    if (mover.type === 'P' && m.triggeredRuleIds.includes('R011') && state.discoveredRules.includes('R011')) {
      score -= 18;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [m];
    } else if (Math.abs(score - bestScore) < 5) {
      bestMoves.push(m);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
