# 19 · Voice & UI copy · صوت ديوان وكتابة النصوص

Use these English and Arabic copy rules for all [workspace styles](diwan/workspaces.md). Keep labels and action semantics stable when an agent changes layout or typography.

Rules for every user-facing string: UI labels, buttons, Diwan's chat messages, notifications, emails, errors and empty states, in **English and Arabic**. They apply to people and to agents. If a string breaks a rule here, fix the string.

Terms come from the [glossary](glossary.md). This file covers how we write; the glossary covers which words we use.

## 1. Principles (both languages)

1. **Sound like a person.** Write the way a calm, capable colleague talks: short, clear and friendly. Read the string aloud. If it sounds like a manual, a machine or a translation, rewrite it.
2. **Say the useful thing first.** Lead with the outcome or the action. Put the reason after it.
3. **One idea per sentence.** Most sentences are under 20 words. Diwan's chat messages are 1–3 sentences.
4. **Be specific.** Use real nouns ("this Mac", "Home", "4 attempts left"). Avoid vague words like "item", "entity" or "operation".
5. **No hype, no blame, no filler.** Don't use "seamlessly", "powerful", "simply" or "oops". Errors say what happened and what to do next, never "invalid input".
6. **Write each language natively.** Arabic is never a word-for-word translation of English, and English is never a translation of Arabic. Write each string to say the same thing the way a native speaker would.
7. **Same meaning, same facts.** Both languages carry the same information, numbers, actions and order of steps, even when the sentences are built differently.
8. **Consistent terms.** Use exactly one term per concept, from the glossary. Never alternate between synonyms.

## 2. Voices

| Who speaks | Where | Person | Example (EN) | Example (AR) |
|---|---|---|---|---|
| **Diwan** (the assistant) | Conversation layout, Ask the assistant, chat bubbles | First person: "I" | "I can’t reach that address." | «لم أتمكّن من الوصول إلى هذا العنوان.» |
| **The product** | Titles, labels, helpers, buttons, step pages | Neutral, addressing the owner as "you" | "Create your owner account" | «أنشئ حساب المالك» |
| **The owner's answers** | Quick replies, "You" bubbles | The owner's own words | "On this Mac" | «على جهاز Mac هذا» |

Diwan never says "we". The product never says "I".

## 3. English

- **Variant:** British English spelling (colour, customise, cancelled, organise). Use the same spelling everywhere.
- **Case:** sentence case for titles, buttons and labels ("Create your first workspace", "Skip for now"). Overlines and section headers are short labels written in capitals ("STEP 2 OF 4", "PROTECTED"). Arabic has no capitals, so Arabic overlines are written normally.
- **Contractions:** use them (you’ll, can’t, I’ve). They sound human.
- **Buttons:** start with a verb and name the result: "Create workspace", "Set up Touch ID", "Use password". Never use "OK", "Submit", "Yes" or "Click here".
- **Punctuation:** curly quotes (“ ” ’), en dash for ranges (09:00–18:00), em dash only for a real aside, at most one per sentence. No exclamation marks except in a real celebration, and at most one per screen. No full stop on buttons, labels or single-line helpers; use full stops in sentences and chat messages.
- **Numbers:** digits for everything (2 minutes, 10 codes). Use the 24-hour clock in data (09:00); "9 to 6" is fine in a conversational answer.
- **Words to avoid:** utilise, leverage, functionality, in order to, please note, kindly, successfully (just say it's done), invalid, error occurred.

## 4. Arabic · العربية

- **Variant:** Modern Standard Arabic (العربية الفصحى المعاصرة) that any Arabic reader understands. Use no dialect and no regional words or spellings, Gulf, Levantine, Egyptian or Maghrebi. Keep it simple, the language of a well-written modern app or a good newspaper, never classical or ornate.
- **Write Arabic, not translated English.** Rebuild the sentence in Arabic order and idiom. Common calques to avoid:
  | Avoid (calque) | Write |
  |---|---|
  | «الالتزام والدفع» (commit & push) | «حفظ التغييرات ودفعها» |
  | «قم بإنشاء…» / «قم بالنقر…» | «أنشئ…» / «انقر…» |
  | «يتم حفظ…» (يتمّ + masdar) | «يُحفظ…» or an active verb |
  | «كخيار احتياطي» | «خيارًا احتياطيًا» |
  | «الشحن» (shipping) | «التسليم» |
  | «ما يحتاجني» | «ما يحتاج إليّ» |
  | «بدل كتابة» | «بدلًا من كتابة» |
- **Buttons:** use a verbal noun (مصدر) for actions: «متابعة»، «رجوع»، «إنشاء مساحة العمل»، «إعداد Touch ID»، «استخدام كلمة المرور». The exceptions are the owner's own answers (quick replies) and a few warm first-run calls to action («لنبدأ»), which may use the imperative or a first-person phrase.
- **Addressing the owner:** use the second person singular. Default to masculine forms, which are the standard UI register, and prefer neutral constructions where they read naturally (nouns and verbal nouns instead of imperatives on buttons and labels). Never mix forms within a screen.
- **Spelling:** write tanwīn al-fatḥ on the letter before the alif (دائمًا، لاحقًا، شيئًا). Write hamzat al-qaṭʿ (أ، إ). Write «ى» and «ي» correctly. Use shadda only where it prevents a misreading (تحقّق، الإعداد).
- **Punctuation:** Arabic comma «،», semicolon «؛» and question mark «؟». Use «» for quoted names («المنزل»). Never use English quotes in Arabic text.
- **Numbers and times:** Western digits (0–9), as in [16 §4](16-conventions.md). Write ranges with an en dash (09:00–18:00) and wrap them in bidi isolation in code. In the Arabic catalog, every Latin, code or symbol example inside a sentence (Telegram, 09:30, <50, a–f, https://) is wrapped in U+2066 … U+2069 so it reads left to right; a test fails on any run left bare.
- **Numbers with units** *(confirmed by the owner on 11 November 2026)*. One rule for every Arabic surface: **write the number first and its unit after it, as Arabic is read, and let one formatter produce it.**
  | Kind | Write | Not | Why |
  |---|---|---|---|
  | Percentage | «84%» | «%84»، «٨٤٪» | Western digits, the sign straight after the number with no space. The formatter adds the marks that keep the sign on the number's right |
  | Duration | «2 س 40 د»، «1 د 4 ث» | «2h 40m»، «40 د 2 س» | Number, a space, the short Arabic unit; the larger unit first |
  | Data size | «412 كيلوبايت»، «18.4 غيغابايت» | «412 KB»، «KB 412» | The unit is a word, so it is written in Arabic like any other word |
  | Money | «$0.42» | «0.42 US$»، «0.42 دولار» | Amounts are in US dollars across the product; keep the symbol before the number and isolate the whole amount so it reads left to right |
  | Counts | «42 خطوة»، «ملفان» | «42 خطوات» | The noun follows the number and takes the Arabic plural form for that number, from the catalog's plural rules |
  | Signed numbers and diffs | «+182 −41» | «182+» | Isolated left to right, with a real minus sign (−) |
  | Large numbers | «168,400» | «168.400»، «١٦٨٬٤٠٠» | Western digits with a comma for thousands and a point for decimals |

  A number that is part of an identifier (AJR-142, v1.4.0, 192.168.1.20, SHA256:9f2c…) is not a quantity: it stays exactly as it is, isolated left to right.

  **In code:** never build these strings by hand. Format through `@diwan/i18n` with the locale from `intlLocale(locale)` (`ar-u-nu-latn`), which already gives «84%» with its direction marks and «4 د» for a duration. Two results of the platform formatter are deliberately **not** used: it writes money as «0.42 US$», and it is the reason money has its own helper. A test should hold one fixture for each row above in both languages (DIW-858).
- **A line that starts with a Latin name or key:** an Arabic line such as «AJR-142 · مكتمل» or «Touch ID · 10 رموز» must still start from the right. Left alone, the text engine sees the Latin word first and lays the whole line out left to right. In the app, the element's direction (`dir="rtl"`) settles it; in a string that has no element of its own, and in Figma, start the line with a right-to-left mark (U+200F). Code, paths, diffs and the terminal are the exception: they are left to right on purpose.
- **Arabic letters next to Latin:** never join an Arabic prefix to a Latin word (write «وفحوص CI», not «وCI»). Bidi rendering breaks the joined form.
- **Project names:** sample projects have an Arabic display name used on every Arabic surface: Ajrly «أجرلي», Auvra «أوفرا». Their slugs, repo paths and task keys stay Latin (`ajrly`, `nasraldin/ajrly`, AJR-142).
- **Latin inside Arabic:** product names, platforms and code stay in Latin: Touch ID, Mac, iPad, iPhone, Tailscale, Secure Enclave, CI, `main`, URLs, emails, codes. Write «جهاز Mac هذا», never «الـMac». Nothing else in an Arabic screen may be in English. The only exception is a control that offers to switch to English («Talk to me in English»), which is written in that language on purpose.
- **Length:** Arabic lines are taller, so keep helpers to one line and descriptions to two lines at the designed width.

## 5. Patterns

| Situation | English | Arabic |
|---|---|---|
| Done confirmation (chat) | “Saved. ✓ Your account is ready.” | «تم الحفظ. ✓ حسابك جاهز.» |
| Error (what + next step) | “Can’t reach this address. Is Tailscale running on both machines?” | «تعذّر الوصول إلى العنوان. هل يعمل Tailscale على الجهازين؟» |
| In progress | “Checking connection…” | «جارٍ التحقّق من الاتصال…» |
| Skip | “Skip for now” | «ليس الآن» |
| Locked action | “Locked in every preset. Only you can unlock them in Settings › Policies.” | «مقفلة في جميع الإعدادات المسبقة، ولا يفتحها غيرك من الإعدادات › السياسات.» |
| Recommendation tag | “Recommended” | «موصى به» |

## 6. Checklist before you commit a string

- [ ] Read it aloud in each language. Does it sound like a person said it?
- [ ] Arabic: is it Modern Standard Arabic with no dialect and no calques? Would an Arabic editor accept it without rewriting?
- [ ] Glossary terms are used, the same way everywhere.
- [ ] Buttons follow the verb (EN) or verbal-noun (AR) rule.
- [ ] Punctuation, digits and quotes follow §3 and §4.
- [ ] No English left on an Arabic screen except the allowed Latin names in §4.
- [ ] It fits the designed width in both languages.
