# Security Specification — Nadia's Depot Profile & Progress Sync

## 1. Data Invariants
1. **Strict Owner Isolation (PII Protection)**: Both `/users/{userId}/profile/{docId}` (contains email, phone, location) and `/users/{userId}/progress/{docId}` are strictly private to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Document ID Whitelisting**: Profile writes are restricted to `docId == 'main'` and progress writes to `docId == 'depot'`, both validated with `isValidId()`.
3. **Immutable Ownership & Creation Timestamps**: `ownerId` must equal `request.auth.uid` on create and remain identical on update; `createdAt` and `updatedAt` must equal `request.time` on create, and `updatedAt` must equal `request.time` on update while `createdAt` remains immutable.
4. **Bounded Payload & Schema Integrity**: Every string field is length-bounded (`maxLength` synchronized with `firebase-blueprint.json`), `depotMode` is strictly `'nadia'` or `'profile'`, and `openedContainers` is strictly bounded (`<= 7`) with allowed container IDs only (`['process', 'work', 'about', 'kit', 'hello', 'do', 'archive']`).
5. **Default-Deny Catch-All**: All unmatched paths (including `/test/connection`) return `PERMISSION_DENIED`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/uid1/profile/main`.
2. Authenticated user `uid2` attempting to read `/users/uid1/profile/main` (PII leak).
3. Unverified email (`email_verified: false`) attempting to write `/users/uid1/profile/main`.
4. Identity spoofing: `uid1` creating `/users/uid1/profile/main` with `ownerId: "uid2"`.
5. Shadow field injection: `uid1` adding `isAdmin: true` to `/users/uid1/profile/main`.
6. Resource exhaustion: `uid1` sending a 5,000-character `summary` (> 1200 limit).
7. Invalid enum: `uid1` sending `depotMode: "hacked"`.
8. Invalid path ID poisoning: `uid1` writing `/users/uid1/profile/other_doc` or `../bad`.
9. Client timestamp forgery: `uid1` sending `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. Immutable field tampering: `uid1` updating `ownerId` or `createdAt` on an existing document.
11. Unbounded array poisoning: `uid1` writing 50 items into `openedContainers`.
12. Invalid array element: `uid1` writing `openedContainers: ["unknown_container"]`.
