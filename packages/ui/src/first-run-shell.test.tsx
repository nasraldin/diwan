import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  CapsuleButton,
  ChatBubble,
  Composer,
  AssistantAvatar,
  GlassIconButton,
  ICONS,
  LayoutSwitch,
  LocaleMenu,
  LogoSymbol,
  ModeMenu,
  PanelHeader,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  SoFarItem,
  StepItem,
  ToolbarControls,
} from "./index.js";

const html = (element: React.JSX.Element) => renderToStaticMarkup(element);
const noop = () => undefined;

describe("Layout Switch", () => {
  it("is a radio group with one tab stop and the library icons", () => {
    const markup = html(
      <LayoutSwitch
        value="step-by-step"
        onChange={noop}
        label="Layout"
        conversationLabel="Conversation"
        stepByStepLabel="Step by step"
      />,
    );
    expect(markup).toContain('role="radiogroup" aria-label="Layout"');
    expect(markup).toMatch(/aria-checked="true" tabindex="0"[^>]*data-value="step-by-step"/);
    expect(markup).toMatch(/aria-checked="false" tabindex="-1"[^>]*data-value="conversation"/);
    expect(markup).toContain(ICONS.Message.d);
    expect(markup).toContain(ICONS.List.d);
    expect(markup).toContain(">Step by step<");
  });
});

describe("Toolbar Controls", () => {
  const props = {
    layout: "conversation",
    onLayoutChange: noop,
    layoutLabel: "Layout",
    conversationLabel: "محادثة",
    stepByStepLabel: "خطوة بخطوة",
    language: "ar",
    languages: [
      { value: "en", nativeName: "English", name: "الإنجليزية" },
      { value: "ar", nativeName: "العربية", name: "العربية" },
    ],
    onLanguageChange: noop,
    languageLabel: "اللغة",
  } as const;

  it("composes Layout · Locale Trigger · More (MD)", () => {
    const markup = html(<ToolbarControls {...props} more={{ label: "More", onClick: noop }} />);
    expect(markup.indexOf("dw-layout-switch")).toBeLessThan(markup.indexOf("dw-locale-menu"));
    expect(markup).toContain('data-size="md" aria-label="More"');
    expect(markup).toContain(ICONS.More.d);
  });

  it("leaves out More when not given", () => {
    expect(html(<ToolbarControls {...props} />)).not.toContain("dw-glass-icon-button");
  });

  it("leaves out the Layout Switch when layout is omitted", () => {
    const markup = html(
      <ToolbarControls
        layoutLabel={props.layoutLabel}
        conversationLabel={props.conversationLabel}
        stepByStepLabel={props.stepByStepLabel}
        language={props.language}
        languages={props.languages}
        onLanguageChange={props.onLanguageChange}
        languageLabel={props.languageLabel}
      />,
    );
    expect(markup).not.toContain("dw-layout-switch");
    expect(markup).toContain("dw-locale-menu");
  });
});

describe("Locale Menu", () => {
  const options = [
    { value: "en", nativeName: "English", name: "English" },
    { value: "ar", nativeName: "العربية", name: "Arabic" },
  ] as const;

  it("is a closed menu button with the globe, the current language's own name and a chevron", () => {
    const markup = html(
      <LocaleMenu value="ar" options={options} onChange={noop} label="Language" />,
    );
    expect(markup).toContain('aria-haspopup="menu" aria-expanded="false"');
    expect(markup).toContain('aria-label="Language: العربية"');
    expect(markup).toContain('<bdi class="dw-locale-menu__current" lang="ar">العربية</bdi>');
    expect(markup).toContain(ICONS.Globe.d);
    expect(markup).toContain(ICONS["Chevron Down"].d);
    expect(markup).not.toContain('role="menu"');
  });
});

describe("Glass Icon Button", () => {
  it("defaults to SM (icon 14) and offers MD (icon 16)", () => {
    expect(html(<GlassIconButton icon="Close" label="Close" />)).toMatch(
      /data-size="sm".*width="14"/,
    );
    expect(html(<GlassIconButton icon="More" label="More" size="MD" />)).toMatch(
      /data-size="md".*width="16"/,
    );
  });
});

describe("Capsule Button", () => {
  it("uses the library sizes MD and LG", () => {
    expect(html(<CapsuleButton>Go</CapsuleButton>)).toContain('data-size="md"');
    expect(
      html(
        <CapsuleButton size="LG" icon="Sparkle">
          Go
        </CapsuleButton>,
      ),
    ).toMatch(/data-size="lg".*width="18"/);
  });

  it("Loading: shows the loading label, hides the key and reports busy", () => {
    const markup = html(
      <CapsuleButton variant="Prominent" shortcut="↵" loading loadingLabel="Working…">
        Continue
      </CapsuleButton>,
    );
    expect(markup).toContain('data-state="loading"');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain(">Working…<");
    expect(markup).not.toContain("Continue");
    expect(markup).not.toContain("dw-capsule-button__shortcut");
  });
});

describe("Logo/Symbol and Diwan Avatar", () => {
  it("uses the production symbol for each size and preserves its accessible name", () => {
    const color = html(<LogoSymbol size={112} />);
    expect(color).toContain("diwan-symbol-color.svg");
    expect(color).toContain('aria-hidden="true"');
    const small = html(<LogoSymbol size={16} label="ديوان" />);
    expect(small).toContain("diwan-symbol-small.svg");
    expect(small).toContain('alt="ديوان"');
    expect(small).not.toContain("aria-hidden");
  });

  it("avatar SM uses the Small symbol and carries its state", () => {
    const markup = html(<AssistantAvatar state="Thinking" />);
    expect(markup).toContain('data-size="sm" data-state="thinking" aria-hidden="true"');
    expect(markup).toContain("diwan-symbol-small.svg");
  });
});

describe("Chat Bubble", () => {
  it("Diwan keeps the avatar slot; the message is isolated with dir=auto", () => {
    const first = html(<ChatBubble sender="assistant">https://diwan.example</ChatBubble>);
    expect(first).toContain('data-sender="assistant"');
    expect(first).toContain("dw-assistant-avatar");
    expect(first).toContain('<div class="dw-chat-bubble__text" dir="auto">https://diwan.example<');
    const next = html(
      <ChatBubble sender="assistant" showAvatar={false}>
        Hi
      </ChatBubble>,
    );
    expect(next).toContain("dw-chat-bubble__avatar");
    expect(next).not.toContain("dw-assistant-avatar");
  });

  it("You has no avatar slot", () => {
    const markup = html(<ChatBubble sender="owner">نصر</ChatBubble>);
    expect(markup).toContain('data-sender="owner"');
    expect(markup).not.toContain("dw-chat-bubble__avatar");
  });
});

describe("Composer", () => {
  const props = {
    value: "",
    onChange: noop,
    onSubmit: noop,
    placeholder: "Pick an answer, or ask me anything…",
    label: "Message Diwan",
    sendLabel: "Send",
  };

  it("omits attach and mic without handlers (first run)", () => {
    const markup = html(<Composer {...props} hint="↵ to send" />);
    expect(markup).not.toContain("dw-composer__attach");
    expect(markup).not.toContain("dw-composer__mic");
    expect(markup).toContain('type="submit" class="dw-composer__send" aria-label="Send"');
    expect(markup).toContain('placeholder="Pick an answer, or ask me anything…"');
    expect(markup).toMatch(/aria-describedby="([^"]+)"[\s\S]*<p id="\1"/);
  });

  it("shows attach and mic when handlers are given", () => {
    const markup = html(
      <Composer {...props} onAttach={noop} attachLabel="Attach" onMic={noop} micLabel="Dictate" />,
    );
    expect(markup).toContain('aria-label="Attach"');
    expect(markup).toContain('aria-label="Dictate"');
  });
});

describe("Step Item and So-far Item", () => {
  it("Step Item marks the current step and shows the number", () => {
    const current = html(<StepItem state="Current" number={4} label="First workspace" />);
    expect(current).toContain('data-state="current" aria-current="step"');
    expect(current).toContain("<bdi>4</bdi>");
    const done = html(
      <StepItem
        state="Done"
        number={1}
        label="Where Diwan runs"
        value="This Mac"
        stateLabel="Done"
      />,
    );
    expect(done).not.toContain("aria-current");
    expect(done).toContain(ICONS.Check.d);
    expect(done).toContain('class="dw-step-item__value">This Mac<');
    expect(done).toContain('class="dw-visually-hidden">, Done<');
  });

  it("Step Item becomes a button only when selectable", () => {
    expect(html(<StepItem state="Done" number={1} label="a" />)).not.toContain("<button");
    expect(html(<StepItem state="Done" number={1} label="a" onSelect={noop} />)).toContain(
      '<button type="button" class="dw-step-item__row"',
    );
  });

  it("So-far Item hides the line on the last item", () => {
    const markup = html(<SoFarItem state="Done" label="Runs on" value="This Mac" />);
    expect(markup).toContain("dw-so-far-item__line");
    expect(markup).toContain(ICONS.Check.d);
    const last = html(<SoFarItem state="Upcoming" label="Workspace" value="—" last />);
    expect(last).not.toContain("dw-so-far-item__line");
    expect(html(<SoFarItem state="Current" label="a" value="b" />)).toContain(
      'aria-current="step"',
    );
  });
});

describe("Panel Header and Section Header", () => {
  it("Panel Header: overline, heading and an optional close", () => {
    const markup = html(
      <PanelHeader
        overline="Opened by Diwan"
        title="Create the owner account"
        description="The only account on this Diwan"
        titleId="owner-title"
        close={{ label: "Close", onClick: noop }}
      />,
    );
    expect(markup).toContain('<h2 id="owner-title" class="dw-panel-header__title">');
    expect(markup).toContain('data-size="sm" aria-label="Close"');
    expect(html(<PanelHeader overline="o" title="t" />)).not.toContain("<button");
  });

  it("Section Header: heading with an optional action", () => {
    const markup = html(
      <SectionHeader label="Building" action={{ label: "Reset to Balanced", onClick: noop }} />,
    );
    expect(markup).toContain('<h3 class="dw-section-header__label">Building</h3>');
    expect(markup).toContain(">Reset to Balanced</button>");
  });
});

describe("Settings Row and Mode Menu", () => {
  const modeLabels = { Auto: "Auto", Notify: "Notify", Ask: "Ask", Off: "Off" } as const;

  it("Mode Menu is a closed menu button naming the action and its mode", () => {
    const markup = html(
      <ModeMenu mode="Ask" modeLabels={modeLabels} onChange={noop} label="Merge to main" />,
    );
    expect(markup).toContain('data-mode="ask" aria-haspopup="menu" aria-expanded="false"');
    expect(markup).toContain('aria-label="Merge to main: Ask"');
    expect(markup).not.toContain('role="menu"');
  });

  it("Settings Row: tile, locked label and the control slot, inside a group", () => {
    const markup = html(
      <SettingsGroup labelledBy="protected">
        <SettingsRow
          icon="Key"
          tile="gray"
          label="Read or change secrets"
          locked
          lockedLabel="Locked"
          control={<ModeMenu mode="Off" modeLabels={modeLabels} onChange={noop} label="Secrets" />}
        />
      </SettingsGroup>,
    );
    expect(markup).toContain('<fieldset class="dw-settings-group" aria-labelledby="protected"');
    expect(markup).toContain('data-tile="gray"');
    expect(markup).toContain('role="img" aria-label="Locked"');
    expect(markup).toContain("dw-mode-menu__trigger");
  });
});
