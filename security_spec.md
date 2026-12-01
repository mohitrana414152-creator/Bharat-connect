# BharatConnect Security Specification

## 1. Data Invariants
1. A user profile (`users/{uid}`) can only be created by an authenticated, email-verified user whose `request.auth.uid == uid`, with `isVerified == false` and `accountStatus == 'active'`.
2. Sensitive PII (`email`, exact `age`, `fcmToken`, `notificationPrefs`) is strictly isolated in `users/{uid}/private/info`, accessible only by the owner (`uid`) or an authorized admin.
3. Conversations (`conversations/{conversationId}`) have exactly 2 distinct participants (`participantIds.size() == 2`), and only those participants or admins can read or mutate the conversation or its messages.
4. Messages (`conversations/{conversationId}/messages/{messageId}`) require the sender to be a verified member of the parent conversation via `get()`, and `senderId == request.auth.uid`.
5. WebRTC calls (`calls/{callId}`) restrict access strictly to `callerId`, `calleeId`, or admins, and enforce terminal state locking once `status` becomes `ended`, `rejected`, or `missed`.
6. Friend requests, connections, follows, and blocks enforce `request.auth.uid` ownership on creation and prevent self-targeting or spoofing.
7. Admin settings (`admin_settings`) and moderation actions (`reports` resolution, user suspension/verification, `admins` registry) are strictly locked to verified admin accounts (`mohitrana414152@gmail.com` or `admins/{uid}`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Verification Escalation**: Creating `/users/userA` with `isVerified: true` or `accountStatus: 'suspended'`.
2. **Shadow Field Injection on Profile**: Updating `/users/userA` with `{ bio: 'hi', role: 'admin' }`.
3. **PII Cross-Read**: User B attempting `get` on `/users/userA/private/info`.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` creating `/users/userA`.
5. **Sender Spoofing in Chat**: User B creating a message in `/conversations/userA_userB/messages/msg1` with `senderId: 'userA'`.
6. **Non-Participant Eavesdropping**: User C attempting `get` or `list` on `/conversations/userA_userB/messages`.
7. **Terminal Call Tampering**: User A attempting to change a `calls/{callId}` document from `status: 'ended'` back to `status: 'active'`.
8. **Notification Spoofing**: User B creating `/notifications/n1` for User C with `actorUid: 'userA'`.
9. **Oversized ID Poisoning**: Creating `/reports/<150-char-invalid-id>` with non-alphanumeric characters.
10. **Blanket User List Scraping of Suspended Accounts**: Non-admin user running an unfiltered query against `/users` without `accountStatus == 'active'`.
11. **Admin Setting Tampering**: Non-admin user updating `/admin_settings/rtc` to inject a rogue TURN server.
12. **Client Timestamp Forgery**: Creating `/friend_requests/fr1` with a backdated `createdAt` not equal to `request.time`.
