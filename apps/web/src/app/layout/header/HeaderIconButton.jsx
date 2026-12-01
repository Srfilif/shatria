/**
 * HeaderIconButton.jsx — Icon-only header action with an explicit label.
 *
 * Native button (not the shared Btn adapter) so the header keeps a compact
 * 32 px hit area and its own quiet hover treatment.
 */

export default function HeaderIconButton({
  label,
  onClick,
  children,
  className = '',
  ...rest
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
