/**
 * fields.jsx — Form controls over HeroUI (React Aria under the hood).
 *
 * Every control is labelled, supports hints/errors and maps to one domain
 * value, so features stay declarative: `<NumberInput label value onChange />`.
 */

import {
  Checkbox,
  Description,
  FieldError,
  Input,
  Label,
  ListBox,
  NumberField,
  Select,
  Slider,
  Switch,
  TextArea,
  TextField,
} from '@heroui/react';

/** Plain wrapper for controls composed manually (checkbox rows, file inputs). */
export function Field({ label = '', hint = '', children, className = '' }) {
  return (
    <div className={`mb-3 ${className}`}>
      {label ? <p className="mb-1 text-xs font-medium text-muted">{label}</p> : null}
      {children}
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function TextInput({
  label,
  value,
  onChange,
  type = 'text',
  placeholder = '',
  hint = '',
  error = '',
  maxLength,
  disabled = false,
}) {
  return (
    <TextField value={value ?? ''} onChange={onChange} isDisabled={disabled} isInvalid={Boolean(error)}>
      {label ? <Label>{label}</Label> : null}
      <Input type={type} placeholder={placeholder} maxLength={maxLength} />
      {error ? <FieldError>{error}</FieldError> : hint ? <Description>{hint}</Description> : null}
    </TextField>
  );
}

export function TextAreaInput({
  label,
  value,
  onChange,
  rows = 4,
  placeholder = '',
  hint = '',
  error = '',
  mono = false,
  disabled = false,
}) {
  return (
    <TextField value={value ?? ''} onChange={onChange} isDisabled={disabled} isInvalid={Boolean(error)}>
      {label ? <Label>{label}</Label> : null}
      <TextArea rows={rows} placeholder={placeholder} className={mono ? 'font-mono' : ''} />
      {error ? <FieldError>{error}</FieldError> : hint ? <Description>{hint}</Description> : null}
    </TextField>
  );
}

export function NumberInput({ label, ariaLabel = '', value, min, max, step = 1, onChange, hint = '', disabled = false }) {
  return (
    <NumberField
      value={value}
      onChange={onChange}
      minValue={min}
      maxValue={max}
      step={step}
      isDisabled={disabled}
      aria-label={label ? undefined : ariaLabel || 'Number'}
    >
      {label ? <Label>{label}</Label> : null}
      <NumberField.Group>
        <NumberField.DecrementButton />
        <NumberField.Input />
        <NumberField.IncrementButton />
      </NumberField.Group>
      {hint ? <Description>{hint}</Description> : null}
    </NumberField>
  );
}

export function SelectInput({ label, ariaLabel = '', options, value, onChange, hint = '', disabled = false, placeholder = '' }) {
  const selectedKey = value == null ? null : String(value);
  return (
    <Select
      selectedKey={selectedKey}
      onSelectionChange={key => {
        const match = options.find(option => String(option.value) === String(key));
        onChange?.(match ? match.value : key);
      }}
      isDisabled={disabled}
      placeholder={placeholder}
      aria-label={label ? undefined : ariaLabel || 'Options'}
    >
      {label ? <Label>{label}</Label> : null}
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map(option => (
            <ListBox.Item key={String(option.value)} id={String(option.value)} textValue={option.label}>
              {option.label}
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
      {hint ? <Description>{hint}</Description> : null}
    </Select>
  );
}

export function ToggleInput({ label, checked, onChange, hint = '', disabled = false }) {
  return (
    <Switch isSelected={Boolean(checked)} onChange={onChange} isDisabled={disabled}>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Label>{label}</Label>
      </Switch.Content>
      {hint ? <Description>{hint}</Description> : null}
    </Switch>
  );
}

export function CheckInput({ label, checked, onChange, hint = '', disabled = false }) {
  return (
    <Checkbox isSelected={Boolean(checked)} onChange={onChange} isDisabled={disabled}>
      <Checkbox.Control>
        <Checkbox.Indicator />
      </Checkbox.Control>
      <Checkbox.Content>{label}</Checkbox.Content>
      {hint ? <Description>{hint}</Description> : null}
    </Checkbox>
  );
}

export function SliderInput({ label, ariaLabel = '', value, min = 0, max = 1, step = 0.01, onChange, format = String, disabled = false }) {
  return (
    <Slider
      value={value}
      onChange={onChange}
      minValue={min}
      maxValue={max}
      step={step}
      isDisabled={disabled}
      aria-label={label ? undefined : ariaLabel || 'Value'}
    >
      <div className="flex items-center justify-between gap-2">
        {label ? <Label>{label}</Label> : null}
        <span className="font-mono text-sm">{format(value)}</span>
      </div>
      <Slider.Track>
        <Slider.Fill />
        <Slider.Thumb />
      </Slider.Track>
    </Slider>
  );
}
