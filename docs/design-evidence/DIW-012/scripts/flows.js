// ===== Flow specs (DIW-012) =====
// Source ids are the EN·Light frames and layers; the builder finds the EN·Dark, AR·Light and AR·Dark
// siblings by name and the matching layers by name and (mirrored) position. See proto-lib.js.
// Every flow runs end to end. Frames whose id starts with 38x (desktop) or 9x (iOS) are the flow states
// drawn for DIW-012 from existing frames and library parts (compose-lib.js); the rest are the screen rows.

// Diwan — Desktop App (hSP2B27tqrvRslqODuVMeU), page "Flows & Prototype" (1:12)
const DESKTOP = {
  F0: { key:'F0', title:'First run', platform:'Desktop', page:'1:12', steps:[
    { src:'46:1604', hots:[ { node:'46:1668', to:1 }, { node:'46:1681', to:{ step:1, lang:'other' } } ] }, // 1 A1 Welcome: Let’s start / switch language
    { src:'47:2234', hots:[ { node:'47:2487', to:2 } ] },                       // 2 A2 Asking: On this Mac
    { src:'47:3545', after:{ ms:1500, to:3 } },                                 // 3 A2 Answered
    { src:'49:7813', hots:[ { node:'49:8144', to:4 } ] },                       // 4 B1 Owner account: Continue
    { src:'50:10856', hots:[ { node:'50:11082', to:5 }, { node:'50:11023', to:5 } ] }, // 5 B1b Touch ID offer
    { src:'50:11975', after:{ ms:1500, to:6 } },                                // 6 B1b Waiting for the sensor
    { src:'50:16653', hots:[ { node:'50:16831', to:7 } ] },                     // 7 B1c Recovery codes: download or copy
    { src:'50:17826', hots:[ { node:'50:18085', to:8 } ] },                     // 8 B1c Saved: Continue
    { src:'51:15284', hots:[ { node:'51:15445', to:9 }, { node:'51:15550', to:9 } ] }, // 9 B2 Working hours
    { src:'51:16587', hots:[ { node:'51:16780', to:10 }, { node:'51:16873', to:10 } ] }, // 10 B2 How much to hear: Balanced
    { src:'52:17032', hots:[ { node:'52:17187', to:11 }, { node:'52:17359', to:11 } ] }, // 11 B3 Workspace “Home”
    { src:'53:18277', hots:[ { node:'53:18444', to:12 }, { node:'53:18820', to:12 } ] }, // 12 B3b Go with Balanced / Create “Home”
    { src:'53:20913', after:{ ms:2000, to:13 } },                               // 13 B3b Creating
    { src:'66:2726', hots:[ { node:'66:2864', to:14 } ] },                      // 14 S14 C1 This machine: Save and continue
    { src:'66:4507', hots:[ { node:'66:4673', to:15 } ] },                      // 15 S14 Assistant joins, C2: Continue
    { src:'67:7818', hots:[ { node:'67:8542', to:16 } ] },                      // 16 S14 C3 Agent accounts: Save account
    { src:'67:10247', hots:[ { node:'67:10592', to:17 } ] },                    // 17 S14 C4 Code hosts: Install GitHub App
    { src:'67:14785', hots:[ { node:'67:14892', to:18 } ], keys:[ { keys:[91,74], to:18 } ] }, // 18 S14 C5 First project: Ask Diwan
    { src:'386:15289', hots:[ { node:'386:15604', to:19, ar:'فتح المسودة' } ] },                  // 19 C5 asked the Assistant (new): Open the draft
    { src:'386:25471', hots:[ { node:'386:25517', to:20 } ] },                  // 20 S15 D7 Review, Home (new): Create project
    { src:'386:27147', after:{ ms:2500, to:21 } },                              // 21 S15 Provisioning, Home (new)
    { src:'386:28639', hots:[ { node:'386:28734', to:22 } ] },                  // 22 S15 Ready, Home (new): Open the board
    { src:'386:47514' } ],                                                      // 23 S02 Ajrly empty board, Home (new)
    gap:'' },
  F1: { key:'F1', title:'Idea to running tasks', platform:'Desktop', page:'1:12', steps:[
    { src:'79:15', hots:[ { name:'Toolbar Search', to:1 } ], keys:[ { keys:[91,75], to:1 } ] }, // 1 Home: ⌘K
    { src:'119:41245', hots:[ { node:'119:41396', to:2, ar:'تخطيط ميزة' } ] },                   // 2 S10 palette: Plan a feature…
    { src:'385:17993', hots:[ { node:'385:18082', to:3 } ] },                   // 3 Plan a feature dialog (new): Plan this
    { src:'120:153986', after:{ ms:2500, to:4 } },                              // 4 S11 Drafting
    { src:'120:2097', hots:[ { node:'120:2274', to:5 } ] },                     // 5 S11 Review: Accept all
    { src:'120:10851', hots:[ { node:'I120:11070;78:977', to:6 } ] },           // 6 S11 Accepted: Open board
    { src:'385:31796', after:{ ms:2500, to:7 } },                               // 7 Board, plan accepted (new)
    { src:'385:34596', hots:[ { node:'385:34603', to:8 } ] },                   // 8 Board, two runs started (new): Home
    { src:'385:46525' } ],                                                      // 9 Home, Running now (new)
    gap:'' },
  F7: { key:'F7', title:'Ask Diwan', platform:'Desktop', page:'1:12', steps:[
    { src:'79:15', hots:[ { name:'Ask Diwan Button', to:1 } ], keys:[ { keys:[91,74], to:1 } ] }, // 1 Home: ⌘J
    { src:'77:15', hots:[ { node:'77:353', to:2 } ] },                          // 2 S16 Empty: ask
    { src:'383:24567', hots:[ { node:'383:24850', to:3 } ] },                   // 3 Why is AJR-142 blocked (new): Give it to Codex
    { src:'384:25419', hots:[ { node:'I384:25470;87:1017', to:4 } ] },          // 4 Confirmation card (new): Give to Codex
    { src:'384:26491', hots:[ { node:'384:26550', to:5 } ] },                   // 5 Given to Codex (new): ask again later
    { src:'384:27645' } ],                                                      // 6 Later, answered by Codex · Claude back at 14:00 (new)
    gap:'' }
};

// Diwan — iOS & iPadOS (QdwuJKU1XuAwM1mKcXFUMS), page "Flows & Prototype" (1:13). Hotspot ids: see build log.
const IOS = {
  F2: { key:'F2', title:'Agent asks a question', platform:'iPhone', page:'1:13', steps:[
    { src:'34:4655', hots:[ { node:'34:4699', to:1, trigger:'longpress' } ] },  // 1 Lock screen: long-press Builder’s question
    { src:'34:5202', hots:[ { node:'34:5220', to:2 } ] },                       // 2 Question notification: tap Reply
    { src:'92:836', hots:[ { node:'92:845', to:3 } ] },              // 3 Reply typed “Soft delete” (new): send
    { src:'92:992', hots:[ { frame:true, to:4 } ] },                            // 4 Lock screen, question gone (new): open Diwan
    { src:'92:6154', hots:[ { node:'92:6164', to:5 } ] },             // 5 Inbox, answered from the notification (new)
    { src:'92:9290' } ],                                                        // 6 Run on AJR-142 resumed (new)
    gap:'' },
  F3: { key:'F3', title:'Approve a merge', platform:'iPhone', page:'1:13', steps:[
    { src:'34:4655', hots:[ { node:'34:4673', to:1 } ] },
    { src:'22:81', hots:[ { node:'I22:295;408:1442;80:68753', to:2 }, { node:'22:295', to:2, trigger:'drag' }, { node:'I22:295;92:1212', to:3 } ] },
    { src:'22:727', hots:[ { node:'I22:934;92:1232', to:3 } ] },
    { src:'22:1502', after:{ ms:1200, to:4 } },
    { src:'22:2023', hots:[ { node:'I22:2078;92:881', to:5 } ] },                 // 5 Approved, “Merged #48 into main”: Board tab
    { src:'92:16267' } ],                                                       // 6 Board on Done with AJR-142 (new)
    gap:'' },
  F7: { key:'F7', title:'Ask Diwan', platform:'iPhone', page:'1:13', steps:[
    { src:'14:500', hots:[ { node:'I14:597;92:900', to:1, tr:'up' } ] },        // 1 Home: Ask beside the tab bar
    { src:'25:2934', hots:[ { node:'25:3031', to:2 } ] },                       // 2 Ask · Empty: ask
    { src:'90:1982', hots:[ { node:'90:2402', to:3 } ] },                       // 3 Why is AJR-142 blocked (new): Give it to Codex
    { src:'90:2418', hots:[ { node:'I90:2429;87:1017', to:4 } ] },              // 4 Confirmation card (new): Give to Codex
    { src:'90:2750', hots:[ { node:'90:2774', to:5 } ] },                       // 5 Given to Codex (new): ask again later
    { src:'90:3170' } ],                                                        // 6 Later, answered by Codex · Claude back at 14:00 (new)
    gap:'' },
  F7L: { key:'F7', title:'Ask Diwan', platform:'iPad landscape', page:'1:13', steps:[
    { src:'49:7245', hots:[ { node:'49:7392', to:1 } ] },
    { src:'57:77533', hots:[ { node:'57:77764', to:2 } ] },
    { src:'90:29805', hots:[ { node:'90:30961', to:3 } ] },
    { src:'90:31093', hots:[ { node:'I90:32154;87:1017', to:4 } ] },
    { src:'90:32253', hots:[ { node:'90:32298', to:5 } ] },
    { src:'90:33525' } ], gap:'' },
  F7P: { key:'F7', title:'Ask Diwan', platform:'iPad portrait', page:'1:13', steps:[
    { src:'49:8014', hots:[ { node:'49:8154', to:1 } ] },
    { src:'57:78506', hots:[ { node:'57:78737', to:2 } ] },
    { src:'90:34629', hots:[ { node:'90:35777', to:3 } ] },
    { src:'90:35909', hots:[ { node:'I90:36962;87:1017', to:4 } ] },
    { src:'90:37061', hots:[ { node:'90:37106', to:5 } ] },
    { src:'90:38325' } ], gap:'' }
};
