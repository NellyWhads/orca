import type { StructuredAgentSessionAtRestCommands } from '../options/structured-agent-session-at-rest-commands'
import type { StructuredAgentSessionAdapter } from './structured-agent-session-adapter'

/** A stopped chat's commands come from its provider's adapter; changes from any adapter. */
export function routedAtRestCommands(
  adapterFor: (provider: string) => StructuredAgentSessionAdapter | undefined,
  adapters: () => readonly StructuredAgentSessionAdapter[]
): StructuredAgentSessionAtRestCommands {
  return {
    read: (record) => adapterFor(record.provider)?.atRestCommands?.read(record),
    snapshot: (record) =>
      adapterFor(record.provider)?.atRestCommands?.snapshot?.(record) ?? {
        commandsPending: false
      },
    settled: async (record, budgetMs, independent) => {
      const source = adapterFor(record.provider)?.atRestCommands
      return source?.settled ? source.settled(record, budgetMs, independent) : source?.read(record)
    },
    onChange: (listener) => {
      const stops = adapters().flatMap((adapter) =>
        adapter.atRestCommands ? [adapter.atRestCommands.onChange(listener)] : []
      )
      return () => stops.forEach((stop) => stop())
    }
  }
}
