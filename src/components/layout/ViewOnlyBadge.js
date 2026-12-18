/**
 * "View only" — tells a READ_ONLY login why there are no buttons to add, edit or
 * delete anything (spec 2026-12-18-read-only-role). A status pill (Design.md):
 * rounded, small dot. `onDark` for the sidebar's dark band.
 */
export function ViewOnlyBadge({ onDark = false, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
        onDark ? 'bg-primary/20 text-primary' : 'bg-fiber-tint text-fiber'
      } ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${onDark ? 'bg-primary' : 'bg-fiber'}`} aria-hidden />
      View only
    </span>
  )
}
