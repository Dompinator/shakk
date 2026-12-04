import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowRight, Globe, Lock, Plus, Users } from 'lucide-react';
import { Color } from '../engine/types';
import {
  OnlineMatchDoc,
  createOnlineMatch,
  joinOnlineMatch,
  signInWithGoogle,
  subscribeToMyMatches,
  subscribeToOpenLobbies,
} from '../firebase/matchService';

interface Props {
  user: User | null;
  onEnterMatch: (matchId: string) => void;
}

export const OnlineLobbyPanel: React.FC<Props> = ({ user, onEnterMatch }) => {
  const [lobbies, setLobbies] = useState<OnlineMatchDoc[]>([]);
  const [myMatches, setMyMatches] = useState<OnlineMatchDoc[]>([]);
  const [joinCode, setJoinCode] = useState('');
  const [preferredColor, setPreferredColor] = useState<Color>('w');
  const [isPublic, setIsPublic] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user) {
      setLobbies([]);
      setMyMatches([]);
      return;
    }
    const unsubLobbies = subscribeToOpenLobbies(setLobbies);
    const unsubMine = subscribeToMyMatches(user.uid, setMyMatches);
    return () => {
      unsubLobbies();
      unsubMine();
    };
  }, [user]);

  const handleSignIn = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!user) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const id = await createOnlineMatch(user, preferredColor, isPublic);
      onEnterMatch(id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create match.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinCode = async (codeToJoin: string) => {
    if (!user || !codeToJoin.trim()) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const clean = codeToJoin.trim().toUpperCase();
      const status = await joinOnlineMatch(clean, user);
      if (status === 'missing') {
        setErrorMsg(`No room found with code "${clean}".`);
      } else if (status === 'full') {
        setErrorMsg(`Room "${clean}" is already full or finished.`);
      } else {
        onEnterMatch(clean);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join match.');
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4">
        <div className="bg-[#22201D] border border-[#38342F] rounded-xl p-8 space-y-5 text-center">
          <Users className="w-10 h-10 text-[#81B64C] mx-auto" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-[#F4F1EA] text-balance">
              Sign in to play Online Multiplayer
            </h2>
            <p className="text-sm text-[#B7B2A8] max-w-md mx-auto">
              Create private invite links, join public rooms, and sync all 20 hidden cursed rules in real time via Firebase.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleSignIn}
            className="px-6 py-2.5 bg-[#81B64C] hover:bg-[#93C75D] text-[#141311] text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {busy ? 'Signing in...' : 'Sign In with Google'}
          </button>
          {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-6 px-4 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Create or Join Room */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-[#22201D] border border-[#38342F] rounded-xl p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#F4F1EA]">
            Host a Cursed Match
          </h2>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#A8A298]">Play as</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPreferredColor('w')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  preferredColor === 'w'
                    ? 'bg-[#F4F1EA] text-[#161512] border-[#F4F1EA]'
                    : 'bg-[#1A1816] text-[#B7B2A8] border-[#34312D] hover:text-white'
                }`}
              >
                White (First)
              </button>
              <button
                type="button"
                onClick={() => setPreferredColor('b')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  preferredColor === 'b'
                    ? 'bg-[#34312D] text-[#F4F1EA] border-[#81B64C]'
                    : 'bg-[#1A1816] text-[#B7B2A8] border-[#34312D] hover:text-white'
                }`}
              >
                Black (Second)
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#A8A298]">Visibility</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsPublic(true)}
                className={`py-2 px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isPublic
                    ? 'bg-[#2E2B27] text-[#F4F1EA] border-[#81B64C]'
                    : 'bg-[#1A1816] text-[#9E9990] border-[#34312D]'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Public Lobby</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPublic(false)}
                className={`py-2 px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  !isPublic
                    ? 'bg-[#2E2B27] text-[#F4F1EA] border-[#81B64C]'
                    : 'bg-[#1A1816] text-[#9E9990] border-[#34312D]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Invite Only</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleCreateRoom}
            className="w-full py-2.5 px-4 bg-[#81B64C] hover:bg-[#93C75D] text-[#141311] text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>Create Match (5 Hidden Rules)</span>
          </button>
        </div>

        <div className="bg-[#22201D] border border-[#38342F] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#F4F1EA]">Join with Room Code</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleJoinCode(joinCode);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="e.g. K7P4M2"
              maxLength={12}
              className="flex-1 px-3 py-2 bg-[#1A1816] border border-[#34312D] rounded-lg text-sm font-mono-tabular uppercase text-[#F4F1EA] placeholder:text-[#7D786F] focus:outline-none focus:border-[#81B64C]"
            />
            <button
              type="submit"
              disabled={busy || !joinCode.trim()}
              className="px-4 py-2 bg-[#34312D] hover:bg-[#44403B] text-[#F4F1EA] text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Join
            </button>
          </form>
          {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
        </div>
      </div>

      {/* Right: Open Public Lobbies & Active Games */}
      <div className="lg:col-span-7 space-y-5">
        <div className="bg-[#22201D] border border-[#38342F] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#33302B] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F4F1EA]">Open Public Lobbies</h3>
            <span className="text-xs font-mono-tabular text-[#8E8980]">
              {lobbies.length} available
            </span>
          </div>
          <div className="divide-y divide-[#2E2B27] max-h-[280px] overflow-y-auto">
            {lobbies.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8E8980]">
                No public lobbies waiting right now. Host a match on the left to start one.
              </div>
            ) : (
              lobbies.map((m) => {
                const isHost = m.hostUid === user.uid;
                const hostLabel = m.whiteName || m.blackName || 'Host';
                const openSeat = m.whiteUid === '' ? 'Play as White' : 'Play as Black';
                return (
                  <div key={m.matchId} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F4F1EA] truncate">
                        {hostLabel}&apos;s Room
                      </p>
                      <p className="text-xs text-[#9E9990] font-mono-tabular">
                        Code {m.matchId} · {openSeat} · 5 Hidden Rules
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => (isHost ? onEnterMatch(m.matchId) : handleJoinCode(m.matchId))}
                      className="px-3.5 py-1.5 bg-[#81B64C] hover:bg-[#93C75D] text-[#141311] text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>{isHost ? 'Open' : 'Join Match'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {myMatches.length > 0 && (
          <div className="bg-[#22201D] border border-[#38342F] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#33302B]">
              <h3 className="text-sm font-semibold text-[#F4F1EA]">Your Recent & Active Matches</h3>
            </div>
            <div className="divide-y divide-[#2E2B27] max-h-[240px] overflow-y-auto">
              {myMatches.map((m) => (
                <div key={m.matchId} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#F4F1EA] truncate">
                      {m.whiteName || 'Open'} vs {m.blackName || 'Open'}
                    </p>
                    <p className="text-xs text-[#9E9990] font-mono-tabular">
                      {m.matchId} · {m.status === 'active' ? `Move ${m.moveNumber}` : m.status === 'waiting' ? 'Waiting' : m.winReason || 'Finished'} · {m.discoveredRules.length}/{m.ruleIds.length} rules found
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEnterMatch(m.matchId)}
                    className="px-3 py-1.5 bg-[#34312D] hover:bg-[#44403B] text-[#F4F1EA] text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Resume
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
