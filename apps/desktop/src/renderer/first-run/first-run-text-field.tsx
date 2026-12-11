import { TextField, type TextFieldProps } from "@diwan/ui";
import { createContext, useContext } from "react";

import { focusNextEmptyInput } from "../motion.js";

/** When the form can submit, text inputs use the browser's normal Enter behavior. */
export const FormAllowsSubmit = createContext(true);

/** If the form is incomplete, Enter continues to the next empty field instead. */
export function useAdvanceInput(): React.KeyboardEventHandler<HTMLInputElement> {
  const canSubmit = useContext(FormAllowsSubmit);
  return (event) => {
    if (
      canSubmit ||
      event.defaultPrevented ||
      event.key !== "Enter" ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    const input = event.currentTarget;
    event.preventDefault();
    focusNextEmptyInput(input.form, input);
  };
}

export function FirstRunTextField({
  onKeyDown,
  ...props
}: Readonly<TextFieldProps>): React.JSX.Element {
  const advance = useAdvanceInput();
  return (
    <TextField
      {...props}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        advance(event);
      }}
    />
  );
}
