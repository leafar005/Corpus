import type { ComponentProps } from 'react'
import { createPath, Link, useLocation } from 'react-router'

// Keep the full source URL for the back link, also after a reload.
export function SettingsLink(props: ComponentProps<typeof Link>) {
  const location = useLocation()
  const from = createPath(location)
  return <Link {...props} state={from === props.to ? location.state : { settingsFrom: from }} />
}
