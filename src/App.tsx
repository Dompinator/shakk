import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Flag,
  LogOut,
  RotateCcw,
  Shuffle,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BoardTheme, ChessBoard } from './components/ChessBoard';
import { ChessPieceSvg } from './components/ChessPieceSvg';
import { CodexModal } from './components/CodexModal';
import { EvalBar } from './components/EvalBar';
import { GameReviewModal } from './components/GameReviewModal';
import { OnlineLobbyPanel } from './components/OnlineLobbyPanel';
import { RulePageModal } from './components/RulePageModal';
import { RulebookDock } from './components/RulebookDock';
import {
  applyMove,
  createInitialGameState,
  getLegalMovesForSquare,
  getStartingPieceCounts,
  pickBotMove,
} from './engine/chessEngine';
import { CLASSIFICATION_META, generateGameReview } from './engine/gameReview';
import { RULES_BY_ID } from './engine/rules500';
import { soundFX } from './engine/sound';
import {
  Color,
  GameReviewReport,
  LegalMove,
  MatchGameState,
  MoveRecord,
  PieceType,
} from './engine/types';
import { auth } from './firebase/config';
import {
  OnlineMatchDoc,
  cancelWaitingMatch,
  ensureUserProfile,
  getDisplayAlias,
  isDompinatorUser,
  joinOnlineMatch,
  matchDocToGameState,
  resignOnlineMatch,
  saveDiscoveredCodexRules,
  signInWithGoogle,
  signOutUser,
  subscribeToMatch,
  subscribeToMatchMoves,
  submitOnlineMove,
} from './firebase/matchService';

type PlayMode = 'bot' | 'local' | 'online';
type NavTab = 'play' | 'lobbies';

const CODEX_STORAGE_KEY = 'cursed_chess_codex_v2';
const PIECE_VALUES: Record<PieceType, number> = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };

function loadLocalCodex(): string[] {
  try {
    const raw = window.localStorage.getItem(CODEX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function computeCapturedSummary(board: MatchGameState['board'], ruleIds: string[]) {
  const startCounts = getStartingPieceCounts(ruleIds);
  const current: Record<Color, Record<PieceType, number>> = {
    w: { P: 0, N: 0, B: 0, R: 0, Q: 0, K: 0 },
    b: { P: 0, N: 0, B: 0, R: 0, Q: 0, K: 0 },
  };

  for (const p of board) {
    if (p) current[p.color][p.type]++;
  }

  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];
  let wMat = 0;
  let bMat = 0;

  for (const t of ['Q', 'R', 'B', 'N', 'P'] as PieceType[]) {
    wMat += current.w[t] * PIECE_VALUES[t];
    bMat += current.b[t] * PIECE_VALUES[t];
    const lostBlack = Math.max(0, startCounts.b[t] - current.b[t]);
    const lostWhite = Math.max(0, startCounts.w[t] - current.w[t]);
    for (let i = 0; i < lostBlack; i++) capturedByWhite.push(t);
    for (let i = 0; i < lostWhite; i++) capturedByBlack.push(t);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    wAdv: wMat - bMat,
    bAdv: bMat - wMat,
  };
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [navTab, setNavTab] = useState<NavTab>('play');
  const [codexOpen, setCodexOpen] = useState(false);
  const [discoveredCodexIds, setDiscoveredCodexIds] = useState<string[]>(() => loadLocalCodex());
  const [playMode, setPlayMode] = useState<PlayMode>('bot');
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('green');
  const [flipped, setFlipped] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Local / Bot State
  const [localSeed, setLocalSeed] = useState<number>(() => Math.floor(Math.random() * 2147483640) + 1);
  const [localState, setLocalState] = useState<MatchGameState>(() => createInitialGameState(localSeed));
  const [localMoves, setLocalMoves] = useState<MoveRecord[]>([]);

  // Online Multiplayer State
  const [activeMatchId, setActiveMatchId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('game');
    return code ? code.trim().toUpperCase() : null;
  });
  const [onlineMatch, setOnlineMatch] = useState<OnlineMatchDoc | null>(null);
  const [onlineMoves, setOnlineMoves] = useState<MoveRecord[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  // Board Selection & Illustrated Rulebook Page Popup State
  const [selectedSquare, setSelectedSquare] = useState<number | null>(null);
  const [hasNewDiscovery, setHasNewDiscovery] = useState(false);
  const [rulePageOpen, setRulePageOpen] = useState(false);
  const [activeRulePageId, setActiveRulePageId] = useState<string | null>(null);
  const [customPageList, setCustomPageList] = useState<string[] | null>(null);

  // Post-Game Review (Chess.com-style ELO, Brilliants, Blunders & Move Replay)
  const [gameReview, setGameReview] = useState<GameReviewReport | null>(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [pendingReviewPopup, setPendingReviewPopup] = useState(false);
  const [reviewPly, setReviewPly] = useState<number | null>(null);

  const prevDiscoveredCountRef = useRef<number>(0);
  const prevMatchKeyRef = useRef<string>('');
  const reviewedMatchKeyRef = useRef<string>('');

  const isDompinator = useMemo(() => isDompinatorUser(user), [user]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError('');
      if (nextUser) {
        const profile = await ensureUserProfile(nextUser);
        if (profile && Array.isArray(profile.discoveredRuleIds) && profile.discoveredRuleIds.length > 0) {
          setDiscoveredCodexIds((prev) => {
            const merged = Array.from(new Set([...prev, ...profile.discoveredRuleIds!]));
            try {
              window.localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
      }
    });
    return () => unsub();
  }, []);

  // Sync URL query param for shareable GitHub Pages links
  useEffect(() => {
    const url = new URL(window.location.href);
    if (playMode === 'online' && activeMatchId) {
      url.searchParams.set('game', activeMatchId);
    } else if (!activeMatchId) {
      url.searchParams.delete('game');
    }
    window.history.replaceState({}, '', url.toString());
  }, [playMode, activeMatchId]);

  useEffect(() => {
    if (activeMatchId) {
      setPlayMode('online');
      setNavTab('play');
    }
  }, [activeMatchId]);

  useEffect(() => {
    if (playMode !== 'online' || !activeMatchId || !user) {
      setOnlineMatch(null);
      setOnlineMoves([]);
      return;
    }

    const unsubMatch = subscribeToMatch(activeMatchId, (docData) => {
      setOnlineMatch(docData);
      if (docData && docData.blackUid === user.uid && docData.whiteUid !== user.uid) {
        setFlipped(true);
      }
    });
    const unsubMoves = subscribeToMatchMoves(activeMatchId, setOnlineMoves);
    return () => {
      unsubMatch();
      unsubMoves();
    };
  }, [playMode, activeMatchId, user]);

  useEffect(() => {
    if (
      playMode === 'online' &&
      activeMatchId &&
      user &&
      onlineMatch &&
      onlineMatch.status === 'waiting' &&
      onlineMatch.whiteUid !== user.uid &&
      onlineMatch.blackUid !== user.uid
    ) {
      joinOnlineMatch(activeMatchId, user).catch(() => {});
    }
  }, [playMode, activeMatchId, user, onlineMatch]);

  const activeGameState: MatchGameState = useMemo(() => {
    if (playMode === 'online' && onlineMatch) {
      return matchDocToGameState(onlineMatch);
    }
    return localState;
  }, [playMode, onlineMatch, localState]);

  const activeMoves: MoveRecord[] = playMode === 'online' ? onlineMoves : localMoves;

  // Detect newly discovered rules (for BOTH players!) and instantly pop up the Rulebook Page!
  useEffect(() => {
    const matchKey = playMode === 'online' ? `online_${activeMatchId}` : `local_${localSeed}`;
    const discovered = activeGameState.discoveredRules;
    const count = discovered.length;

    if (prevMatchKeyRef.current !== matchKey) {
      prevMatchKeyRef.current = matchKey;
      prevDiscoveredCountRef.current = count;
      return;
    }

    if (count > prevDiscoveredCountRef.current) {
      const latestId = discovered[count - 1];
      const latestRule = RULES_BY_ID[latestId];
      if (latestRule) {
        soundFX.playRuleDiscovery(latestRule.category);
        setHasNewDiscovery(true);
        setCustomPageList(null);
        setActiveRulePageId(latestId);
        setRulePageOpen(true);
      }
      setDiscoveredCodexIds((prev) => {
        const nextSet = new Set([...prev, ...discovered]);
        if (nextSet.size === prev.length) return prev;
        const merged = Array.from(nextSet);
        try {
          window.localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify(merged));
        } catch {}
        if (user) {
          saveDiscoveredCodexRules(user, merged).catch(() => {});
        }
        return merged;
      });
    }
    prevDiscoveredCountRef.current = count;
  }, [activeGameState.discoveredRules, playMode, activeMatchId, localSeed, user]);

  // Compute Post-Game Review & trigger Chess.com-style score popup when match ends
  useEffect(() => {
    const matchKey = playMode === 'online' ? `online_${activeMatchId}_${onlineMatch?.seed ?? 0}` : `local_${localSeed}`;
    if (activeGameState.status !== 'finished') {
      if (reviewedMatchKeyRef.current !== '' && reviewedMatchKeyRef.current !== matchKey) {
        reviewedMatchKeyRef.current = '';
        setGameReview(null);
        setReviewPly(null);
        setReviewModalOpen(false);
      }
      return;
    }

    const finishedKey = `${matchKey}_${activeMoves.length}_${activeGameState.winner}`;
    if (reviewedMatchKeyRef.current === finishedKey) return;
    reviewedMatchKeyRef.current = finishedKey;

    const timer = window.setTimeout(() => {
      const report = generateGameReview(
        activeGameState.ruleIds,
        activeMoves,
        activeGameState.winner,
        activeGameState.winReason
      );
      setGameReview(report);
      setReviewPly(report.snapshots.length - 1);
      if (rulePageOpen) {
        setPendingReviewPopup(true);
      } else {
        setReviewModalOpen(true);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [
    activeGameState.status,
    activeGameState.ruleIds,
    activeGameState.winner,
    activeGameState.winReason,
    activeMoves,
    playMode,
    activeMatchId,
    onlineMatch?.seed,
    localSeed,
    rulePageOpen,
  ]);

  // If a final-move rule discovery popup was open, open Game Review right after it closes
  useEffect(() => {
    if (!rulePageOpen && pendingReviewPopup && gameReview) {
      setPendingReviewPopup(false);
      setReviewModalOpen(true);
    }
  }, [rulePageOpen, pendingReviewPopup, gameReview]);

  // Keyboard arrow navigation during post-game review
  const jumpToReviewPly = useCallback(
    (nextPly: number) => {
      if (!gameReview) return;
      const clamped = Math.max(0, Math.min(gameReview.snapshots.length - 1, nextPly));
      setReviewPly(clamped);
      if (clamped > 0) {
        const mv = gameReview.reviewedMoves[clamped - 1];
        if (mv?.notation.includes('x')) {
          soundFX.playCapture();
        } else {
          soundFX.playMove();
        }
      }
    },
    [gameReview]
  );

  useEffect(() => {
    if (!gameReview || reviewModalOpen || codexOpen || rulePageOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const current = reviewPly ?? gameReview.snapshots.length - 1;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        jumpToReviewPly(current - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        jumpToReviewPly(current + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        jumpToReviewPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        jumpToReviewPly(gameReview.snapshots.length - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameReview, reviewPly, reviewModalOpen, codexOpen, rulePageOpen, jumpToReviewPly]);

  const playerSide: Color | 'both' = useMemo(() => {
    if (playMode === 'local') return 'both';
    if (playMode === 'bot') return 'w';
    if (!onlineMatch || !user) return 'w';
    if (onlineMatch.whiteUid === user.uid) return 'w';
    if (onlineMatch.blackUid === user.uid) return 'b';
    return 'w';
  }, [playMode, onlineMatch, user]);

  const legalMovesForSelected = useMemo(() => {
    if (selectedSquare === null) return [];
    if (activeGameState.status !== 'active') return [];
    if (playerSide !== 'both' && playerSide !== activeGameState.turn) return [];
    const piece = activeGameState.board[selectedSquare];
    if (!piece || piece.color !== activeGameState.turn) return [];
    return getLegalMovesForSquare(activeGameState, selectedSquare);
  }, [selectedSquare, activeGameState, playerSide]);

  const handleSelectSquare = useCallback(
    (idx: number) => {
      const piece = activeGameState.board[idx];
      if (selectedSquare === idx) {
        setSelectedSquare(null);
        return;
      }
      if (
        piece &&
        piece.color === activeGameState.turn &&
        (playerSide === 'both' || playerSide === activeGameState.turn)
      ) {
        setSelectedSquare(idx);
      } else {
        setSelectedSquare(null);
      }
    },
    [activeGameState, selectedSquare, playerSide]
  );

  const handleExecuteMove = useCallback(
    async (move: LegalMove) => {
      setSelectedSquare(null);
      const { nextState, notation, eventSummary } = applyMove(activeGameState, move);

      if (nextState.status === 'finished') {
        soundFX.playGameEnd();
      } else if (move.isCapture) {
        soundFX.playCapture();
      } else {
        soundFX.playMove();
      }

      if (playMode === 'online' && activeMatchId && user && onlineMatch) {
        await submitOnlineMove(
          activeMatchId,
          user,
          onlineMatch.moveNumber,
          onlineMatch.turn,
          nextState,
          notation,
          move.from,
          move.to,
          move.triggeredRuleIds,
          eventSummary
        );
      } else {
        setLocalState(nextState);
        setLocalMoves((prev) => [
          ...prev,
          {
            moveId: `local_${activeGameState.moveNumber}`,
            moveNumber: activeGameState.moveNumber,
            color: activeGameState.turn,
            notation,
            from: move.from,
            to: move.to,
            triggeredRuleIds: move.triggeredRuleIds,
            eventSummary,
          },
        ]);
      }
    },
    [activeGameState, playMode, activeMatchId, user, onlineMatch]
  );

  useEffect(() => {
    if (playMode !== 'bot' || localState.status !== 'active' || localState.turn !== 'b') return;
    const timer = window.setTimeout(() => {
      const botMove = pickBotMove(localState);
      if (botMove) {
        handleExecuteMove(botMove);
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [playMode, localState, handleExecuteMove]);

  const startNewLocalGame = (mode: 'bot' | 'local') => {
    const newSeed = Math.floor(Math.random() * 2147483640) + 1;
    prevDiscoveredCountRef.current = 0;
    reviewedMatchKeyRef.current = '';
    setLocalSeed(newSeed);
    setLocalState(createInitialGameState(newSeed));
    setLocalMoves([]);
    setSelectedSquare(null);
    setHasNewDiscovery(false);
    setRulePageOpen(false);
    setActiveRulePageId(null);
    setGameReview(null);
    setReviewModalOpen(false);
    setPendingReviewPopup(false);
    setReviewPly(null);
    setFlipped(false);
    setPlayMode(mode);
    setActiveMatchId(null);
    setNavTab('play');
  };

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    soundFX.enabled = next;
    setSoundEnabled(next);
  };

  const handleCopyInviteLink = () => {
    if (!activeMatchId) return;
    const url = new URL(window.location.href);
    url.searchParams.set('game', activeMatchId);
    navigator.clipboard.writeText(url.toString());
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleResign = async () => {
    if (activeGameState.status !== 'active') return;
    if (playMode === 'online' && activeMatchId && onlineMatch && user) {
      const myColor: Color = onlineMatch.whiteUid === user.uid ? 'w' : 'b';
      const winnerColor: 'w' | 'b' = myColor === 'w' ? 'b' : 'w';
      await resignOnlineMatch(activeMatchId, winnerColor, getDisplayAlias(user));
    } else {
      const loser = playMode === 'bot' ? 'w' : activeGameState.turn;
      setLocalState((prev) => ({
        ...prev,
        status: 'finished',
        winner: loser === 'w' ? 'b' : 'w',
        winReason: `${loser === 'w' ? 'White' : 'Black'} resigned`,
        lastEvent: `${loser === 'w' ? 'White' : 'Black'} resigned the match.`,
      }));
    }
  };

  const effectiveReviewPly =
    gameReview && reviewPly !== null ? Math.min(reviewPly, gameReview.snapshots.length - 1) : null;

  const displayedGameState: MatchGameState =
    gameReview && effectiveReviewPly !== null
      ? gameReview.snapshots[effectiveReviewPly] || activeGameState
      : activeGameState;

  const activeReviewedMove =
    gameReview && effectiveReviewPly !== null && effectiveReviewPly > 0
      ? gameReview.reviewedMoves[effectiveReviewPly - 1] || null
      : null;

  const captured = useMemo(
    () => computeCapturedSummary(displayedGameState.board, displayedGameState.ruleIds),
    [displayedGameState.board, displayedGameState.ruleIds]
  );

  const topColor: Color = flipped ? 'w' : 'b';
  const bottomColor: Color = flipped ? 'b' : 'w';

  const getPlayerLabel = (c: Color) => {
    if (playMode === 'online' && onlineMatch) {
      const name = c === 'w' ? onlineMatch.whiteName : onlineMatch.blackName;
      return name || 'Waiting for player...';
    }
    if (playMode === 'bot') {
      return c === 'w' ? (user ? getDisplayAlias(user) : 'You') : 'Shakk Bot';
    }
    return c === 'w' ? 'Player 1 (White)' : 'Player 2 (Black)';
  };

  const pairedMoves = useMemo(() => {
    const pairs: Array<{
      num: number;
      white?: MoveRecord & { plyIndex: number };
      black?: MoveRecord & { plyIndex: number };
    }> = [];
    activeMoves.forEach((m, idx) => {
      const turnIdx = Math.ceil(m.moveNumber / 2);
      const lastPair = pairs[pairs.length - 1];
      const item = { ...m, plyIndex: idx + 1 };
      if (!lastPair || lastPair.num !== turnIdx) {
        pairs.push({
          num: turnIdx,
          white: m.color === 'w' ? item : undefined,
          black: m.color === 'b' ? item : undefined,
        });
      } else {
        if (m.color === 'w' && !lastPair.white) lastPair.white = item;
        else if (m.color === 'b' && !lastPair.black) lastPair.black = item;
        else pairs.push({ num: turnIdx, white: m.color === 'w' ? item : undefined, black: m.color === 'b' ? item : undefined });
      }
    });
    return pairs;
  }, [activeMoves]);

  return (
    <div className="min-h-screen bg-[#161512] text-[#F4F1EA] flex flex-col">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="border-b border-[#2A2723] bg-[#1D1B18] px-5 sm:px-8 py-3.5 flex items-center justify-between gap-8">
        <a
          href="./"
          onClick={(e) => {
            e.preventDefault();
            setNavTab('play');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#F4F1EA] whitespace-nowrap shrink-0"
        >
          Shakk
        </a>

        <nav className="flex items-center gap-6 text-sm font-medium text-[#A8A298]">
          <button
            type="button"
            onClick={() => setNavTab('play')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              navTab === 'play' ? 'text-[#F4F1EA] underline underline-offset-8 decoration-[#81B64C] decoration-2' : 'hover:text-[#F4F1EA]'
            }`}
          >
            Play Board
          </button>
          <button
            type="button"
            onClick={() => setNavTab('lobbies')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              navTab === 'lobbies' ? 'text-[#F4F1EA] underline underline-offset-8 decoration-[#81B64C] decoration-2' : 'hover:text-[#F4F1EA]'
            }`}
          >
            Online Lobbies
          </button>
          <button
            type="button"
            onClick={() => setCodexOpen(true)}
            className="hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Grand Rulebook
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {!authReady ? (
            <span className="text-xs text-[#8E8980] whitespace-nowrap">Connecting...</span>
          ) : user ? (
            <button
              type="button"
              onClick={() => signOutUser()}
              className="px-3.5 py-2 text-xs font-medium text-[#D6D1C7] bg-[#2A2723] hover:bg-[#35312C] rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="max-w-[120px] truncate">{getDisplayAlias(user)}</span>
              <LogOut className="w-3.5 h-3.5 text-[#9E9990]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="px-4 py-2 text-xs font-semibold text-[#141311] bg-[#81B64C] hover:bg-[#93C75D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In with Google
            </button>
          )}
        </div>
      </header>

      {authError && (
        <div className="bg-rose-950/60 border-b border-rose-800/60 px-6 py-2 text-xs text-rose-200 text-center">
          {authError}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 py-5 pb-20">
        {navTab === 'lobbies' ? (
          <OnlineLobbyPanel
            user={user}
            onEnterMatch={(matchId) => {
              prevDiscoveredCountRef.current = 0;
              reviewedMatchKeyRef.current = '';
              setSelectedSquare(null);
              setHasNewDiscovery(false);
              setRulePageOpen(false);
              setGameReview(null);
              setReviewModalOpen(false);
              setPendingReviewPopup(false);
              setReviewPly(null);
              setActiveMatchId(matchId);
              setPlayMode('online');
              setNavTab('play');
            }}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left / Center Column: Chess.com-style Board + Eval Bar + Player Bars */}
            <div className="lg:col-span-7 flex flex-col items-center">
              <div className="w-full max-w-[636px] space-y-2.5">
                {/* Top Player Bar */}
                <div className="flex items-center justify-between gap-3 px-2 py-1.5 rounded-lg bg-[#201E1B]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
                        topColor === 'w' ? 'bg-[#F4F1EA] text-[#161512]' : 'bg-[#34312D] text-[#F4F1EA]'
                      }`}
                    >
                      {topColor === 'w' ? 'W' : 'B'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[#F4F1EA] truncate">
                          {getPlayerLabel(topColor)}
                        </p>
                        {gameReview && (
                          <span className="px-1.5 py-0.5 rounded bg-[#2B2823] text-[10px] font-mono-tabular font-semibold text-[#9ED16A] shrink-0">
                            ~{topColor === 'w' ? gameReview.white.estimatedElo : gameReview.black.estimatedElo}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 h-4">
                        {(topColor === 'w' ? captured.capturedByWhite : captured.capturedByBlack).map((pt, i) => (
                          <div key={i} className="w-3.5 h-3.5">
                            <ChessPieceSvg type={pt} color={topColor === 'w' ? 'b' : 'w'} />
                          </div>
                        ))}
                        {(topColor === 'w' ? captured.wAdv : captured.bAdv) > 0 && (
                          <span className="text-[11px] font-mono-tabular text-[#9E9990] ml-1">
                            +{topColor === 'w' ? captured.wAdv : captured.bAdv}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-mono-tabular shrink-0">
                    {displayedGameState.status === 'active' && displayedGameState.turn === topColor ? (
                      <span className="text-[#9ED16A] font-semibold">Turn to Move</span>
                    ) : (
                      <span className="text-[#7D786F]">
                        {gameReview ? `${(topColor === 'w' ? gameReview.white.accuracy : gameReview.black.accuracy).toFixed(1)}% Acc` : 'Waiting'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Chessboard + Optional Post-Game Eval Bar */}
                {playMode === 'online' && !user ? (
                  <div className="aspect-square w-full max-w-[600px] mx-auto bg-[#22201D] border border-[#38342F] rounded-md flex flex-col items-center justify-center p-8 text-center space-y-4">
                    <Users className="w-10 h-10 text-[#81B64C]" />
                    <div className="space-y-1.5">
                      <h2 className="font-display text-xl font-bold text-[#F4F1EA]">
                        Sign in to join Online Match {activeMatchId}
                      </h2>
                      <p className="text-xs text-[#A8A298] max-w-sm">
                        Sign in with Google to synchronize moves and discover the 5 hidden match rules in real time.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignIn}
                      className="px-5 py-2.5 bg-[#81B64C] hover:bg-[#93C75D] text-[#141311] text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      Sign In with Google
                    </button>
                  </div>
                ) : playMode === 'online' && !onlineMatch ? (
                  <div className="aspect-square w-full max-w-[600px] mx-auto bg-[#22201D] border border-[#38342F] rounded-md flex flex-col items-center justify-center p-8 text-center space-y-4">
                    <div className="space-y-1.5">
                      <h2 className="font-display text-xl font-bold text-[#F4F1EA]">
                        Connecting to Room {activeMatchId}
                      </h2>
                      <p className="text-xs text-[#A8A298] max-w-sm">
                        Syncing board state and 5 hidden rules from Firestore...
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNavTab('lobbies')}
                      className="px-4 py-2 bg-[#34312D] hover:bg-[#44403B] text-[#F4F1EA] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      Back to Lobbies
                    </button>
                  </div>
                ) : (
                  <div className="flex items-stretch justify-center gap-2.5 w-full">
                    {gameReview && effectiveReviewPly !== null && (
                      <EvalBar
                        evalWhiteCp={gameReview.evalTimeline[effectiveReviewPly] ?? 0}
                        flipped={flipped}
                      />
                    )}
                    <ChessBoard
                      gameState={displayedGameState}
                      playerSide={playerSide}
                      flipped={flipped}
                      theme={boardTheme}
                      selectedSquare={selectedSquare}
                      legalMovesForSelected={legalMovesForSelected}
                      readOnly={Boolean(gameReview)}
                      reviewBadge={
                        activeReviewedMove
                          ? {
                              square: activeReviewedMove.to,
                              classification: activeReviewedMove.classification,
                            }
                          : null
                      }
                      onSelectSquare={handleSelectSquare}
                      onExecuteMove={handleExecuteMove}
                    />
                  </div>
                )}

                {/* Bottom Player Bar */}
                <div className="flex items-center justify-between gap-3 px-2 py-1.5 rounded-lg bg-[#201E1B]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
                        bottomColor === 'w' ? 'bg-[#F4F1EA] text-[#161512]' : 'bg-[#34312D] text-[#F4F1EA]'
                      }`}
                    >
                      {bottomColor === 'w' ? 'W' : 'B'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[#F4F1EA] truncate">
                          {getPlayerLabel(bottomColor)}
                        </p>
                        {gameReview && (
                          <span className="px-1.5 py-0.5 rounded bg-[#2B2823] text-[10px] font-mono-tabular font-semibold text-[#9ED16A] shrink-0">
                            ~{bottomColor === 'w' ? gameReview.white.estimatedElo : gameReview.black.estimatedElo}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 h-4">
                        {(bottomColor === 'w' ? captured.capturedByWhite : captured.capturedByBlack).map((pt, i) => (
                          <div key={i} className="w-3.5 h-3.5">
                            <ChessPieceSvg type={pt} color={bottomColor === 'w' ? 'b' : 'w'} />
                          </div>
                        ))}
                        {(bottomColor === 'w' ? captured.wAdv : captured.bAdv) > 0 && (
                          <span className="text-[11px] font-mono-tabular text-[#9E9990] ml-1">
                            +{bottomColor === 'w' ? captured.wAdv : captured.bAdv}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-mono-tabular shrink-0">
                    {displayedGameState.status === 'active' && displayedGameState.turn === bottomColor ? (
                      <span className="text-[#9ED16A] font-semibold">Turn to Move</span>
                    ) : (
                      <span className="text-[#7D786F]">
                        {gameReview ? `${(bottomColor === 'w' ? gameReview.white.accuracy : gameReview.black.accuracy).toFixed(1)}% Acc` : 'Waiting'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Match Controls, Online Invite Bar, & Move History */}
            <div className="lg:col-span-5 space-y-4">
              {/* Mode Switcher & Match Info */}
              <div className="bg-[#22201D] border border-[#35312C] rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 p-1 bg-[#181614] rounded-lg">
                    <button
                      type="button"
                      onClick={() => startNewLocalGame('bot')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        playMode === 'bot' ? 'bg-[#34312D] text-[#F4F1EA]' : 'text-[#9E9990] hover:text-white'
                      }`}
                    >
                      vs Bot
                    </button>
                    <button
                      type="button"
                      onClick={() => startNewLocalGame('local')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        playMode === 'local' ? 'bg-[#34312D] text-[#F4F1EA]' : 'text-[#9E9990] hover:text-white'
                      }`}
                    >
                      Pass &amp; Play
                    </button>
                    <button
                      type="button"
                      onClick={() => setNavTab('lobbies')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        playMode === 'online' ? 'bg-[#34312D] text-[#F4F1EA]' : 'text-[#9E9990] hover:text-white'
                      }`}
                    >
                      Online
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      title="Flip Board"
                      className="p-2 rounded-lg bg-[#2A2723] hover:bg-[#35312C] text-[#C7C2B9] transition-colors cursor-pointer"
                      aria-label="Flip board"
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleSound}
                      title={soundEnabled ? 'Mute Audio' : 'Enable Audio'}
                      className="p-2 rounded-lg bg-[#2A2723] hover:bg-[#35312C] text-[#C7C2B9] transition-colors cursor-pointer"
                      aria-label="Toggle sound"
                    >
                      {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Online Waiting / Invite Banner */}
                {playMode === 'online' && onlineMatch && (
                  <div className="p-3 bg-[#1A1816] border border-[#33302B] rounded-lg space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-tabular text-[#D6D1C7]">
                        Room {onlineMatch.matchId} · {onlineMatch.status === 'waiting' ? 'Waiting for Opponent' : onlineMatch.status === 'active' ? 'Live Match' : 'Finished'}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyInviteLink}
                        className="flex items-center gap-1.5 text-[#9ED16A] hover:text-[#B3E480] font-medium cursor-pointer whitespace-nowrap"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedLink ? 'Link Copied' : 'Copy Invite Link'}</span>
                      </button>
                    </div>
                    {onlineMatch.status === 'waiting' && onlineMatch.hostUid === user?.uid && (
                      <button
                        type="button"
                        onClick={async () => {
                          await cancelWaitingMatch(onlineMatch.matchId);
                          startNewLocalGame('bot');
                        }}
                        className="text-xs text-[#9E9990] hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        Cancel Waiting Room
                      </button>
                    )}
                  </div>
                )}

                {/* Board Theme Picker & Action Buttons */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2 text-xs text-[#9E9990]">
                    <span>Board:</span>
                    {(['green', 'walnut', 'slate'] as BoardTheme[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setBoardTheme(t)}
                        className={`px-2 py-1 rounded text-xs capitalize transition-colors cursor-pointer ${
                          boardTheme === t ? 'bg-[#34312D] text-[#F4F1EA]' : 'hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {activeGameState.status === 'active' && (
                      <button
                        type="button"
                        onClick={handleResign}
                        className="px-3 py-1.5 text-xs font-medium text-[#D6D1C7] bg-[#2A2723] hover:bg-rose-950/60 hover:text-rose-200 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Resign</span>
                      </button>
                    )}
                    {playMode !== 'online' && (
                      <button
                        type="button"
                        onClick={() => startNewLocalGame(playMode)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#141311] bg-[#81B64C] hover:bg-[#93C75D] rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>New Match</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Game Over Result Banner */}
              {activeGameState.status === 'finished' && (
                <div className="bg-[#282520] border border-[#81B64C]/50 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-display text-lg font-bold text-[#F4F1EA]">
                        {activeGameState.winner === 'draw'
                          ? 'Match Drawn'
                          : `${activeGameState.winner === 'w' ? 'White' : 'Black'} Wins`}
                      </p>
                      <p className="text-xs text-[#BDB8AF]">
                        {activeGameState.winReason} · {activeGameState.discoveredRules.length}/{activeGameState.ruleIds.length} rules uncovered
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {gameReview && (
                        <button
                          type="button"
                          onClick={() => setReviewModalOpen(true)}
                          className="px-3 py-2 bg-[#34312D] hover:bg-[#44403B] text-[#F4F1EA] text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <BarChart3 className="w-3.5 h-3.5 text-[#9ED16A]" />
                          <span>Score Card</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          playMode === 'online' ? setNavTab('lobbies') : startNewLocalGame(playMode)
                        }
                        className="px-3.5 py-2 bg-[#81B64C] hover:bg-[#93C75D] text-[#141311] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {playMode === 'online' ? 'Play Again' : 'New Ruleset'}
                      </button>
                    </div>
                  </div>

                  {gameReview && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#37332D] text-xs">
                      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#1D1B18]">
                        <span className="text-[#9E9990]">White ELO</span>
                        <span className="font-mono-tabular font-bold text-[#F4F1EA]">
                          ~{gameReview.white.estimatedElo}
                        </span>
                      </div>
                      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#1D1B18]">
                        <span className="text-[#9E9990]">Black ELO</span>
                        <span className="font-mono-tabular font-bold text-[#F4F1EA]">
                          ~{gameReview.black.estimatedElo}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Post-Game Move Coach Banner (when reviewing moves) */}
              {gameReview && effectiveReviewPly !== null ? (
                <div className="bg-[#22201D] border border-[#35312C] rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#D6D1C7]">
                      {activeReviewedMove
                        ? `${Math.ceil(activeReviewedMove.moveNumber / 2)}.${activeReviewedMove.color === 'b' ? '..' : ''} ${activeReviewedMove.notation}`
                        : 'Starting Position'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => jumpToReviewPly(0)}
                        disabled={effectiveReviewPly <= 0}
                        className="p-1.5 rounded bg-[#2B2823] hover:bg-[#38342E] text-[#D6D1C7] disabled:opacity-35 cursor-pointer"
                        aria-label="First position"
                      >
                        <ChevronsLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToReviewPly(effectiveReviewPly - 1)}
                        disabled={effectiveReviewPly <= 0}
                        className="p-1.5 rounded bg-[#2B2823] hover:bg-[#38342E] text-[#D6D1C7] disabled:opacity-35 cursor-pointer"
                        aria-label="Previous move"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2 text-[11px] font-mono-tabular text-[#9E9990]">
                        {effectiveReviewPly}/{gameReview.snapshots.length - 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToReviewPly(effectiveReviewPly + 1)}
                        disabled={effectiveReviewPly >= gameReview.snapshots.length - 1}
                        className="p-1.5 rounded bg-[#2B2823] hover:bg-[#38342E] text-[#D6D1C7] disabled:opacity-35 cursor-pointer"
                        aria-label="Next move"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToReviewPly(gameReview.snapshots.length - 1)}
                        disabled={effectiveReviewPly >= gameReview.snapshots.length - 1}
                        className="p-1.5 rounded bg-[#2B2823] hover:bg-[#38342E] text-[#D6D1C7] disabled:opacity-35 cursor-pointer"
                        aria-label="Final position"
                      >
                        <ChevronsRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {activeReviewedMove ? (
                    <div
                      className="flex items-start gap-2.5 p-2.5 rounded-lg border border-white/5"
                      style={{ backgroundColor: CLASSIFICATION_META[activeReviewedMove.classification].bg }}
                    >
                      <span
                        className="px-1.5 py-0.5 rounded font-mono-tabular text-xs font-extrabold shrink-0 mt-0.5"
                        style={{
                          backgroundColor: CLASSIFICATION_META[activeReviewedMove.classification].badgeBg,
                          color: CLASSIFICATION_META[activeReviewedMove.classification].badgeText,
                        }}
                      >
                        {CLASSIFICATION_META[activeReviewedMove.classification].glyph}
                      </span>
                      <div className="min-w-0">
                        <p
                          className="text-xs font-bold"
                          style={{ color: CLASSIFICATION_META[activeReviewedMove.classification].color }}
                        >
                          {CLASSIFICATION_META[activeReviewedMove.classification].label}
                        </p>
                        <p className="text-xs text-[#E5E0D6] leading-snug mt-0.5">
                          {activeReviewedMove.comment}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#9E9990]">
                      Use the arrows or click any move below to inspect Brilliants, Best moves, and Blunders.
                    </p>
                  )}
                </div>
              ) : (
                /* Live Event Feed */
                <div className="bg-[#22201D] border border-[#35312C] rounded-xl px-4 py-3 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#8E8980]">
                    <span>Latest Event</span>
                    <span className="font-mono-tabular">
                      Move {activeGameState.moveNumber} · {activeGameState.discoveredRules.length}/{activeGameState.ruleIds.length} Rules Found
                    </span>
                  </div>
                  <p className="text-sm text-[#EAE6DF] font-medium leading-snug">
                    {activeGameState.lastEvent}
                  </p>
                </div>
              )}

              {/* Algebraic Move History Table (with Post-Game Move Quality Badges) */}
              <div className="bg-[#22201D] border border-[#35312C] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#302D28] flex items-center justify-between text-xs text-[#9E9990]">
                  <span className="font-medium text-[#D6D1C7]">
                    {gameReview ? 'Reviewed Moves' : 'Moves'}
                  </span>
                  <span>
                    {gameReview ? 'Click any move to inspect' : 'Right-click drag to draw arrows'}
                  </span>
                </div>
                <div className="max-h-[260px] overflow-y-auto divide-y divide-[#2B2824]">
                  {pairedMoves.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-[#7D786F]">
                      {activeGameState.ruleIds.length} hidden rules are active. Make a move to begin discovering them.
                    </div>
                  ) : (
                    pairedMoves.map((row) => {
                      const renderMoveCell = (move?: MoveRecord & { plyIndex: number }) => {
                        if (!move) return <span className="px-3 py-2" />;
                        const reviewed = gameReview?.reviewedMoves[move.plyIndex - 1];
                        const isActivePly = effectiveReviewPly === move.plyIndex;
                        const meta = reviewed ? CLASSIFICATION_META[reviewed.classification] : null;

                        if (gameReview) {
                          return (
                            <button
                              type="button"
                              onClick={() => jumpToReviewPly(move.plyIndex)}
                              className={`px-2.5 py-2 text-left flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                                isActivePly
                                  ? 'bg-[#36332D] text-[#F4F1EA]'
                                  : 'text-[#DCD7CD] hover:bg-[#2A2723]'
                              }`}
                            >
                              <span className="truncate flex items-center gap-1">
                                <span>{move.notation}</span>
                                {move.triggeredRuleIds.length > 0 && (
                                  <span className="text-amber-400 text-[10px]" title="Triggered hidden rule">✦</span>
                                )}
                              </span>
                              {meta && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0"
                                  style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
                                  title={meta.label}
                                >
                                  {meta.glyph}
                                </span>
                              )}
                            </button>
                          );
                        }

                        return (
                          <span className="px-3 py-2 text-[#EAE6DF]">
                            {move.notation}
                            {move.triggeredRuleIds.length > 0 && (
                              <span className="text-amber-400 ml-1" title="Triggered hidden rule">★</span>
                            )}
                          </span>
                        );
                      };

                      return (
                        <div
                          key={row.num}
                          className="grid grid-cols-[44px_1fr_1fr] text-xs font-mono-tabular items-stretch"
                        >
                          <span className="px-3 py-2 text-[#7D786F] bg-[#1C1A17] flex items-center">{row.num}.</span>
                          {renderMoveCell(row.white)}
                          {renderMoveCell(row.black)}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom-Right Corner Rulebook */}
      <RulebookDock
        ruleIds={activeGameState.ruleIds}
        discoveredRules={activeGameState.discoveredRules}
        hasNewDiscovery={hasNewDiscovery}
        onOpenRulePage={(ruleId) => {
          setCustomPageList(null);
          setActiveRulePageId(ruleId);
          setRulePageOpen(true);
          setHasNewDiscovery(false);
        }}
        onClearNewFlag={() => setHasNewDiscovery(false)}
      />

      {/* Grand Rulebook Modal */}
      <CodexModal
        open={codexOpen}
        discoveredCodexIds={discoveredCodexIds}
        isDompinator={isDompinator}
        onOpenPage={(ruleId, allUnlockedIds) => {
          setCustomPageList(allUnlockedIds);
          setActiveRulePageId(ruleId);
          setRulePageOpen(true);
        }}
        onClose={() => setCodexOpen(false)}
      />

      {/* 1-Rule-Per-Page Hand-Drawn Rulebook Popup (auto-opens for both players on discovery!) */}
      <RulePageModal
        open={rulePageOpen}
        pageIds={customPageList || activeGameState.discoveredRules}
        activeRuleId={activeRulePageId}
        onSelectPage={(ruleId) => setActiveRulePageId(ruleId)}
        onClose={() => {
          setRulePageOpen(false);
          setHasNewDiscovery(false);
        }}
      />

      {/* Chess.com-style Post-Game Score & ELO Review Popup */}
      <GameReviewModal
        open={reviewModalOpen}
        report={gameReview}
        whiteName={getPlayerLabel('w')}
        blackName={getPlayerLabel('b')}
        ruleIds={activeGameState.ruleIds}
        discoveredRules={activeGameState.discoveredRules}
        onClose={() => setReviewModalOpen(false)}
        onStartReviewMoves={() => {
          setReviewModalOpen(false);
          if (gameReview && gameReview.snapshots.length > 1) {
            jumpToReviewPly(1);
          }
        }}
        onPlayAgain={() => {
          setReviewModalOpen(false);
          if (playMode === 'online') {
            setNavTab('lobbies');
          } else {
            startNewLocalGame(playMode);
          }
        }}
        playAgainLabel={playMode === 'online' ? 'Play Again' : 'New Ruleset'}
      />
    </div>
  );
}
