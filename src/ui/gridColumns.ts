export function desktopColumns(width: number) {
  return width >= 700 ? Math.floor(width / 155) : undefined
}
