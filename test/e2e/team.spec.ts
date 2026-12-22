import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from './setup'

const PICKER = /^(?:选择模型，当前|Select model, current) DeepSeek V4\.1 Flash/u
const TEAM_SWITCH = /^(?:启用智能体团队协作|Enable agent teamwork)$/u

describe('agent teamwork switch in the session model menu', () => {
  beforeAll(commands.launch)
  afterAll(commands.close)

  it('enables agent teamwork and persists the choice across reloads', async () => {
    const page = await commands.page()
    const pageErrors: string[] = []
    page.on('pageerror', error => pageErrors.push(String(error)))

    const notice = page.getByRole('dialog').getByRole('button', { name: /^(?:继续|Continue)$/u })
    const session = page.getByRole('treeitem', { selected: true })
    await notice.or(session).first().waitFor()
    if (await notice.isVisible())
      await notice.click()
    await session.waitFor()

    await page.evaluate(() => {
      localStorage.setItem('dsh-unified-model:preferences:v1', JSON.stringify({ takeoverComposer: true }))
    })
    await commands.reload()

    await page.getByRole('button', { name: PICKER }).click()
    const teamSwitch = page.getByRole('switch', { name: TEAM_SWITCH })
    await teamSwitch.waitFor()
    expect(await teamSwitch.getAttribute('aria-checked')).toBe('false')
    expect(await teamSwitch.isDisabled()).toBe(false)

    await teamSwitch.click()
    await expect.poll(() => teamSwitch.getAttribute('aria-checked'), { timeout: 15_000 }).toBe('true')
    await expect.poll(() => teamSwitch.isDisabled(), { timeout: 15_000 }).toBe(false)

    await commands.reload()
    await page.getByRole('button', { name: PICKER }).click()
    const persisted = page.getByRole('switch', { name: TEAM_SWITCH })
    await persisted.waitFor()
    expect(await persisted.getAttribute('aria-checked')).toBe('true')
    await persisted.click()
    await expect.poll(() => persisted.getAttribute('aria-checked'), { timeout: 15_000 }).toBe('false')
    await expect.poll(() => persisted.isDisabled(), { timeout: 15_000 }).toBe(false)
    expect(pageErrors).toEqual([])
  })
})
