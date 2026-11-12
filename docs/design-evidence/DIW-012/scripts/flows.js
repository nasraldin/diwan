// ===== Flow specs (DIW-012) =====
// Source ids are the EN·Light frames and layers; the builder finds the EN·Dark, AR·Light and AR·Dark
// siblings by name and the matching layers by name and (mirrored) position. See proto-lib.js.
// Each flow stops at the first step that has no frame (owner decision, 12 November 2026); `gap` says what is missing.

// Diwan — Desktop App (hSP2B27tqrvRslqODuVMeU), page "Flows & Prototype" (1:12)
const DESKTOP = {
  F0: { key:'F0', title:'First run', platform:'Desktop', page:'1:12', steps:[
    { src:'46:1604', hots:[ { node:'46:1668', to:1 }, { node:'46:1681', to:{ step:1, lang:'other' } } ] }, // A1 Welcome: Let’s start / switch language
    { src:'47:2234', hots:[ { node:'47:2487', to:2 } ] },                       // A2 Asking: On this Mac
    { src:'47:3545', after:{ ms:1500, to:3 } },                                 // A2 Answered
    { src:'49:7813', hots:[ { node:'49:8144', to:4 } ] },                       // B1 Owner account: Continue
    { src:'50:10856', hots:[ { node:'50:11082', to:5 }, { node:'50:11023', to:5 } ] }, // B1b Touch ID offer
    { src:'50:11975', after:{ ms:1500, to:6 } },                                // B1b Waiting for the sensor
    { src:'50:16653', hots:[ { node:'50:16831', to:7 } ] },                     // B1c Recovery codes: download or copy
    { src:'50:17826', hots:[ { node:'50:18085', to:8 } ] },                     // B1c Saved: Continue
    { src:'51:15284', hots:[ { node:'51:15445', to:9 }, { node:'51:15550', to:9 } ] }, // B2 Working hours
    { src:'51:16587', hots:[ { node:'51:16780', to:10 }, { node:'51:16873', to:10 } ] }, // B2 How much to hear: Balanced
    { src:'52:17032', hots:[ { node:'52:17187', to:11 }, { node:'52:17359', to:11 } ] }, // B3 Workspace “Home”
    { src:'53:18277', hots:[ { node:'53:18444', to:12 }, { node:'53:18820', to:12 } ] }, // B3b Go with Balanced / Create “Home”
    { src:'53:20913', after:{ ms:2000, to:13 } },                               // B3b Creating
    { src:'66:2726', hots:[ { node:'66:2864', to:14 } ] },                      // S14 C1 This machine: Save and continue
    { src:'66:4507', hots:[ { node:'66:4673', to:15 } ] },                      // S14 Assistant joins, C2: Continue
    { src:'67:7818', hots:[ { node:'67:8542', to:16 } ] },                      // S14 C3 Agent accounts: Save account
    { src:'67:10247', hots:[ { node:'67:10592', to:17 } ] },                    // S14 C4 Code hosts: Install GitHub App
    { src:'67:14785' } ],                                                       // S14 C5 First project
    gap:'C5 said to the Assistant (“Create a private GitHub project called Ajrly, Next.js”) in the Home workspace, S15 filled in by it, D7 Create, provisioning and the Board’s first-feature prompt. The only Assistant-filled draft (09 · S16 · Fills new project) is on the Work workspace’s Home screen with the Node template, and every S15 frame is in the Work workspace.' },
  F1: { key:'F1', title:'Idea to running tasks', platform:'Desktop', page:'1:12', steps:[
    { src:'79:15', hots:[ { name:'Toolbar Search', to:1 } ], keys:[ { keys:[91,75], to:1 } ] }, // Home: ⌘K
    { src:'119:41245' } ],                                                      // S10 palette open
    gap:'New item with the feature written and Plan this. S11 plans a Payments epic (Drafting, Review, Accepted), but no Board shows those tasks in Ready and no Home shows two of them under Running now.' },
  F7: { key:'F7', title:'Ask Diwan', platform:'Desktop', page:'1:12', steps:[
    { src:'79:15', hots:[ { name:'Ask Diwan Button', to:1 } ], keys:[ { keys:[91,74], to:1 } ] }, // Home: ⌘J
    { src:'77:15' } ],                                                          // S16 Empty
    gap:'“Why is AJR-142 blocked?” and its answer with source chips, “Give it to Codex” with its confirmation card, the reassigned task, and “answered by Codex · Claude back at 14:00”. The S16 frames that exist answer other questions (What needs me today?, Pause 3 runs, change request #48).' }
};

// Diwan — iOS & iPadOS (QdwuJKU1XuAwM1mKcXFUMS), page "Flows & Prototype" (1:13)
const IOS = {
  F2: { key:'F2', title:'Agent asks a question', platform:'iPhone', page:'1:13', steps:[
    { src:'34:4655', hots:[ { node:'34:4699', to:1, trigger:'longpress' } ] },  // Lock screen: long-press Builder’s question
    { src:'34:5202' } ],                                                        // Question notification with Reply
    gap:'The reply typed in the notification (“Soft delete”), the AJR-142 run resuming, and the Inbox item marked answered. Home · Answered exists but is reached by answering on Home, not from the notification.' },
  F3: { key:'F3', title:'Approve a merge', platform:'iPhone', page:'1:13', steps:[
    { src:'34:4655', hots:[ { node:'34:4673', to:1 } ] },                       // Lock screen: tap the merge notification
    { src:'22:81', hots:[ { node:'I22:295;408:1442;80:68753', to:2 }, { node:'22:295', to:2, trigger:'drag' }, { node:'I22:295;92:1212', to:3 } ] }, // Medium sheet: evidence / drag up / Approve with Face ID
    { src:'22:727', hots:[ { node:'I22:934;92:1232', to:3 } ] },                // Large sheet with evidence: Approve with Face ID
    { src:'22:1502', after:{ ms:1200, to:4 } },                                 // Face ID
    { src:'22:2023' } ],                                                        // Approved: “Merged #48 into main”
    gap:'AJR-142 moving to Done. No iPhone Board or task frame shows it in Done after the merge.' },
  F7: { key:'F7', title:'Ask Diwan', platform:'iPhone', page:'1:13', steps:[
    { src:'14:500', hots:[ { node:'I14:597;92:900', to:1, tr:'up' } ] },        // Home: Ask button beside the tab bar
    { src:'25:2934' } ],                                                        // Ask · Empty
    gap:'“Why is AJR-142 blocked?” and its answer with source chips, “Give it to Codex” with its confirmation card, the reassigned task, and “answered by Codex”. The Ask frames that exist answer other questions (What needs me today?, Pause everything on Work, Summarise today).' },
  F7L: { key:'F7', title:'Ask Diwan', platform:'iPad landscape', page:'1:13', steps:[
    { src:'49:7245', hots:[ { node:'49:7392', to:1 } ] },
    { src:'57:77533' } ],
    gap:'The same F7 steps as on iPhone, none of them drawn: “Why is AJR-142 blocked?” and its answer with source chips, “Give it to Codex” with its confirmation card, the reassigned task, and “answered by Codex”. The iPad Ask frames that exist answer other questions.' },
  F7P: { key:'F7', title:'Ask Diwan', platform:'iPad portrait', page:'1:13', steps:[
    { src:'49:8014', hots:[ { node:'49:8154', to:1 } ] },
    { src:'57:78506' } ],
    gap:'The same F7 steps as on iPhone, none of them drawn: “Why is AJR-142 blocked?” and its answer with source chips, “Give it to Codex” with its confirmation card, the reassigned task, and “answered by Codex”. The iPad Ask frames that exist answer other questions.' }
};
