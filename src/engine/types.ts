export type PieceType = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K';
export type Color = 'w' | 'b';

export interface Piece {
  type: PieceType;
  color: Color;
  moved: boolean;
  frozenTurns: number;
  cursedTurns: number;
}

export type RuleCategory = 'Basic' | 'Weird' | 'Cursed' | 'Hallucination';
export type RuleKind = 'movement' | 'setup' | 'trigger';

export interface ChessRule {
  id: string;
  number: number;
  title: string;
  description: string;
  category: RuleCategory;
  kind: RuleKind;
  rare?: boolean;
}

export interface LegalMove {
  from: number;
  to: number;
  isCapture: boolean;
  isCastle?: 'K' | 'Q';
  isOppositeCastle?: {
    rookFrom: number;
    rookTo: number;
  };
  isEnPassant?: boolean;
  epCaptureSquare?: number;
  promotion?: PieceType;
  triggeredRuleIds: string[];
}

export interface MatchGameState {
  board: (Piece | null)[];
  turn: Color;
  moveNumber: number;
  castlingRights: string;
  enPassantTarget: number;
  ruleIds: string[];
  discoveredRules: string[];
  ruleState: Record<string, number | string>;
  status: 'waiting' | 'active' | 'finished';
  winner: 'w' | 'b' | 'draw' | 'none';
  winReason: string;
  lastFrom: number;
  lastTo: number;
  lastEvent: string;
}

export interface MoveRecord {
  moveId: string;
  moveNumber: number;
  color: Color;
  notation: string;
  from: number;
  to: number;
  triggeredRuleIds: string[];
  eventSummary: string;
}

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export interface ReviewedMove {
  moveIndex: number;
  moveNumber: number;
  color: Color;
  notation: string;
  from: number;
  to: number;
  classification: MoveClassification;
  evalBefore: number;
  evalAfter: number;
  cpLoss: number;
  bestMoveNotation: string;
  triggeredRuleIds: string[];
  comment: string;
}

export interface PlayerReviewStats {
  accuracy: number;
  estimatedElo: number;
  counts: Record<MoveClassification, number>;
}

export interface GameReviewReport {
  snapshots: MatchGameState[];
  evalTimeline: number[];
  reviewedMoves: ReviewedMove[];
  white: PlayerReviewStats;
  black: PlayerReviewStats;
  winner: 'w' | 'b' | 'draw' | 'none';
  winReason: string;
}

