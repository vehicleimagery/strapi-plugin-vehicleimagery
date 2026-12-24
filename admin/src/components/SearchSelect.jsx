import { forwardRef, useEffect, useState } from 'react';

import { Combobox, ComboboxOption } from '@strapi/design-system';

/**
 * A list with a search. The design system only renders the visible part of a list with more than 100 options,
 * so it does not know the text of a chosen option further down. This component sets the text itself.
 */
export const SearchSelect = forwardRef(({ value, options, optionLabel, ...props }, ref) => {
  const label = value === null ? '' : optionLabel(value);
  const [text, setText] = useState(label);
  useEffect(() => setText(label), [label]);

  return (
    <Combobox
      {...props}
      ref={ref}
      value={value}
      textValue={text}
      onTextValueChange={setText}
      onBlur={() => setText(label)}
    >
      {options.map((option) => (
        <ComboboxOption key={option} value={String(option)}>
          {optionLabel(option)}
        </ComboboxOption>
      ))}
    </Combobox>
  );
});

SearchSelect.displayName = 'SearchSelect';
