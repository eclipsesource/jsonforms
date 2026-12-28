/*
  The MIT License

  Copyright (c) 2017-2019 EclipseSource Munich
  https://github.com/eclipsesource/jsonforms

  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:

  The above copyright notice and this permission notice shall be included in
  all copies or substantial portions of the Software.

  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
  THE SOFTWARE.
*/
import React, { useMemo, useState } from 'react';
import {
  CellProps,
  WithClassname,
  defaultJsonFormsI18nState,
} from '@jsonforms/core';
import { useJsonForms } from '@jsonforms/react';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import { InputBaseComponentProps } from '@mui/material/InputBase';
import { InputProps } from '@mui/material/Input';
import { useTheme } from '@mui/material/styles';
import merge from 'lodash/merge';
import Close from '@mui/icons-material/Close';
import {
  i18nDefaults,
  JsonFormsTheme,
  WithInputProps,
  useDebouncedChange,
  useInputAdornments,
  useInputComponent,
  useFocus,
} from '../util';

interface MuiTextInputProps {
  muiInputProps?: InputProps['inputProps'];
  inputComponent?: InputProps['inputComponent'];
}

const eventToValue = (ev: any) =>
  ev.target.value === '' ? undefined : ev.target.value;

export const MuiInputText = React.memo(function MuiInputText(
  props: CellProps & WithClassname & MuiTextInputProps & WithInputProps
) {
  const [focused, onFocus, onBlur] = useFocus();
  const [showAdornment, setShowAdornment] = useState(false);
  const {
    data,
    config,
    className,
    id,
    enabled,
    uischema,
    isValid,
    path,
    handleChange,
    schema,
    muiInputProps,
    label,
    inputComponent,
  } = props;
  const translate =
    useJsonForms().i18n?.translate ?? defaultJsonFormsI18nState.translate;
  const clearButtonLabel = useMemo(
    () =>
      translate('input.clear', i18nDefaults['input.clear'], {
        schema,
        uischema,
        path,
      }),
    [translate, schema, uischema, path]
  );
  const InputComponent = useInputComponent();
  const maxLength = schema.maxLength;
  const appliedUiSchemaOptions = merge({}, config, uischema.options);
  let inputProps: InputBaseComponentProps;
  if (appliedUiSchemaOptions.restrict) {
    inputProps = { maxLength: maxLength };
  } else {
    inputProps = {};
  }

  inputProps = merge(inputProps, muiInputProps);

  if (appliedUiSchemaOptions.trim && maxLength !== undefined) {
    inputProps.size = maxLength;
  }

  const [inputText, onChange, onClear] = useDebouncedChange(
    handleChange,
    '',
    data,
    path,
    eventToValue,
    undefined,
    true,
    focused
  );
  const onPointerEnter = () => setShowAdornment(true);
  const onPointerLeave = () => setShowAdornment(false);

  const theme: JsonFormsTheme = useTheme();
  const { endAdornment, ...adornmentProps } = useInputAdornments(
    appliedUiSchemaOptions
  );

  const closeStyle = {
    background:
      theme.jsonforms?.input?.delete?.background ||
      theme.palette.background.default,
    borderRadius: '50%',
  };

  const isClearable = showAdornment && enabled && data !== undefined;
  // With an end adornment, the clear button stays in the layout so it never covers the adornment
  const clearButtonStyle: React.CSSProperties = endAdornment
    ? {
        display: enabled ? 'flex' : 'none',
        visibility: isClearable ? 'visible' : 'hidden',
      }
    : {
        display: isClearable ? 'flex' : 'none',
        position: 'absolute',
        right: 0,
      };

  return (
    <InputComponent
      label={label}
      type={appliedUiSchemaOptions.format === 'password' ? 'password' : 'text'}
      value={inputText}
      onChange={onChange}
      className={className}
      onBlur={onBlur}
      onFocus={onFocus}
      id={id}
      disabled={!enabled}
      autoFocus={appliedUiSchemaOptions.focus}
      multiline={appliedUiSchemaOptions.multi}
      fullWidth={!appliedUiSchemaOptions.trim || maxLength === undefined}
      inputProps={inputProps}
      error={!isValid}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      {...adornmentProps}
      endAdornment={
        <>
          <InputAdornment position='end' style={clearButtonStyle}>
            <IconButton
              aria-label={clearButtonLabel}
              onClick={onClear}
              size='large'
            >
              <Close style={closeStyle} />
            </IconButton>
          </InputAdornment>
          {endAdornment}
        </>
      }
      inputComponent={inputComponent}
    />
  );
});
