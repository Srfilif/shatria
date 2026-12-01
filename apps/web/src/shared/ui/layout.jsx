/**
 * layout.jsx — Page-level layout primitives.
 */

export function PageHeader({ title, subtitle = '', actions = null }) {
  // No bottom margin: vertical rhythm belongs to the parent Stack.
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-2xl font-extrabold tracking-tight">{title}</h2>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Grid2({ children, className = '' }) {
  return <div className={`grid gap-4 lg:grid-cols-2 ${className}`}>{children}</div>;
}

export function Grid3({ children, className = '' }) {
  return <div className={`grid gap-4 md:grid-cols-2 xl:grid-cols-3 ${className}`}>{children}</div>;
}

export function StatGrid({ children, className = '' }) {
  return <div className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 ${className}`}>{children}</div>;
}

export function Stack({ children, className = '' }) {
  return <div className={`flex flex-col gap-4 ${className}`}>{children}</div>;
}
