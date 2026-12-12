import type { ReactNode } from 'react'
import { IconCheckOutlineRegular, IconChevronRightOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { createContext, useContext, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export interface ExtraMenuProps {
  readonly label: ReactNode
  readonly value?: ReactNode
  readonly disabled?: boolean
  readonly children: ReactNode
}

export interface ExtraMenuItemProps {
  readonly label: ReactNode
  readonly value?: ReactNode
  readonly checked?: boolean
  readonly disabled?: boolean
  readonly onSelect: () => void | boolean | Promise<void | boolean>
}

interface Navigation {
  readonly target: HTMLDivElement | null
  readonly path: readonly string[]
  readonly disabled: boolean
  readonly open: (id: string) => void
  readonly remove: (id: string) => void
  readonly close: () => void
}

export const ExtraMenuContext = createContext<Navigation | null>(null)

function useNavigation(): Navigation {
  const navigation = useContext(ExtraMenuContext)
  if (!navigation)
    throw new Error('ExtraMenu requires ModelSelect.extra')
  return navigation
}

const row = 'box-border flex min-h-[34px] w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:enabled:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)'

function Menu({ label, value, disabled, children }: ExtraMenuProps): ReactNode {
  const id = useId()
  const { path, open, remove, target, disabled: locked } = useNavigation()
  const expanded = path.includes(id)
  const current = path.at(-1) === id

  // keep:effect Remove this branch if the caller unmounts an open menu.
  useLayoutEffect(() => () => remove(id), [id, remove])

  return (
    <>
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={expanded}
        data-extra-menu={id}
        className={row}
        disabled={disabled || locked}
        onClick={() => open(id)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') {
            event.preventDefault()
            open(id)
          }
        }}
      >
        <span id={`${id}-title`} className="min-w-0 truncate">{label}</span>
        <span className="min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)">{value}</span>
        <IconChevronRightOutlineRegular className="size-3 flex-none text-(--dsw-alias-menu-icon)" />
      </button>
      {expanded && target && createPortal(
        <div hidden={!current} role="group" aria-labelledby={`${id}-title`}>
          <MenuOptions disabled={!!disabled}>{children}</MenuOptions>
        </div>,
        target,
      )}
    </>
  )
}

const SelectionContext = createContext<{
  pending: string | null
  select: (id: string, onSelect: ExtraMenuItemProps['onSelect']) => void
} | null>(null)

function MenuOptions({ children, disabled }: { children: ReactNode, disabled: boolean }): ReactNode {
  const navigation = useNavigation()
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string>()
  const saving = useRef(false)

  // keep:effect Ignore late completions after the user leaves this pane.
  useLayoutEffect(() => () => {
    saving.current = false
  }, [])

  async function select(id: string, onSelect: ExtraMenuItemProps['onSelect']): Promise<void> {
    if (saving.current || disabled || navigation.disabled)
      return
    saving.current = true
    setPending(id)
    setError(undefined)
    try {
      const saved = await onSelect()
      if (saving.current && saved !== false)
        navigation.close()
    }
    catch (reason) {
      if (saving.current)
        setError(reason instanceof Error ? reason.message : String(reason))
    }
    finally {
      if (saving.current) {
        saving.current = false
        setPending(null)
      }
    }
  }

  return (
    <ExtraMenuContext.Provider value={{ ...navigation, disabled: navigation.disabled || disabled || pending !== null }}>
      <SelectionContext.Provider value={{ pending, select }}>
        {error && <div role="alert" className="max-w-xs px-2 py-1 text-xs break-words text-(--dsw-alias-state-error-primary)">{error}</div>}
        {children}
      </SelectionContext.Provider>
    </ExtraMenuContext.Provider>
  )
}

function Item({ label, value, checked, disabled, onSelect }: ExtraMenuItemProps): ReactNode {
  const id = useId()
  const navigation = useNavigation()
  const selection = useContext(SelectionContext)
  if (!selection)
    throw new Error('ExtraMenu.Item requires an ExtraMenu parent')
  return (
    <button
      type="button"
      role={checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={checked}
      aria-disabled={disabled || navigation.disabled}
      disabled={disabled}
      className={row}
      onClick={() => {
        if (!navigation.disabled)
          selection.select(id, onSelect)
      }}
    >
      <span className="min-w-0 truncate">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)">{value}</span>
      <span className="grid w-3.5 flex-none place-items-center [&_svg]:size-3.5">
        {selection.pending === id ? <StateDot state="ongoing" /> : checked ? <IconCheckOutlineRegular /> : null}
      </span>
    </button>
  )
}

export const ExtraMenu = Object.assign(Menu, { Item })
