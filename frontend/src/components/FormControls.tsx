import { Checkbox, Description, FieldError, Input, Label, TextArea, TextField } from '@heroui/react'
import type { ReactNode } from 'react'
import {
  type Control,
  Controller,
  type FieldPath,
  type FieldValues,
  useController,
} from 'react-hook-form'

type BaseFieldProps<TFieldValues extends FieldValues> = {
  control: Control<TFieldValues>
  name: FieldPath<TFieldValues>
  label: string
  description?: string
  isRequired?: boolean
  isDisabled?: boolean
}

function fieldId(name: string): string {
  return `field-${name.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

function fieldValueToString(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value)
  }
  return ''
}

export function FormTextField<TFieldValues extends FieldValues>({
  control,
  name,
  label,
  description,
  isRequired,
  isDisabled,
  placeholder,
  type = 'text',
  autoComplete,
  min,
  max,
  step,
}: BaseFieldProps<TFieldValues> & {
  placeholder?: string
  type?: 'text' | 'email' | 'tel' | 'number' | 'password'
  autoComplete?: string
  min?: number
  max?: number
  step?: number
}) {
  const { field, fieldState } = useController({ control, name })
  return (
    <TextField
      className="w-full"
      name={field.name}
      value={fieldValueToString(field.value)}
      onChange={field.onChange}
      onBlur={field.onBlur}
      type={type}
      isInvalid={Boolean(fieldState.error)}
      isRequired={isRequired}
      isDisabled={isDisabled}
      autoComplete={autoComplete}
    >
      <Label>{label}</Label>
      <Input placeholder={placeholder} min={min} max={max} step={step} />
      {description ? <Description>{description}</Description> : null}
      {fieldState.error?.message ? <FieldError>{fieldState.error.message}</FieldError> : null}
    </TextField>
  )
}

export function FormTextArea<TFieldValues extends FieldValues>({
  control,
  name,
  label,
  description,
  isRequired,
  isDisabled,
  placeholder,
  rows = 3,
}: BaseFieldProps<TFieldValues> & {
  placeholder?: string
  rows?: number
}) {
  const { field, fieldState } = useController({ control, name })
  return (
    <TextField
      className="w-full"
      name={field.name}
      value={fieldValueToString(field.value)}
      onChange={field.onChange}
      onBlur={field.onBlur}
      isInvalid={Boolean(fieldState.error)}
      isRequired={isRequired}
      isDisabled={isDisabled}
    >
      <Label>{label}</Label>
      <TextArea placeholder={placeholder} rows={rows} />
      {description ? <Description>{description}</Description> : null}
      {fieldState.error?.message ? <FieldError>{fieldState.error.message}</FieldError> : null}
    </TextField>
  )
}

export function FormSelect<TFieldValues extends FieldValues>({
  control,
  name,
  label,
  description,
  isRequired,
  isDisabled,
  options,
}: BaseFieldProps<TFieldValues> & {
  options: Array<{ value: string; label: string }>
}) {
  const { field, fieldState } = useController({ control, name })
  const id = fieldId(String(name))
  return (
    <div className="flex w-full flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
        {isRequired ? <span className="ml-0.5 text-danger">*</span> : null}
      </label>
      <select
        id={id}
        name={field.name}
        ref={field.ref}
        value={fieldValueToString(field.value)}
        onChange={field.onChange}
        onBlur={field.onBlur}
        disabled={isDisabled}
        aria-invalid={Boolean(fieldState.error)}
        aria-required={isRequired}
        className={nativeSelectClassName}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {description ? <p className="text-xs text-muted">{description}</p> : null}
      {fieldState.error?.message ? (
        <p className="text-sm text-danger" role="alert">
          {fieldState.error.message}
        </p>
      ) : null}
    </div>
  )
}

export function FormCheckbox<TFieldValues extends FieldValues>({
  control,
  name,
  label,
  description,
  isDisabled,
}: Omit<BaseFieldProps<TFieldValues>, 'isRequired'>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Checkbox
          id={fieldId(String(name))}
          name={field.name}
          isSelected={Boolean(field.value)}
          onChange={(selected) => field.onChange(selected)}
          isDisabled={isDisabled}
        >
          <Checkbox.Content>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            {label}
          </Checkbox.Content>
          {description ? <Description>{description}</Description> : null}
        </Checkbox>
      )}
    />
  )
}

export const nativeSelectClassName = 'native-select'

export function FieldLabel({
  htmlFor,
  children,
  isRequired,
}: {
  htmlFor: string
  children: ReactNode
  isRequired?: boolean
}) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
      {children}
      {isRequired ? <span className="ml-0.5 text-danger">*</span> : null}
    </label>
  )
}
