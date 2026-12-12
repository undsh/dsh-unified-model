import type { ReactNode } from 'react'
import type { ModelMenuProps } from './model-menu'
import { useSessionRuntime } from '@/client/session-runtime'
import { ModelMenu } from './model-menu'
import { SessionModelSelect } from './session-model-select'

export interface ModelSelectProps extends ModelMenuProps {
  /** Bind the picker to this DSH session instead of writing the global default. */
  readonly session?: string
}

export function ModelSelect({ session, ...props }: ModelSelectProps): ReactNode {
  if (session === undefined)
    return <ModelMenu {...props} />
  return <SessionPicker key={session} session={session} {...props} />
}

function SessionPicker({ session, ...props }: ModelMenuProps & { session: string }): ReactNode {
  const runtime = useSessionRuntime()
  return runtime ? <SessionModelSelect runtime={runtime} session={session} {...props} /> : null
}
