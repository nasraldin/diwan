import {
  CapsuleButton,
  ChatBubble,
  ChoiceCard,
  ChoiceCardGroup,
  Composer,
  FieldStatus,
} from "@diwan/ui";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useT } from "../i18n.js";
import { SPRING_SNAPPY } from "../motion.js";
import { GuidedWindow, timeLeftKey, useSay } from "./chrome.js";
import { ConversationPanel, hasPanel } from "./conversation-panel.js";
import type { LayoutProps } from "./first-run.js";
import { STEP_NUMBER } from "./flow.js";
import { flowOwnsKey } from "./keys.js";
import {
  type Aside,
  type Message,
  NAME_REPLIES,
  type ReplyId,
  SHARED,
  type Text,
  interpret,
  pickable,
  transcript,
} from "./transcript.js";
import "./conversation.css";

/**
 * When the flow started, for the “Today 10:24” line. Kept outside the component so switching
 * layouts (which remounts it) keeps the same time.
 */
let startedAt: Date | undefined;

const HEAR = {
  hear_balanced: "balanced",
  hear_needs_me_only: "needs_me_only",
  hear_everything: "everything",
} as const;

/** Text boxes keep their digits and Enter; radios, checkboxes and buttons do not type. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) {
    return !["radio", "checkbox", "button", "submit", "reset"].includes(target.type);
  }
  return target instanceof HTMLTextAreaElement || target.isContentEditable;
}

/**
 * The Conversation layout of first run S12 (default; Figma 47:2226, 48:3675, 49:7805, 50:10848,
 * 50:16645, 51:15276, 52:17024, 53:18269). Diwan asks in a scripted chat derived from the flow
 * state (`transcript.ts`); answers arrive as quick replies or inline choice cards, “Your Diwan
 * so far” fills in the sidebar, and forms open in the inspector panel on the end side. Nothing
 * typed leaves this page: it answers the open question or picks an answer (P2, docs/17 L1–L2).
 */
export function ConversationLayout({
  state,
  actions,
  toolbar,
  controlPlane,
  onSignIn,
  onSkipSetup,
  shell = true,
  asides: controlledAsides,
  onAside,
}: Readonly<
  LayoutProps & {
    asides?: readonly Aside[];
    onAside?: (aside: Aside) => void;
  }
>): React.JSX.Element {
  const { t, intl, locale } = useT();
  const say = useSay();
  const [localAsides, setLocalAsides] = useState<readonly Aside[]>([]);
  const asides = controlledAsides ?? localAsides;
  const [draft, setDraft] = useState("");
  const [time] = useState(() => (startedAt ??= new Date()));

  const messages = useMemo(() => transcript(state, asides), [state, asides]);
  const panel = hasPanel(state);
  const options = useMemo(
    () => pickable(messages).map((reply) => ({ id: reply.id, label: say(reply.text) })),
    [messages, say],
  );
  const last = messages.at(-1);
  const prominent = last?.kind === "replies" && !last.disabled ? last.replies[0] : undefined;

  const { dispatch } = actions;
  const step = state.step;
  const aside = useCallback(
    (you: Text | null, ...assistant: Text[]) => {
      const entry: Aside = { step, you, assistant };
      if (onAside !== undefined) onAside(entry);
      else setLocalAsides((current) => [...current, entry]);
    },
    [onAside, step],
  );

  const pick = useCallback(
    (id: ReplyId) => {
      switch (id) {
        case "this_mac":
        case "use_this_mac":
          void actions.useThisMac();
          return;
        case "server":
          dispatch({ type: "choose_where", where: "server" });
          return;
        case "continue_server":
          void actions.useServer();
          return;
        case "check_again":
          void actions.checkServer();
          return;
        case "sign_in":
          void actions.useServer().then((next) => {
            if (next === "sign_in") onSignIn();
          });
          return;
        case "different_server":
          dispatch({ type: "server_input", value: "" });
          setDraft("");
          return;
        case "touch_id":
          void actions.setUpTouchId();
          return;
        case "skip_touch_id":
          void actions.skipTouchId();
          return;
        case "hours_sun_thu":
        case "hours_mon_fri":
          dispatch({
            type: "about",
            change: {
              days: id === "hours_sun_thu" ? "sun_thu" : "mon_fri",
              start: "09:00",
              end: "18:00",
            },
          });
          dispatch({ type: "hours_answered" });
          return;
        case "hours_custom":
          dispatch({ type: "about", change: { days: "custom" } });
          dispatch({ type: "hours_answered" });
          return;
        case "hear_balanced":
        case "hear_needs_me_only":
        case "hear_everything":
          // The picked value goes with the save: the state read inside it is the one before.
          void actions.saveAbout({ hear: HEAR[id] });
          return;
        case "name_home":
        case "name_work":
        case "name_personal":
          dispatch({ type: "workspace", change: { name: t(NAME_REPLIES[id]) } });
          dispatch({ type: "workspace_named" });
          return;
        case "go_with":
          void actions.createWorkspace();
          return;
        case "explain":
          aside(
            { key: "firstRun.chat.freedom.explain" },
            { key: "firstRun.chat.freedom.explanation" },
          );
          return;
        case "stricter":
          dispatch({ type: "workspace", change: { preset: "supervised" } });
          aside(
            { key: "firstRun.chat.freedom.stricter" },
            { key: "firstRun.chat.freedom.madeStricter" },
          );
          return;
      }
    },
    [actions, dispatch, onSignIn, t, aside],
  );

  // A2 server: a typed address is checked once the flow holds it (`checkServer` reads the state).
  const checkTyped = useRef<string | null>(null);
  useEffect(() => {
    if (checkTyped.current !== null && state.serverInput === checkTyped.current) {
      checkTyped.current = null;
      void actions.checkServer();
    }
  }, [state, actions]);

  // Unreachable: the composer gets the address back, to fix and send again (48:6501).
  const latestInput = useRef(state.serverInput);
  latestInput.current = state.serverInput;
  const serverState = state.server.state;
  useEffect(() => {
    if (serverState === "unreachable") setDraft(latestInput.current);
  }, [serverState]);

  const send = (typed: string) => {
    const intent = interpret(state, typed, options);
    setDraft("");
    switch (intent.kind) {
      case "reply":
        pick(intent.id);
        return;
      case "name":
        dispatch({ type: "give_name", fullName: intent.value });
        return;
      case "server":
        checkTyped.current = intent.value;
        dispatch({ type: "server_input", value: intent.value });
        return;
      case "workspace":
        dispatch({ type: "workspace", change: { name: intent.value } });
        dispatch({ type: "workspace_named" });
        return;
      case "unknown":
        // During the account steps what was typed is neither shown nor kept (it may be a
        // password typed in the wrong box).
        if (intent.echo) aside({ literal: typed.trim() }, { key: "firstRun.chat.unknown" });
        else aside(null, { key: "firstRun.chat.unknownPrivate" });
        return;
    }
  };

  // Digits 1–9 pick an answer and ↵ the default one, unless focus is in a text box.
  const keys = useRef({ options, prominent, pick });
  keys.current = { options, prominent, pick };
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target) || !flowOwnsKey(event)) return;
      const { options: now, prominent: first, pick: choose } = keys.current;
      if (/^[1-9]$/u.test(event.key)) {
        const option = now[Number(event.key) - 1];
        if (option === undefined) return;
        event.preventDefault();
        choose(option.id);
        return;
      }
      const onControl =
        event.target instanceof Element &&
        event.target.closest("button, a, input, select, [role='button']") !== null;
      if (event.key === "Enter" && first !== undefined && !onControl) {
        event.preventDefault();
        choose(first.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // The newest message and the answers stay in view above the composer: a new message, a
  // language switch, the panel opening or a reflow (a font arriving, the window resized) all
  // anchor the log at the bottom again, unless the owner has scrolled up to read.
  const scroller = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const anchor = useCallback(() => {
    const element = scroller.current;
    if (element === null) return;
    element.scrollTop = element.scrollHeight;
    atBottom.current = true;
  }, []);
  useLayoutEffect(anchor, [messages, locale, panel, anchor]);
  useEffect(() => {
    const element = scroller.current;
    const content = log.current;
    if (element === null || content === null) return;
    const observer = new ResizeObserver(() => {
      if (atBottom.current) anchor();
    });
    observer.observe(element);
    observer.observe(content);
    return () => {
      observer.disconnect();
    };
  }, [anchor]);
  const onScroll = () => {
    const element = scroller.current;
    if (element === null) return;
    atBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight <= 4;
  };

  // The composer has focus on arrival, unless the B1 form is open (it takes the focus).
  const composerInput = useRef<HTMLInputElement>(null);
  const formOpen = state.step === "owner" && state.nameGiven;
  const arrivedWithForm = useRef(formOpen);
  useEffect(() => {
    if (!arrivedWithForm.current) composerInput.current?.focus();
  }, []);
  // ↵ on an empty composer picks the default answer: from the input or the Send button, so the
  // listener sits on the composer's box (a native one: the box itself is not interactive).
  const composerBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = composerBox.current;
    if (box === null) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (
        event.key !== "Enter" ||
        event.metaKey ||
        draft.trim() !== "" ||
        prominent === undefined
      ) {
        return;
      }
      event.preventDefault();
      pick(prominent.id);
    };
    box.addEventListener("keydown", onKey);
    return () => {
      box.removeEventListener("keydown", onKey);
    };
  }, [draft, prominent, pick]);

  const clock = new Intl.DateTimeFormat(intl, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(time);

  const render = (message: Message, i: number) => {
    const itemKey = `${message.kind}-${String(i)}`;
    switch (message.kind) {
      case "time":
        return (
          <motion.p
            key={itemKey}
            className="dw-chat__time"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.24 }}
          >
            {t("firstRun.chat.today", { time: clock })}
          </motion.p>
        );
      case "assistant":
        return (
          <motion.div
            key={itemKey}
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={SPRING_SNAPPY}
          >
            <ChatBubble
              sender="assistant"
              showAvatar={message.avatar}
              senderLabel={t("firstRun.chat.assistantSaid")}
            >
              {say(message.text)}
            </ChatBubble>
          </motion.div>
        );
      case "you":
        return (
          <motion.div
            key={itemKey}
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={SPRING_SNAPPY}
          >
            <ChatBubble sender="owner" senderLabel={t("firstRun.chat.youSaid")}>
              {say(message.text)}
            </ChatBubble>
          </motion.div>
        );
      case "where":
        return (
          <motion.div
            key={itemKey}
            className="dw-chat__inline"
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={SPRING_SNAPPY}
          >
            <ChoiceCardGroup label={t("firstRun.where.title")} className="dw-chat__cards">
              <ChoiceCard
                name="dw-chat-where"
                value="this_mac"
                checked={message.selected === "this_mac"}
                disabled={!message.active}
                onChange={() => {
                  pick("this_mac");
                }}
                icon="Laptop"
                title={t(SHARED.thisMac)}
                description={t(SHARED.thisMacDescription)}
                tag={t(SHARED.recommended)}
                shortcut={message.active ? "1" : undefined}
              />
              <ChoiceCard
                name="dw-chat-where"
                value="server"
                checked={message.selected === "server"}
                disabled={!message.active}
                onChange={() => {
                  pick("server");
                }}
                icon="Server"
                title={t(SHARED.server)}
                description={t(SHARED.serverDescription)}
                shortcut={message.active ? "2" : undefined}
              />
            </ChoiceCardGroup>
          </motion.div>
        );
      case "status":
        return (
          <motion.div
            key={itemKey}
            className="dw-chat__inline"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SNAPPY}
          >
            <FieldStatus state={message.tone} message={say(message.text)} />
          </motion.div>
        );
      case "replies":
        return (
          <motion.fieldset
            key={itemKey}
            className="dw-chat__inline dw-chat__replies"
            aria-label={t("firstRun.chat.answers")}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SNAPPY}
          >
            {message.replies.map((reply, n) => (
              <motion.div
                key={reply.id}
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ ...SPRING_SNAPPY, delay: n * 0.04 }}
                {...(message.disabled ? {} : { whileHover: { y: -1 }, whileTap: { scale: 0.97 } })}
              >
                <CapsuleButton
                  variant={n === 0 ? "Prominent" : "Glass"}
                  size="MD"
                  shortcut={n === 0 ? "↵" : String(n + 1)}
                  disabled={message.disabled}
                  onClick={() => {
                    pick(reply.id);
                  }}
                >
                  {say(reply.text)}
                </CapsuleButton>
              </motion.div>
            ))}
          </motion.fieldset>
        );
    }
  };

  const pageBody = (
    <>
      <main className="dw-chat" data-panel={panel || undefined}>
        <div className="dw-chat__column">
          <div className="dw-chat__scroll" ref={scroller} onScroll={onScroll}>
            <div className="dw-chat__log" ref={log} role="log" aria-label={t("firstRun.chat.log")}>
              {messages.map((message, index) => render(message, index))}
            </div>
          </div>
          <div className="dw-chat__composer" ref={composerBox}>
            <Composer
              value={draft}
              onChange={setDraft}
              onSubmit={send}
              placeholder={t("firstRun.chat.placeholder")}
              label={t("firstRun.chat.message")}
              sendLabel={t("firstRun.chat.send")}
              hint={t("firstRun.chat.hint")}
              inputRef={composerInput}
            />
          </div>
        </div>
      </main>
      <AnimatePresence>
        {panel && (
          <ConversationPanel
            key="inspector-panel"
            state={state}
            actions={actions}
            controlPlane={controlPlane}
          />
        )}
      </AnimatePresence>
    </>
  );
  if (!shell) return pageBody;
  return (
    <GuidedWindow
      toolbar={toolbar}
      step={Math.max(1, STEP_NUMBER[state.step])}
      subtitle={t(timeLeftKey(STEP_NUMBER[state.step]))}
      state={state}
      page="conversation"
      controlPlane={controlPlane}
      onRetryControlPlane={() => {
        void actions.retryControlPlane();
      }}
      onGoToStep={actions.goToStep}
      {...(onSkipSetup === undefined ? {} : { onSkipSetup })}
    >
      {pageBody}
    </GuidedWindow>
  );
}
