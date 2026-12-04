import { User, signInWithPopup, signOut } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { createInitialGameState, decodeBoard, encodeBoard } from '../engine/chessEngine';
import { Color, MatchGameState, MoveRecord } from '../engine/types';
import { OperationType, auth, db, googleProvider, handleFirestoreError } from './config';

export interface OnlineMatchDoc {
  matchId: string;
  hostUid: string;
  whiteUid: string;
  blackUid: string;
  whiteName: string;
  blackName: string;
  status: 'waiting' | 'active' | 'finished';
  winner: 'w' | 'b' | 'draw' | 'none';
  winReason: string;
  turn: Color;
  moveNumber: number;
  seed: number;
  isPublic: boolean;
  board: string[];
  castlingRights: string;
  enPassantTarget: number;
  ruleIds: string[];
  discoveredRules: string[];
  ruleState: Record<string, number | string>;
  lastEvent: string;
  lastFrom: number;
  lastTo: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  photoURL: string;
  gamesPlayed: number;
  gamesWon: number;
  rulesDiscoveredCount: number;
  discoveredRuleIds?: string[];
}

export const DOMPINATOR_EMAIL = 'codompic@gmail.com';

export function isDompinatorUser(user: User | null): boolean {
  return Boolean(user?.email && user.email.toLowerCase() === DOMPINATOR_EMAIL);
}

export function getDisplayAlias(user: User | null): string {
  if (!user) return 'Player';
  if (isDompinatorUser(user)) return 'Dompinator';
  return (user.displayName || 'Player').slice(0, 60);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  // Ensure fresh auth token is available to Firestore before profile sync
  await result.user.getIdToken(true);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

const inFlightProfileSync = new Map<string, Promise<UserProfileDoc | null>>();

export async function ensureUserProfile(user: User): Promise<UserProfileDoc | null> {
  const existingPromise = inFlightProfileSync.get(user.uid);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<UserProfileDoc | null> => {
    const path = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(ref);
      const displayName = getDisplayAlias(user);
      const photoURL = (user.photoURL || '').slice(0, 500);
      if (!snap.exists()) {
        const profileData = {
          uid: user.uid,
          displayName,
          photoURL,
          gamesPlayed: 0,
          gamesWon: 0,
          rulesDiscoveredCount: 0,
          discoveredRuleIds: [] as string[],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(ref, profileData);
        return {
          uid: user.uid,
          displayName,
          photoURL,
          gamesPlayed: 0,
          gamesWon: 0,
          rulesDiscoveredCount: 0,
          discoveredRuleIds: [],
        };
      } else {
        const data = snap.data() as Partial<UserProfileDoc>;
        const existingIds = Array.isArray(data.discoveredRuleIds)
          ? data.discoveredRuleIds.slice(0, 50)
          : [];
        await updateDoc(ref, {
          displayName,
          photoURL,
          discoveredRuleIds: existingIds,
          rulesDiscoveredCount: existingIds.length,
          updatedAt: serverTimestamp(),
        });
        return {
          uid: user.uid,
          displayName,
          photoURL,
          gamesPlayed: Number(data.gamesPlayed || 0),
          gamesWon: Number(data.gamesWon || 0),
          rulesDiscoveredCount: existingIds.length,
          discoveredRuleIds: existingIds,
        };
      }
    } catch (error) {
      // Log diagnostic JSON via handleFirestoreError without crashing the login UI if token is propagating
      console.warn('Profile sync failed:', error);
      return null;
    } finally {
      inFlightProfileSync.delete(user.uid);
    }
  })();

  inFlightProfileSync.set(user.uid, task);
  return task;
}

export async function saveDiscoveredCodexRules(user: User, ruleIds: string[]): Promise<void> {
  const path = `users/${user.uid}`;
  const cleanIds = Array.from(new Set(ruleIds)).slice(0, 50);
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      discoveredRuleIds: cleanIds,
      rulesDiscoveredCount: cleanIds.length,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function createOnlineMatch(
  user: User,
  hostColor: Color,
  isPublic: boolean
): Promise<string> {
  const matchId = generateRoomCode();
  const seed = Math.floor(Math.random() * 2147483640) + 1;
  const initial = createInitialGameState(seed);
  const playerName = getDisplayAlias(user);
  const path = `matches/${matchId}`;

  try {
    await setDoc(doc(db, 'matches', matchId), {
      matchId,
      hostUid: user.uid,
      whiteUid: hostColor === 'w' ? user.uid : '',
      blackUid: hostColor === 'b' ? user.uid : '',
      whiteName: hostColor === 'w' ? playerName : '',
      blackName: hostColor === 'b' ? playerName : '',
      status: 'waiting',
      winner: 'none',
      winReason: '',
      turn: 'w',
      moveNumber: 1,
      seed,
      isPublic,
      board: encodeBoard(initial.board),
      castlingRights: initial.castlingRights,
      enPassantTarget: -1,
      ruleIds: initial.ruleIds,
      discoveredRules: [],
      ruleState: initial.ruleState,
      lastEvent: 'Waiting for opponent to join...',
      lastFrom: -1,
      lastTo: -1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return matchId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinOnlineMatch(matchId: string, user: User): Promise<'joined' | 'already_in' | 'full' | 'missing'> {
  const cleanId = matchId.trim().toUpperCase();
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(cleanId)) return 'missing';
  const path = `matches/${cleanId}`;
  const ref = doc(db, 'matches', cleanId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return 'missing';
    const data = snap.data() as OnlineMatchDoc;
    if (data.whiteUid === user.uid || data.blackUid === user.uid) return 'already_in';
    if (data.status !== 'waiting') return 'full';

    const joinName = getDisplayAlias(user);
    if (data.blackUid === '') {
      await updateDoc(ref, {
        blackUid: user.uid,
        blackName: joinName,
        status: 'active',
        lastEvent: `${joinName} joined as Black. Match started!`,
        updatedAt: serverTimestamp(),
      });
      return 'joined';
    } else if (data.whiteUid === '') {
      await updateDoc(ref, {
        whiteUid: user.uid,
        whiteName: joinName,
        status: 'active',
        lastEvent: `${joinName} joined as White. Match started!`,
        updatedAt: serverTimestamp(),
      });
      return 'joined';
    }
    return 'full';
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelWaitingMatch(matchId: string): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await deleteDoc(doc(db, 'matches', matchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitOnlineMove(
  matchId: string,
  user: User,
  prevMoveNumber: number,
  movingColor: Color,
  nextState: MatchGameState,
  notation: string,
  from: number,
  to: number,
  triggeredRuleIds: string[],
  eventSummary: string
): Promise<void> {
  const path = `matches/${matchId}`;
  const moveId = `m_${prevMoveNumber}`;
  const batch = writeBatch(db);

  batch.update(doc(db, 'matches', matchId), {
    board: encodeBoard(nextState.board),
    turn: nextState.turn,
    moveNumber: nextState.moveNumber,
    castlingRights: nextState.castlingRights.slice(0, 16),
    enPassantTarget: nextState.enPassantTarget,
    discoveredRules: nextState.discoveredRules.slice(0, 5),
    ruleState: nextState.ruleState,
    lastEvent: nextState.lastEvent.slice(0, 240),
    lastFrom: nextState.lastFrom,
    lastTo: nextState.lastTo,
    status: nextState.status,
    winner: nextState.winner,
    winReason: nextState.winReason.slice(0, 120),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'matches', matchId, 'moves', moveId), {
    moveId,
    matchId,
    moveNumber: prevMoveNumber,
    playerUid: user.uid,
    color: movingColor,
    notation: notation.slice(0, 48),
    from,
    to,
    triggeredRuleIds: triggeredRuleIds.slice(0, 5),
    eventSummary: eventSummary.slice(0, 240),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resignOnlineMatch(
  matchId: string,
  winner: 'w' | 'b',
  resigningName: string
): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await updateDoc(doc(db, 'matches', matchId), {
      status: 'finished',
      winner,
      winReason: `${resigningName.slice(0, 60)} resigned`,
      lastEvent: `${resigningName.slice(0, 60)} resigned the match.`,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToMatch(
  matchId: string,
  onUpdate: (match: OnlineMatchDoc | null) => void,
  onError?: (err: Error) => void
) {
  const path = `matches/${matchId}`;
  return onSnapshot(
    doc(db, 'matches', matchId),
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as OnlineMatchDoc) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeToMatchMoves(
  matchId: string,
  onUpdate: (moves: MoveRecord[]) => void
) {
  const path = `matches/${matchId}/moves`;
  return onSnapshot(
    collection(db, 'matches', matchId, 'moves'),
    (snap) => {
      const list: MoveRecord[] = snap.docs.map((d) => d.data() as MoveRecord);
      list.sort((a, b) => a.moveNumber - b.moveNumber);
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToOpenLobbies(
  onUpdate: (lobbies: OnlineMatchDoc[]) => void
) {
  const path = 'matches';
  const q = query(
    collection(db, 'matches'),
    where('status', '==', 'waiting'),
    where('isPublic', '==', true),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as OnlineMatchDoc);
      list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToMyMatches(
  uid: string,
  onUpdate: (matches: OnlineMatchDoc[]) => void
) {
  const path = 'matches';
  let whiteDocs: OnlineMatchDoc[] = [];
  let blackDocs: OnlineMatchDoc[] = [];

  const emitMerged = () => {
    const map = new Map<string, OnlineMatchDoc>();
    for (const m of [...whiteDocs, ...blackDocs]) map.set(m.matchId, m);
    const merged = Array.from(map.values()).sort(
      (a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0)
    );
    onUpdate(merged.slice(0, 12));
  };

  const unsubW = onSnapshot(
    query(collection(db, 'matches'), where('whiteUid', '==', uid), limit(10)),
    (snap) => {
      whiteDocs = snap.docs.map((d) => d.data() as OnlineMatchDoc);
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );

  const unsubB = onSnapshot(
    query(collection(db, 'matches'), where('blackUid', '==', uid), limit(10)),
    (snap) => {
      blackDocs = snap.docs.map((d) => d.data() as OnlineMatchDoc);
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );

  return () => {
    unsubW();
    unsubB();
  };
}

export function matchDocToGameState(docData: OnlineMatchDoc): MatchGameState {
  return {
    board: decodeBoard(docData.board),
    turn: docData.turn,
    moveNumber: docData.moveNumber,
    castlingRights: docData.castlingRights,
    enPassantTarget: docData.enPassantTarget,
    ruleIds: docData.ruleIds,
    discoveredRules: docData.discoveredRules,
    ruleState: docData.ruleState || {},
    status: docData.status,
    winner: docData.winner,
    winReason: docData.winReason,
    lastFrom: docData.lastFrom,
    lastTo: docData.lastTo,
    lastEvent: docData.lastEvent,
  };
}
