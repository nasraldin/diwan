import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  Checkbox,
  Chip,
  ChoiceCard,
  ChoiceCardGroup,
  ColourSwatch,
  FieldStatus,
  ICONS,
  IconCell,
  InlineAlert,
  isTimeValue,
  PasswordStrength,
  PresetTile,
  RadioGroup,
  RecoveryCodes,
  SegmentedControl,
  TextArea,
  TextField,
  TimeRange,
} from "./index.js";

const html = (element: React.JSX.Element) => renderToStaticMarkup(element);
const noop = () => undefined;

describe("Choice Card (50:185)", () => {
  const card = (checked: boolean) =>
    html(
      <ChoiceCardGroup label="Where should Diwan run?">
        <ChoiceCard
          name="where"
          value="mac"
          checked={checked}
          onChange={noop}
          icon="Laptop"
          title="On this Mac"
          description="Quickest start."
          tag="Recommended"
          shortcut="1"
        />
      </ChoiceCardGroup>,
    );

  it("is a native radio in a labelled radiogroup, described by its description", () => {
    const markup = card(false);
    expect(markup).toContain('role="radiogroup" aria-label="Where should Diwan run?"');
    expect(markup).toMatch(/<input type="radio"[^>]*name="where"[^>]*value="mac"/);
    const describedBy = /aria-describedby="([^"]+)"/.exec(markup)?.[1];
    expect(describedBy).toBeDefined();
    expect(markup).toContain(`id="${describedBy ?? ""}" class="dw-choice-card__description"`);
    expect(markup).toContain('<span class="dw-choice-card__key" aria-hidden="true">1</span>');
    expect(markup).toContain(">Recommended<");
  });

  it("Selected: checked input, data-selected and the check icon", () => {
    const off = card(false);
    expect(off).not.toContain("data-selected");
    expect(off).not.toContain(ICONS.Check.d);
    const on = card(true);
    expect(on).toContain("data-selected");
    expect(on).toMatch(/<input type="radio"[^>]*checked=""/);
    expect(on).toContain(ICONS.Check.d);
  });
});

describe("Field Status (82:1001)", () => {
  it.each([
    ["Checking", "checking", "Retry"],
    ["Success", "success", "Check"],
    ["Error", "error", "Alert"],
    ["Taken", "taken", "Close"],
  ] as const)("%s is a status with its icon", (state, attr, icon) => {
    const markup = html(<FieldStatus state={state} message="m" />);
    expect(markup).toContain("<output");
    expect(markup).toContain(`data-state="${attr}"`);
    expect(markup).toContain(ICONS[icon].d);
  });
});

describe("Password Strength (42:302)", () => {
  it.each([
    ["Weak", 1],
    ["Fair", 2],
    ["Strong", 4],
  ] as const)("%s fills %i of 4 bars and announces its label", (strength, filled) => {
    const markup = html(<PasswordStrength strength={strength} label="label text" />);
    expect(markup.match(/dw-password-strength__bar"/g)).toHaveLength(4);
    expect(markup.match(/data-filled="true"/g)).toHaveLength(filled);
    expect(markup).toContain('<output class="dw-password-strength__label">label text<');
  });
});

describe("Segmented Control (42:172, 42:194)", () => {
  it("is one radiogroup of native radios with the value checked", () => {
    const markup = html(
      <SegmentedControl
        name="days"
        label="Working days"
        value="mon"
        onChange={noop}
        options={[
          { value: "sun", label: "Sun–Thu" },
          { value: "mon", label: "Mon–Fri" },
          { value: "custom", label: "Custom" },
        ]}
      />,
    );
    expect(markup).toContain('role="radiogroup" aria-label="Working days"');
    expect(markup.match(/type="radio"/g)).toHaveLength(3);
    expect(markup.match(/checked=""/g)).toHaveLength(1);
    expect(markup).toMatch(/data-selected="true"><input[^>]*value="mon"/);
  });

  it("marks a label in another language", () => {
    const markup = html(
      <SegmentedControl
        name="lang"
        label="Language"
        value="en"
        onChange={noop}
        options={[
          { value: "en", label: "English" },
          { value: "ar", label: "العربية", lang: "ar" },
        ]}
      />,
    );
    expect(markup).toContain('lang="ar"');
  });
});

describe("Checkbox (8:114)", () => {
  it("is a native checkbox tied to its label; checked shows the check", () => {
    const off = html(<Checkbox checked={false} onChange={noop} label="Saved" />);
    expect(off).toMatch(/^<label class="dw-checkbox">/);
    expect(off).toContain('type="checkbox"');
    expect(off).not.toContain(ICONS.Check.d);
    const on = html(<Checkbox checked onChange={noop} label="Saved" disabled />);
    expect(on).toContain("data-checked");
    expect(on).toContain("data-disabled");
    expect(on).toContain('disabled=""');
    expect(on).toContain(ICONS.Check.d);
  });
});

describe("Recovery Codes (82:1065)", () => {
  const codes = ["K7QM-2XPA", "R9TD-H4LW", "B3NV-8ZEC"];
  it("lists the codes left to right with zero-padded indexes and two labelled actions", () => {
    const markup = html(
      <RecoveryCodes
        codes={codes}
        label="Recovery codes"
        downloadLabel="تنزيل ‎.txt"
        copyLabel="نسخ"
        onDownload={noop}
        onCopy={noop}
      />,
    );
    expect(markup).toMatch(/^<div class="dw-recovery-codes" dir="ltr">/);
    expect(markup).toContain('<ol class="dw-recovery-codes__list" aria-label="Recovery codes">');
    expect(markup.match(/<li /g)).toHaveLength(3);
    expect(markup).toContain('aria-hidden="true">01<');
    expect(markup).toContain('aria-hidden="true">03<');
    expect(markup).toContain('translate="no">B3NV-8ZEC<');
    expect(markup).toContain("<bdi>نسخ</bdi>");
    expect(markup).toContain(ICONS.Download.d);
    expect(markup).toContain(ICONS.Copy.d);
  });
});

describe("Time Range (82:937)", () => {
  it("is a labelled group of two LTR HH:MM inputs", () => {
    const markup = html(
      <TimeRange
        start="09:00"
        end="18:00"
        onStartChange={noop}
        onEndChange={noop}
        label="Working hours"
        startLabel="Start"
        endLabel="End"
      />,
    );
    expect(markup).toContain('<fieldset aria-label="Working hours"');
    expect(markup.match(/dir="ltr"/g)).toHaveLength(2);
    expect(markup).toContain('aria-label="Start" value="09:00"');
    expect(markup).toContain('aria-label="End" value="18:00"');
    expect(markup).toContain('inputMode="numeric"');
  });

  it("accepts only complete 24-hour times", () => {
    expect(isTimeValue("09:00")).toBe(true);
    expect(isTimeValue("23:59")).toBe(true);
    expect(isTimeValue("24:00")).toBe(false);
    expect(isTimeValue("9:00")).toBe(false);
  });
});

describe("Chip (81:1007)", () => {
  it("Suggested is one button with a plus", () => {
    const markup = html(<Chip type="Suggested" label="Work" onAdd={noop} />);
    expect(markup).toMatch(/^<button type="button" class="dw-chip" data-type="suggested">/);
    expect(markup).toContain(ICONS.Plus.d);
  });

  it("Added is its label plus a named remove button", () => {
    const markup = html(
      <Chip type="Added" label="Home" onRemove={noop} removeLabel="Remove Home" />,
    );
    expect(markup).toMatch(/^<span class="dw-chip" data-type="added">/);
    expect(markup).toContain(
      '<button type="button" class="dw-chip__remove" aria-label="Remove Home">',
    );
  });
});

describe("Colour Swatch (81:1095) and Icon Cell (81:1104)", () => {
  it("are named radios; selected shows the state", () => {
    const markup = html(
      <RadioGroup label="Colour">
        <ColourSwatch
          name="c"
          value="indigo"
          colour="indigo"
          label="Indigo"
          checked
          onChange={noop}
        />
        <ColourSwatch
          name="c"
          value="red"
          colour="red"
          label="Red"
          checked={false}
          onChange={noop}
        />
      </RadioGroup>,
    );
    expect(markup).toContain('role="radiogroup" aria-label="Colour"');
    expect(markup).toContain('data-colour="indigo" data-selected="true"');
    expect(markup).toContain('aria-label="Indigo"');
    expect(markup.match(new RegExp(ICONS.Check.d, "g"))).toHaveLength(1);

    const cell = html(
      <IconCell name="i" value="home" icon="Home" label="Home" checked onChange={noop} />,
    );
    expect(cell).toContain('type="radio"');
    expect(cell).toContain('aria-label="Home"');
    expect(cell).toContain("data-selected");
    expect(cell).toContain(ICONS.Home.d);
  });
});

describe("Preset Tile (70:1541)", () => {
  it.each([
    [1, 1],
    [2, 2],
    [3, 4],
  ] as const)("Level %i fills %i of 4 meter bars", (level, filled) => {
    const markup = html(
      <PresetTile
        name="p"
        value="x"
        level={level}
        icon="Sliders"
        title="Balanced"
        description="d"
        shortcut="2"
        checked={false}
        onChange={noop}
      />,
    );
    expect(markup).toContain('type="radio"');
    expect(markup.match(/dw-preset-tile__bar"/g)).toHaveLength(4);
    expect(markup.match(/data-filled="true"/g)).toHaveLength(filled);
  });
});

describe("Text Field (42:104) states", () => {
  it("keeps the old API: label tied to the input, error described and invalid", () => {
    const markup = html(<TextField id="f" label="Email" error="Wrong" />);
    expect(markup).toContain('for="f"');
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain('aria-describedby="f-note"');
    expect(markup).toContain('id="f-note" class="dw-text-field__note">Wrong<');
  });

  it("announces the password error alongside existing strength guidance", () => {
    const markup = html(
      <TextField
        id="password"
        type="password"
        label="Password"
        error="Use a longer password"
        aria-describedby="strength"
      />,
    );
    expect(markup).toContain('aria-describedby="password-note strength"');
    expect(markup).toContain(
      'id="password-note" class="dw-text-field__note">Use a longer password<',
    );
  });

  it("preserves a field error when the caller has no extra guidance yet", () => {
    const markup = html(
      <TextArea id="prompt" label="Prompt" error="Enter a prompt" aria-describedby={undefined} />,
    );
    expect(markup).toContain('aria-describedby="prompt-note"');
    expect(markup).toContain('id="prompt-note" class="dw-text-field__note">Enter a prompt<');
  });

  it("Validating is busy with a turning Retry; Success shows a check", () => {
    const validating = html(<TextField label="Address" status="Validating" aria-busy={false} />);
    expect(validating).toContain('data-status="validating"');
    expect(validating).toContain('aria-busy="true"');
    expect(validating).toContain("dw-text-field__spinner");
    const success = html(<TextField label="Address" status="Success" helper="Connected" />);
    expect(success).toContain('data-status="success"');
    expect(success).toContain(ICONS.Check.d);
  });

  it("error wins over status; trailing replaces the status icon; disabled marks the root", () => {
    const both = html(<TextField label="A" status="Success" error="No" aria-invalid={false} />);
    expect(both).not.toContain("data-status");
    expect(both).toContain('aria-invalid="true"');
    const trailing = html(
      <TextField label="Password" status="Success" trailing={<button type="button">eye</button>} />,
    );
    expect(trailing).toContain('<span class="dw-text-field__trailing"><button');
    expect(trailing).not.toContain(ICONS.Check.d);
    expect(html(<TextField label="A" disabled />)).toContain("data-disabled");
  });

  it("preserves external validation and guidance when the field has no message of its own", () => {
    const markup = html(
      <TextArea
        label="Message"
        aria-invalid="grammar"
        aria-busy={true}
        aria-describedby="message-guidance"
      />,
    );
    expect(markup).toContain('aria-invalid="grammar"');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain('aria-describedby="message-guidance"');
    expect(markup).not.toContain("dw-text-field__note");
  });
});

describe("Inline Alert (78:1077) tones", () => {
  it("Info and Handoff are polite with their icons; Error stays an alert", () => {
    const info = html(<InlineAlert tone="Info" title="t" />);
    expect(info).toContain('role="status"');
    expect(info).toContain(ICONS.Question.d);
    const handoff = html(<InlineAlert tone="Handoff" title="t" />);
    expect(handoff).toContain('data-tone="handoff"');
    expect(handoff).toContain(ICONS.Retry.d);
    expect(html(<InlineAlert tone="Error" title="t" />)).toContain('role="alert"');
  });

  it("shows a secondary action after the primary", () => {
    const markup = html(
      <InlineAlert
        tone="Warning"
        title="t"
        primary={{ label: "Try again", onClick: noop }}
        secondary={{ label: "Skip", onClick: noop }}
      />,
    );
    expect(markup).toMatch(
      /dw-inline-alert__primary">Try again<.*dw-inline-alert__secondary">Skip</,
    );
  });
});
