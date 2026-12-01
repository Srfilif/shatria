/**
 * buttons.jsx — Button adapters over HeroUI.
 *
 * Features never touch `@heroui/react` buttons directly: these adapters map
 * familiar `onClick`/`disabled` props to React Aria's `onPress`/`isDisabled`
 * and give router links the exact same visual variants.
 */

import { Button, buttonVariants } from '@heroui/react';
import { Link } from 'react-router-dom';

const VARIANTS = new Set(['primary', 'secondary', 'tertiary', 'ghost', 'outline', 'danger', 'danger-soft']);

export function Btn({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  isIconOnly = false,
  disabled = false,
  onClick = null,
  type = 'button',
  children,
  ...rest
}) {
  return (
    <Button
      type={type}
      variant={VARIANTS.has(variant) ? variant : 'primary'}
      size={size}
      fullWidth={fullWidth}
      isIconOnly={isIconOnly}
      isDisabled={disabled}
      onPress={onClick ? () => onClick() : undefined}
      {...rest}
    >
      {children}
    </Button>
  );
}

export function PrimaryButton(props) {
  return <Btn {...props} variant="primary" />;
}

export function SecondaryButton(props) {
  return <Btn {...props} variant="secondary" />;
}

export function GhostButton(props) {
  return <Btn {...props} variant="ghost" />;
}

export function DangerButton(props) {
  return <Btn {...props} variant="danger" />;
}

export function IconButton({ label, children, ...props }) {
  return (
    <Btn aria-label={label} title={label} isIconOnly {...props}>
      {children}
    </Btn>
  );
}

/** Router link with button styling — same variants as Btn. */
export function LinkButton({ to, variant = 'primary', size = 'md', className = '', children, ...rest }) {
  return (
    <Link to={to} className={buttonVariants({ variant, size, className })} {...rest}>
      {children}
    </Link>
  );
}

/** File picker rendered as a button (native input stays accessible). */
export function FileButton({ label, accept = '', multiple = false, onFile, variant = 'secondary', size = 'md' }) {
  return (
    <label className={buttonVariants({ variant, size })}>
      {label}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile?.(file);
        }}
      />
    </label>
  );
}

/** Horizontal wrapping group of actions. */
export function ButtonGroup({ children, className = '' }) {
  return <div className={`flex flex-wrap items-center gap-2 ${className}`}>{children}</div>;
}
