// Phase 0 Security Rules Verification Specification for BharatConnect
// Verifies that all "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Self-Verification Escalation',
    path: 'users/attackerUid',
    operation: 'create',
    auth: { uid: 'attackerUid', email_verified: true },
    payload: {
      uid: 'attackerUid',
      fullName: 'Attacker',
      username: 'attacker1',
      usernameLower: 'attacker1',
      ageVerified18Plus: true,
      country: 'India',
      state: 'Delhi',
      district: 'New Delhi',
      city: 'New Delhi',
      language: 'Hindi',
      isOnline: true,
      isVerified: true, // MUST FAIL
      accountStatus: 'active',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Shadow Field Injection on Profile Update',
    path: 'users/userA',
    operation: 'update',
    auth: { uid: 'userA', email_verified: true },
    payload: { bio: 'Updated', isAdmin: true }, // MUST FAIL
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. PII Cross-Read on Private Subdocument',
    path: 'users/userA/private/info',
    operation: 'get',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Unverified Email Write',
    path: 'users/userA',
    operation: 'create',
    auth: { uid: 'userA', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Sender Spoofing in Chat',
    path: 'conversations/userA_userB/messages/msg1',
    operation: 'create',
    auth: { uid: 'userB', email_verified: true },
    payload: {
      senderId: 'userA', // Spoofed! MUST FAIL
      participantIds: ['userA', 'userB'],
      type: 'text',
      text: 'Spoofed message',
      readBy: ['userB'],
      deletedForAll: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Non-Participant Eavesdropping on Messages',
    path: 'conversations/userA_userB/messages/msg1',
    operation: 'get',
    auth: { uid: 'userC', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Terminal Call State Tampering',
    path: 'calls/call1',
    operation: 'update',
    auth: { uid: 'userA', email_verified: true },
    existingStatus: 'ended',
    payload: { status: 'active' }, // MUST FAIL
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Notification Actor Spoofing',
    path: 'notifications/notif1',
    operation: 'create',
    auth: { uid: 'userB', email_verified: true },
    payload: {
      userId: 'userC',
      actorUid: 'userA', // Spoofed! MUST FAIL
      type: 'message',
      title: 'Hi',
      body: 'Spoof',
      read: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Oversized / Invalid Path ID Poisoning',
    path: 'reports/' + 'x'.repeat(150),
    operation: 'create',
    auth: { uid: 'userA', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Suspended Account Scraping via Unfiltered List',
    path: 'users',
    operation: 'list',
    auth: { uid: 'userA', email_verified: true },
    query: 'unfiltered', // MUST FAIL without accountStatus == active
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Non-Admin TURN Config Tampering',
    path: 'admin_settings/rtc',
    operation: 'update',
    auth: { uid: 'userA', email_verified: true },
    payload: { turnUrls: 'turn:evil.example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Client Timestamp Forgery',
    path: 'friend_requests/fr1',
    operation: 'create',
    auth: { uid: 'userA', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' }, // != request.time
    expected: 'PERMISSION_DENIED',
  },
];
