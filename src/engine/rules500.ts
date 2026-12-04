import { ChessRule } from './types';

export const ALL_RULES: ChessRule[] = [
  {
    id: 'R001',
    number: 1,
    title: 'Short Knight',
    description: 'Knights move 1 space less forward.',
    category: 'Basic',
    kind: 'movement',
  },
  {
    id: 'R002',
    number: 2,
    title: 'Bishop... Or horse?',
    description: 'The Bishop and Horse (Knight) moves have been swapped.',
    category: 'Basic',
    kind: 'movement',
  },
  {
    id: 'R003',
    number: 3,
    title: 'En passeunt/No limits',
    description: 'Pawns can perform en passant captures everywhere on the board, not only in the standard spot.',
    category: 'Basic',
    kind: 'movement',
  },
  {
    id: 'R004',
    number: 4,
    title: 'Rook... Bishop?',
    description: 'Rooks use Bishop diagonal moves instead of Rook orthogonal moves.',
    category: 'Basic',
    kind: 'movement',
  },
  {
    id: 'R005',
    number: 5,
    title: 'Switch pawn row and king row.',
    description: 'The back rank (King row) and the Pawn row start swapped at the beginning of the match.',
    category: 'Weird',
    kind: 'setup',
  },
  {
    id: 'R006',
    number: 6,
    title: 'Double the pawns!',
    description: 'Each side begins with 2 rows of Pawns instead of 1.',
    category: 'Weird',
    kind: 'setup',
  },
  {
    id: 'R007',
    number: 7,
    title: 'Queen Horse',
    description: 'Queens have the option to move as a Horse (Knight) in addition to their normal moves.',
    category: 'Weird',
    kind: 'movement',
  },
  {
    id: 'R008',
    number: 8,
    title: 'Opposite Castle',
    description: "You can castle your King with the opponent's Rook. That Rook does not count as a check during that move.",
    category: 'Cursed',
    kind: 'movement',
  },
  {
    id: 'R009',
    number: 9,
    title: 'King of Queens',
    description: 'Kings can move anywhere a Queen can move.',
    category: 'Cursed',
    kind: 'movement',
  },
  {
    id: 'R010',
    number: 10,
    title: 'Reverse Checkmate',
    description: 'You win the game by getting checkmated. Remains completely hidden until checkmate happens.',
    category: 'Hallucination',
    kind: 'trigger',
    rare: true,
  },
  {
    id: 'R011',
    number: 11,
    title: 'Undo My Pawn!',
    description: 'Pawns can go backwards now!',
    category: 'Basic',
    kind: 'movement',
  },
  {
    id: 'R012',
    number: 12,
    title: 'Im Rookified!',
    description: 'Queen gets changed to a rook.',
    category: 'Weird',
    kind: 'setup',
  },
  {
    id: 'R013',
    number: 13,
    title: 'Pawn Stop',
    description: 'When 2 pawns face each other (in front of each other stuck cannot move), they will delete themselves.',
    category: 'Weird',
    kind: 'trigger',
  },
  {
    id: 'R014',
    number: 14,
    title: 'No Queen?...',
    description: 'Queen gets removed.',
    category: 'Cursed',
    kind: 'setup',
  },
  {
    id: 'R015',
    number: 15,
    title: 'Quadruple Rooks',
    description: 'You get 2 additional rooks on the pawn rank.',
    category: 'Cursed',
    kind: 'setup',
  },
];

export const RULES_BY_ID: Record<string, ChessRule> = Object.fromEntries(
  ALL_RULES.map((r) => [r.id, r])
);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Draws exactly 5 active rules for a match.
 * - Reverse Checkmate (R010) is rare (~15% chance per match).
 * - R005 (Switch pawn row and king row) and R009 (King of Queens) never appear together
 *   to prevent instant Turn-1 losses.
 * - R012 (Im Rookified!) and R014 (No Queen?...) never appear together, and R007 (Queen Horse)
 *   avoids R012/R014 so every drawn rule can be used from Turn 1.
 */
export function selectMatchRules(seed: number): string[] {
  const rand = mulberry32(seed);
  const common = shuffle(
    ALL_RULES.filter((r) => !r.rare),
    rand
  );
  const rare = ALL_RULES.filter((r) => r.rare);

  const includeRare = rare.length > 0 && rand() < 0.15;
  const targetCommonCount = includeRare ? 4 : 5;
  const pickedCommon: typeof ALL_RULES = [];

  for (const rule of common) {
    if (pickedCommon.length >= targetCommonCount) break;
    const pickedIds = new Set(pickedCommon.map((r) => r.id));

    if (rule.id === 'R009' && pickedIds.has('R005')) continue;
    if (rule.id === 'R005' && pickedIds.has('R009')) continue;

    if (rule.id === 'R014' && pickedIds.has('R012')) continue;
    if (rule.id === 'R012' && pickedIds.has('R014')) continue;

    if (rule.id === 'R007' && (pickedIds.has('R012') || pickedIds.has('R014'))) continue;
    if ((rule.id === 'R012' || rule.id === 'R014') && pickedIds.has('R007')) continue;

    pickedCommon.push(rule);
  }

  const finalSelection = includeRare ? [...pickedCommon, rare[0]] : pickedCommon;
  return shuffle(finalSelection, rand).map((r) => r.id);
}
