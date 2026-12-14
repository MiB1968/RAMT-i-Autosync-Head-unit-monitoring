# RAMTi AUTOSYNC — Security Specification & Invariants

## 1. Data Invariants
1. **Strict User Isolation (PII & Telemetry Privacy)**: Every document resides under `/users/{userId}/...`. No authenticated user can read, list, create, update, or delete another user's profile, vehicles, sessions, or telemetry chunks.
2. **Identity Integrity**: `uid` (on `/users/{userId}`) and `userId` (on subcollections) must strictly equal `request.auth.uid` on creation and remain immutable on updates.
3. **Parent Master Gate**: Telemetry chunks under `/users/{userId}/sessions/{sessionId}/chunks/{chunkId}` must verify that the parent session document exists, belongs to `userId`, is still `active`, and matches `mode` (`real` vs `demo`) so demo samples can never be injected into a real vehicle session.
4. **Terminal State Locking**: Once a `MonitoringSession` reaches `status == 'completed'`, its `mode`, `startedAt`, `vehicleId`, and `status` cannot be reopened or tampered with.
5. **Temporal Integrity**: `createdAt`, `startedAt`, and `updatedAt` timestamps must equal `request.time`.
6. **Bounded Payloads**: All strings, IDs, and arrays (`supportedPids <= 64`, `samples <= 100`) are strictly bounded to prevent resource exhaustion.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get` on `/users/{userA}/vehicles/{vehicleId}`.
2. **Cross-User List**: User B attempts `list` on `/users/{userA}/sessions`.
3. **Identity Spoofing on Create**: User A attempts to create `/users/{userA}/vehicles/{id}` with `userId: userB`.
4. **Shadow Field Injection**: User A creates `/users/{userA}` with extra field `isAdmin: true`.
5. **ID Poisoning**: User A writes to `/users/{userA}/vehicles/invalid$id/../hack` or a 200-char ID.
6. **Immutable Field Mutation**: User A updates `uid` or `createdAt` on `/users/{userA}`.
7. **Mode Tampering on Session Update**: User A attempts to change `mode` from `'demo'` to `'real'` on an existing session.
8. **Reopening Completed Session**: User A attempts to update `status` from `'completed'` back to `'active'`.
9. **Client Timestamp Forgery**: User A creates a session with `startedAt` set to a client-chosen past date instead of `request.time`.
10. **Mode Mismatch in Telemetry Chunk**: User A writes a chunk with `mode: 'demo'` under a session whose `mode` is `'real'`.
11. **Unbounded Array Exhaustion**: User A submits `samples` array of length `101` in a `TelemetryChunk`.
12. **Blanket Unauthenticated Access**: Unauthenticated request attempts `get` or `list` on any path.
