import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from './setup'

describe('dsh-unified-model in the official DSH shell', () => {
  beforeAll(commands.launch)
  afterAll(commands.close)

  it('opens the authenticated shell', async () => {
    const url = new URL((await commands.page()).url())
    expect(url.protocol).toMatch(/^https?:$/u)
    expect(url.pathname).toBe('/')
  })

  it('renders the shell and serves unified-model host routes', async () => {
    const page = await commands.page()
    expect(await page.locator('body').isVisible()).toBe(true)
    expect(await page.title()).not.toBe('')

    const catalog = await commands.request('/api/unified-model/catalog', { method: 'GET' })
    expect(catalog.status).toBe(200)
    expect(catalog.body).toMatchObject({
      groups: expect.any(Array),
      failures: expect.any(Array),
    })

    const current = await commands.request('/api/unified-model/default', { method: 'GET' })
    expect(current.status).toBe(200)
    expect(current.body).toMatchObject({
      selection: expect.objectContaining({
        provider: expect.any(String),
        model: expect.any(String),
      }),
    })

    const metadata = await commands.request('/api/unified-model/metadata', { method: 'GET' })
    expect(metadata.status).toBe(200)
    expect(metadata.body).toMatchObject({
      models: expect.objectContaining({
        'deepseek-flash': {
          name: 'DeepSeek V4.1 Flash',
          group: 'DeepSeek',
        },
      }),
    })

    const invalid = await commands.request('/api/unified-model/default', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider: '', model: '' }),
    })
    expect(invalid.status).toBe(400)
  })

  it('shows localized metadata and opens settings from the Plugins page component row', async () => {
    const page = await commands.page()
    const pageErrors: string[] = []
    page.on('pageerror', error => pageErrors.push(String(error)))

    const pluginsButton = page.locator('button[aria-label="插件"], button[aria-label="Plugins"]').first()
    await pluginsButton.waitFor({ state: 'visible', timeout: 45_000 })

    // Dismiss any first-run modal that mounts asynchronously over the shell before clicking the sidebar.
    const modalDialog = page.locator('[role="dialog"]').first()
    await modalDialog.waitFor({ state: 'visible', timeout: 2_500 }).catch(() => {})
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!(await modalDialog.isVisible().catch(() => false)))
        break
      const closeBtn = modalDialog.locator('button[aria-label*="关闭"], button[aria-label*="Close"], button').first()
      if (await closeBtn.isVisible().catch(() => false))
        await closeBtn.click().catch(() => {})
      await page.keyboard.press('Escape')
      await modalDialog.waitFor({ state: 'hidden', timeout: 2_000 }).catch(() => {})
    }

    await pluginsButton.click()

    await page.locator('[data-plugin-panel]').waitFor({ state: 'visible', timeout: 45_000 })
    const bundleCard = page.locator('[data-plugin-package="dsh-unified-model"]')
    await bundleCard.waitFor({ state: 'visible', timeout: 45_000 })
    const openBundleButton = bundleCard.locator('button').first()
    const cardTitle = (await openBundleButton.textContent())?.trim() ?? ''
    expect(cardTitle).toMatch(/Unified Model Selector|统一模型选择器/u)
    await openBundleButton.click()

    const bundleDetail = page.locator('[data-plugin-detail="dsh-unified-model"]')
    await bundleDetail.waitFor({ state: 'visible', timeout: 45_000 })
    await bundleDetail.locator('[data-plugin-config]').waitFor({ state: 'visible', timeout: 45_000 })

    const rowOpenButton = bundleDetail.locator('[data-plugin-rows] [data-plugin-row] button').first()
    await rowOpenButton.waitFor({ state: 'visible', timeout: 45_000 })
    await rowOpenButton.click()

    const rowDetail = page.locator('[data-plugin-row-detail="dsh-unified-model#dsh-unified-model"]')
    await rowDetail.waitFor({ state: 'visible', timeout: 45_000 })
    await rowDetail.locator('[data-plugin-config]').waitFor({ state: 'visible', timeout: 45_000 })
    const grouping = rowDetail.getByRole('group', { name: /^(?:分组形式|Group by)$/u })
    await grouping.getByRole('button', { name: /^(?:提供商|Provider)$/u }).click()
    const storedGrouping = () => page.evaluate(() => JSON.parse(localStorage.getItem('dsh-unified-model:preferences:v1') ?? '{}').grouping)
    expect(await storedGrouping()).toBe('provider')
    await grouping.getByRole('button', { name: /^(?:模型|Model)$/u }).click()
    expect(await storedGrouping()).toBe('model')
    expect(pageErrors).toEqual([])
  })

  it('persists session model and effort changes without changing the global default', async () => {
    await (await commands.page()).context().close()
    const page = await commands.page(true)
    const initial = await commands.request('/api/unified-model/default')
    expect(initial.body).toMatchObject({ selection: { provider: 'local-catalog', model: 'deepseek-flash' } })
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
    const picker = page.getByRole('button', { name: /^(?:选择模型，当前|Select model, current) DeepSeek V4\.1 Flash/u })
    await picker.click({ timeout: 30_000 })
    const group = page.locator('[data-root-cell="group"]')
    expect(await group.textContent()).toContain('DeepSeek V4.1 Flash')
    const slider = page.getByRole('slider', { name: /^(?:推理等级|Effort)$/u })
    const bounds = await slider.boundingBox()
    if (!bounds)
      throw new Error('Missing reasoning slider')
    const y = bounds.y + bounds.height / 2
    await page.mouse.move(bounds.x + 6, y)
    await page.mouse.down()
    await page.mouse.move(bounds.x + bounds.width - 2, y, { steps: 12 })
    await page.mouse.up()
    const maximum = page.getByRole('button', { name: /DeepSeek V4\.1 Flash.*(?:最高|Max)$/u })
    await maximum.waitFor({ timeout: 5000 })
    await commands.reload()
    await maximum.click({ timeout: 10000 })
    await page.locator('[data-root-cell="model"]').click()
    await page.getByRole('menuitem', { name: /GPT-5\.4/u }).click()
    await page.getByRole('menuitemradio', { name: /GPT-5\.4/u }).click()
    await page.getByRole('button', { name: /^(?:选择模型，当前|Select model, current) GPT-5\.4/u }).click()
    await page.getByRole('slider', { name: /^(?:推理等级|Effort)$/u }).press('End')
    const changed = page.getByRole('button', { name: /GPT-5\.4.*(?:高|High)$/u })
    await changed.waitFor({ timeout: 30_000 })
    await commands.reload()
    await changed.waitFor({ timeout: 30_000 })
    await page.evaluate(() => {
      localStorage.setItem('dsh-unified-model:preferences:v1', JSON.stringify({ takeoverComposer: true, slider: { enabled: false } }))
    })
    await commands.reload()
    await changed.click()
    await page.locator('[data-root-cell="effort"]').click()
    await page.getByRole('menuitemradio', { name: /^(?:低|Low)$/u }).click()
    await page.getByRole('button', { name: /GPT-5\.4.*(?:低|Low)$/u }).waitFor()
    await page.evaluate(() => {
      localStorage.setItem('dsh-unified-model:preferences:v1', JSON.stringify({ takeoverComposer: true, grouping: 'provider' }))
    })
    await commands.reload()
    await changed.or(page.getByRole('button', { name: /GPT-5\.4.*(?:低|Low)$/u })).click()
    expect(await group.textContent()).toContain('Local Catalog')
    await group.click()
    await page.getByRole('menuitem', { name: /DeepSeek V4\.1 Flash/u }).click()
    await page.getByRole('menuitemradio', { name: /DeepSeek V4\.1 Flash/u }).click()
    await picker.waitFor()
    expect(await commands.request('/api/unified-model/default')).toEqual(initial)
  })
})
