import { Link, type LinkProps } from 'react-router'

// Keep the thumbnail available while the detail queries are still pending.
export function CoverLink({ cover, ...props }: Omit<LinkProps, 'state'> & { cover?: string }) {
  return <Link {...props} data-game-cover={cover ? '' : undefined} state={cover ? { cover } : undefined} />
}
