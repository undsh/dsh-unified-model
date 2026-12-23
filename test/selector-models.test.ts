import { describe, expect, it } from 'vitest'
import { getPiAiModelMetadata } from '@/server/model-metadata'
import { providerRowLabel } from '@/utils/model-label'
import { buildModelMetadataTable, lookupModelMetadata } from '@/utils/model-metadata'
import { rankByName } from '@/utils/rank-by-name'
import { mergeSelectorModels, resolveCatalogDisplay } from '@/utils/selector-models'

describe('mergeSelectorModels', () => {
  it('按提供商 ID 限定模型、搜索结果和计费线路，保留模型系列', () => {
    const providers = [
      { id: 'a', name: '同名渠道', models: [
        { id: 'gpt-5', name: 'GPT-5', billingGroup: { group: '外部专线' } },
        { id: 'gemini-3', name: 'Gemini 3' },
      ] },
      { id: 'b', name: '同名渠道', models: [
        { id: 'gpt-5', name: 'GPT-5', billingGroup: { group: '标准' } },
        { id: 'gpt-5', name: 'GPT-5', billingGroup: { group: '高速' } },
        { id: 'claude-opus-4', name: 'Claude Opus 4' },
      ] },
    ]
    const rows = mergeSelectorModels(providers, undefined, { providerId: 'b' })
    expect(rows.map(row => row.group)).toEqual(['OpenAI', 'Anthropic'])
    expect(rows[0].variants.map(v => [v.provider.id, v.model.billingGroup?.group])).toEqual([['b', '标准'], ['b', '高速']])
    expect(rankByName(rows, '外部专线')).toEqual([])
    expect(rankByName(rows, '高速')).toEqual([rows[0]])
    expect(mergeSelectorModels(providers, undefined, { providerId: 'missing' })).toEqual([])
    expect(mergeSelectorModels(providers, undefined)[0].variants).toHaveLength(3)
  })

  it('按系列、供应商和不同线路的组名查找模型，保留所有线路且不重复显示', () => {
    const rows = mergeSelectorModels([
      { id: 'a', name: '北区', models: [
        { id: 'gpt-5', name: 'GPT-5 @ [推荐]极速专线' },
        { id: 'gemini-3', name: 'Gemini 3' },
      ] },
      { id: 'b', name: 'South', displayName: '南区', models: ['[活动]极速 Plus', '海外组'].map(group => ({
        id: 'gpt-5',
        name: 'GPT-5',
        billingGroup: { group },
      })) },
    ], undefined)
    const gpt = rows.find(row => row.group === 'OpenAI')!
    expect(gpt.variants).toHaveLength(3)
    for (const query of ['openai', 'South', '南区', '极速', '极速专线', ' 海外组 ', 'pLuS', '活动', 'gpt-5'])
      expect(rankByName(rows, query)).toEqual([gpt])
    expect(rankByName(rows, '海外专线')).toEqual([])
    expect(rankByName(rows, '  ')).toBe(rows)
  })

  it('未收录的同一模型按 ID 合并，保留自定义名称和所有计费分组', () => {
    const id = 'gpt-6.3-astra'
    const custom = { id: 'custom', name: 'Custom', models: [{ id, name: 'xxxx' }] }
    const routes = {
      id: 'routes',
      name: 'Routes',
      models: ['GPT Pro 2', 'GPT 不降智精选', '活动分组'].map(group => ({
        id,
        name: 'GPT 6.3 Astra @ Routes',
        billingGroup: { group },
      })),
    }
    for (const providers of [[custom, routes], [routes, custom]]) {
      const rows = mergeSelectorModels(providers, undefined)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ displayName: 'GPT 6.3 Astra', group: 'OpenAI' })
      expect(rows[0].variants).toHaveLength(4)
      const variant = rows[0].variants.find(v => v.provider.id === custom.id)!
      expect(variant.model.id).toBe(id)
      expect(variant.parsed.baseName).toBe('xxxx')
      expect(resolveCatalogDisplay(custom.id, id, 'xxxx', undefined, false).providerLabel).toBe('xxxx')
    }
  })

  it('自定义名和其他型号重名时不覆盖真实 ID', async () => {
    const metadata = await getPiAiModelMetadata()
    const rows = mergeSelectorModels([{ id: 'custom', name: 'Custom', models: [
      { id: 'gpt-6.3-astra', name: 'GLM 5.3' },
      { id: 'glm-5.3', name: 'xxxx' },
      { id: 'glm-5.3-flash', name: 'xxxx' },
    ] }], metadata)
    expect(rows.map(row => row.displayName)).toEqual(['GPT 6.3 Astra', 'GLM-5.3', 'GLM-5.3-Flash'])
  })

  it('仅在模型列表去掉渠道，供应商行保留原有后缀', async () => {
    const metadata = await getPiAiModelMetadata()
    const display = resolveCatalogDisplay('gateway', 'raccoon/sn-deepseek-v4-1-flash-1017', 'DeepSeek-V4.1-Flash-1017 · 商汤小浣熊', metadata, false)
    expect(display.displayName).toBe('DeepSeek V4.1 Flash 1017')
    expect(display.providerLabel).toBe('DeepSeek V4.1 Flash 1017 · 商汤小浣熊')
    const flash = resolveCatalogDisplay('source', 'glm-5.3-flash', 'GLM 5.3 · Flash • 渠道 B', metadata, false)
    expect(flash.displayName).toBe('GLM-5.3-Flash')
    expect(flash.providerLabel).toBe('GLM-5.3-Flash • 渠道 B')
  })

  it('使用 pi-ai 匹配完整型号，跨渠道合并拼写变体而不合并 Flash', async () => {
    const rows = mergeSelectorModels([
      {
        id: 'gateway',
        name: 'Gateway',
        models: [
          { id: 'raccoon/sn-glm-5-3', name: 'GLM-5.3 · 商汤小浣熊' },
          { id: 'raccoon/sn-glm-5-3-flash', name: 'GLM-5.3-Flash · 商汤小浣熊' },
        ],
      },
      {
        id: 'source',
        name: 'Source',
        models: [
          { id: 'glm-5.3', name: 'GLM 5.3 @ Source' },
          { id: 'glm-5.3-flash', name: 'GLM 5.3 Flash @ Source' },
        ],
      },
    ], await getPiAiModelMetadata())
    expect(rows.map(row => [row.displayName, row.variants.map(v => v.model.id)])).toEqual([
      ['GLM-5.3', ['raccoon/sn-glm-5-3', 'glm-5.3']],
      ['GLM-5.3-Flash', ['raccoon/sn-glm-5-3-flash', 'glm-5.3-flash']],
    ])
  })

  it('只有基础款元数据时，保留名称或 ID 才有的型号后缀', () => {
    const metadata = buildModelMetadataTable([{ id: 'zai', models: [{ id: 'glm-5.3', name: 'GLM-5.3' }] }])
    const rows = mergeSelectorModels([
      { id: 'a', name: 'A', models: [
        { id: 'glm-5.3', name: 'GLM 5.3' },
        { id: 'glm-5.3-flash', name: 'GLM 5.3' },
        { id: 'glm-5.3-flash-lite', name: 'GLM 5.3 Flash Lite' },
        { id: 'glm-53', name: 'GLM 53' },
      ] },
      { id: 'b', name: 'B', models: [{ id: 'glm-5.3', name: 'GLM 5.3 Flash' }] },
    ], metadata)
    expect(rows.map(row => row.variants.length)).toEqual([1, 2, 1, 1])
    expect(rows[1].displayName).toBe('GLM 5.3 Flash')
  })

  it('仅将有对应计费分组的数字快照归并，保留不同版本和原始线路', async () => {
    const providers = [
      { id: 'a', name: 'A', models: [
        { id: 'raccoon/sn-deepseek-v4-1-flash-1017', name: 'DeepSeek-V4.1-Flash-1017 · 商汤小浣熊' },
        { id: 'deepseek-v4.1-flash-1018', name: 'DeepSeek V4.1 Flash 1018' },
      ] },
      { id: 'b', name: 'B', models: [
        { id: 'deepseek-flash', name: 'DeepSeek Flash @ B', billingGroup: { group: '[满血] DeepSeek', ratio: '0.65x' } },
        { id: 'deepseek-flash', name: 'DeepSeek Flash @ B', billingGroup: { group: '[低价] DeepSeek 1017', ratio: '0.5x' } },
        { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
        { id: 'deepseek-v4.1-pro', name: 'DeepSeek V4.1 Pro' },
      ] },
    ]
    const metadata = await getPiAiModelMetadata()
    for (const order of [providers, [...providers].reverse()]) {
      const rows = mergeSelectorModels(order, metadata)
      expect(rows).toHaveLength(4)
      const flash = rows.find(row => row.displayName === 'DeepSeek V4.1 Flash')!
      expect(flash.variants).toHaveLength(3)
      const routes = flash.providers.find(item => item.provider.id === 'b')!.variants
      expect(routes.map(v => [providerRowLabel(v, flash.displayName, routes.length), v.multiplier?.label])).toEqual([
        ['DeepSeek', '0.65x'],
        ['DeepSeek 1017', '0.5x'],
      ])
    }
  })

  it('只折叠同目录中确认的计费标签和推理档位，保留 Fast 及其他供应商的独立型号', () => {
    const rows = mergeSelectorModels([
      { id: 'one', name: 'One', models: [
        { id: 'model-1', name: 'Model 1', reasoning: { efforts: [{ id: 'high', name: '高' }] } },
        { id: '[次]model-1', name: '[次]Model 1', billingGroup: { group: '[按次] Model' } },
        { id: 'model-1-high', name: 'Model 1 High' },
        { id: 'model-1-fast', name: 'Model 1 Fast' },
      ] },
      { id: 'two', name: 'Two', models: [{ id: 'model-1-high', name: 'Model 1 High' }] },
    ], undefined)
    expect(rows.map(row => row.variants.map(v => v.model.id))).toEqual([
      ['model-1', '[次]model-1', 'model-1-high'],
      ['model-1-fast'],
      ['model-1-high'],
    ])
  })

  it('别名有歧义时不按注册顺序决定，精确 ID 仍然有效', () => {
    const metadata = buildModelMetadataTable([{ id: 'source', models: [
      { id: 'a-b', name: 'Alpha' },
      { id: 'ab', name: 'Beta' },
    ] }])
    expect(lookupModelMetadata(metadata, ['a_b'])).toBeUndefined()
    expect(lookupModelMetadata(metadata, ['a-b'])?.name).toBe('Alpha')
    expect(lookupModelMetadata(metadata, ['ab'])?.name).toBe('Beta')
  })
})
