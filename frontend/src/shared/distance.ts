const distanceDisplay = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: false,
})

export function formatDistanceKm(value: number): string {
  return distanceDisplay.format(value)
}
