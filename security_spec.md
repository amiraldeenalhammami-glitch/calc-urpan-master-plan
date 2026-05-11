# Security Specification - Urban Studies App

## Data Invariants
1. A **Project** must belong to a valid **User** (`userId` match).
2. A **Project** can only be created by an **Active** user.
3. **Users** can only read/edit their own projects unless they are **Admin** or **SubAdmin**.
4. Only **Admin** can promote/demote other users or change project limits.
5. **SubAdmin** can activate/deactivate users but not change roles.
6. A **User Profile** must have a valid email and status.

## Target Collections & Fields
- `users`: `email`, `fullName`, `role`, `status`, `projectLimit`, `createdAt`, `uid`
- `projects`: `name`, `userId`, `state`, `createdAt`, `updatedAt`
- `subscriptionRequests`: `email`, `accountName`, `status`, `timestamp`

## The "Dirty Dozen" Payloads (Denial Tests)
1. Create project for another user (Identity Spoofing).
2. Update another user's project without being admin.
3. Update own `role` to 'admin' (Privilege Escalation).
4. Update own `projectLimit` (Resource Poisoning).
5. Create project while `status` is 'pending' (State Shortcut).
6. Create project with missing `userId`.
7. Create project with a 1MB string as `name` (Denial of Wallet).
8. Delete a user profile as a non-admin.
9. Change `createdAt` on an existing project (Immutability Violation).
10. Update `status` of a subscription request as a regular user.
11. List all users as a regular user (Privacy Leak).
12. Create a user document with an arbitrary ID that doesn't match the auth UID (if not admin).
