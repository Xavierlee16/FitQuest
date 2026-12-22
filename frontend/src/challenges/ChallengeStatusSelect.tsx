import { ChakraProvider, Select, createListCollection, createSystem, defaultBaseConfig } from '@chakra-ui/react'

const system = createSystem(defaultBaseConfig, { preflight: false })
const options = createListCollection({ items: [
  { value: 'ALL', label: 'All challenges' },
  { value: 'AVAILABLE', label: 'Available' },
  { value: 'JOINED', label: 'Joined' },
  { value: 'COMPLETED', label: 'Completed' },
] as const })

export type ChallengeFilter = (typeof options.items)[number]['value']

export function ChallengeStatusSelect({ value, onChange }: {
  value: ChallengeFilter
  onChange: (value: ChallengeFilter) => void
}) {
  return <ChakraProvider value={system}>
    <Select.Root className="challenge-status-filter" collection={options} value={[value]} unstyled
      positioning={{ placement: 'bottom-start', sameWidth: true, gutter: 6 }}
      onValueChange={({ items }) => { if (items[0]) onChange(items[0].value) }}>
      <Select.Label className="sr-only">Challenge status</Select.Label>
      <Select.Control>
        <Select.Trigger className="challenge-status-trigger">
          <Select.ValueText />
          <Select.Indicator aria-hidden="true" />
        </Select.Trigger>
      </Select.Control>
      <Select.Positioner>
        <Select.Content className="challenge-status-menu">
          {options.items.map(option => <Select.Item key={option.value} item={option} className="challenge-status-option">
            <Select.ItemText>{option.label}</Select.ItemText>
          </Select.Item>)}
        </Select.Content>
      </Select.Positioner>
    </Select.Root>
  </ChakraProvider>
}
