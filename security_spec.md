# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **User Profile Ownership**: A `/users/{userId}` document may only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`. Zero PII (`email`, `phone`, `address`) is stored in Firestore.
2. **Match Identity & Seating Integrity**: On match creation, `hostUid == request.auth.uid`, `status == 'waiting'`, `winner == 'none'`, `moveNumber == 1`, `turn == 'w'`, `ruleIds.size() == 20`, `discoveredRules.size() == 0`, and either `whiteUid == request.auth.uid && blackUid == ''` or `blackUid == request.auth.uid && whiteUid == ''`.
3. **Immutable Match Seed & Rules**: `matchId`, `hostUid`, `seed`, `ruleIds`, and `createdAt` can never be altered after match creation.
4. **Action-Gated State Transitions**:
   - **Join**: Only transitions `waiting -> active`, fills the single empty seat with `request.auth.uid`, and cannot overwrite the host's seat.
   - **Move**: Only allowed when `status == 'active'`, caller owns the seat matching `existing().turn`, and `moveNumber` increments by 1.
   - **Resign**: Only allowed when `status == 'active'` and caller is a match participant (`whiteUid` or `blackUid`).
5. **Terminal State Locking**: Once `status == 'finished'`, the match document is permanently immutable.
6. **Subcollection Master Gate & Atomicity**: A move document in `/matches/{matchId}/moves/{moveId}` can only be created by the player whose turn it is, and must commit atomically alongside an update to the parent `/matches/{matchId}` document (`getAfter`).
7. **Temporal Integrity**: `createdAt == request.time` on creation and `updatedAt == request.time` on updates.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing (User)**: Creating `/users/victimUid` while authenticated as `attackerUid`.
2. **Ghost Field / Shadow Write (User)**: Creating `/users/attackerUid` with extra field `isAdmin: true`.
3. **Unverified Email Bypass**: Attempting any write with `email_verified == false`.
4. **Match Host Spoofing**: Creating `/matches/ROOM01` with `hostUid: 'victimUid'`.
5. **Pre-Finished Match Creation**: Creating `/matches/ROOM02` with `status: 'finished'` and `winner: 'w'`.
6. **Out-of-Turn Move**: Black player submitting a move update when `existing().turn == 'w'`.
7. **Non-Participant Hijack**: A third signed-in user updating `board` on an active match between two other players.
8. **Terminal State Mutation**: Attempting to update `winner` or `board` on a match whose `status == 'finished'`.
9. **Rulebook Tampering**: Updating `ruleIds` or `seed` during a move action.
10. **ID Poisoning / Resource Exhaustion**: Writing a 1.5KB `matchId` or `lastEvent` string exceeding 240 chars.
11. **Timestamp Forgery**: Submitting a client-forged `updatedAt` timestamp instead of `serverTimestamp()`.
12. **Orphaned / Non-Atomic Move Injection**: Creating `/matches/{matchId}/moves/m1` directly without updating the parent `/matches/{matchId}` document in the same atomic batch.
