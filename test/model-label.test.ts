import type { ModelLabelRecognizer, MultiplierRecognizer } from '@/utils/model-label'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LABEL_RECOGNIZERS,
  DEFAULT_MULTIPLIER_RECOGNIZERS,
  mergeCatalogModels,
  normalizeModelMergeKey,
  parseDescriptionCaption,
  parseModelLabel,
  parseModelMultiplier,
  providerRowLabel,
  tagHueFor,
} from '@/utils/model-label'
import {
  buildModelMetadataTable,
  canonicalModelMergeKey,
  resolveModelDisplay,
} from '@/utils/model-metadata'

describe('parseModelLabel', () => {
  it('keeps plain model names without separator intact', () => {
    expect(parseModelLabel('deepseek-chat')).toEqual({
      baseName: 'deepseek-chat',
      tags: [],
      groupName: '',
    })
  })

  it('splits base model name, leading bracket tags, and group name', () => {
    const parsed = parseModelLabel('deepseek-flash @ [低价][满血] DeepSeek 1017')
    expect(parsed.baseName).toBe('deepseek-flash')
    expect(parsed.variantText).toBe('[低价][满血] DeepSeek 1017')
    expect(parsed.tags.map(tag => tag.text)).toEqual(['低价', '满血'])
    expect(parsed.groupName).toBe('DeepSeek 1017')
  })

  it('splits on the last " @ " when multiple separators appear', () => {
    const parsed = parseModelLabel('org @ model-v2 @ [稳定] 线路 A')
    expect(parsed.baseName).toBe('org @ model-v2')
    expect(parsed.variantText).toBe('[稳定] 线路 A')
    expect(parsed.tags.map(tag => tag.text)).toEqual(['稳定'])
    expect(parsed.groupName).toBe('线路 A')
  })

  it('falls back to the original name when either side of " @ " is empty', () => {
    expect(parseModelLabel(' @ [低价] 线路')).toEqual({
      baseName: ' @ [低价] 线路',
      tags: [],
      groupName: '',
    })
    expect(parseModelLabel('deepseek-flash @ ')).toEqual({
      baseName: 'deepseek-flash @ ',
      tags: [],
      groupName: '',
    })
    expect(parseModelLabel('   @   ')).toEqual({
      baseName: '   @   ',
      tags: [],
      groupName: '',
    })
  })

  it('preserves empty bracket tags as plain group text', () => {
    const onlyEmpty = parseModelLabel('deepseek-flash @ [] 线路 A')
    expect(onlyEmpty.baseName).toBe('deepseek-flash')
    expect(onlyEmpty.tags).toEqual([])
    expect(onlyEmpty.groupName).toBe('[] 线路 A')

    const whitespaceEmpty = parseModelLabel('deepseek-flash @ [  ] 线路 B')
    expect(whitespaceEmpty.tags).toEqual([])
    expect(whitespaceEmpty.groupName).toBe('[  ] 线路 B')

    const mixedEmpty = parseModelLabel('deepseek-flash @ [低价][] 线路 C')
    expect(mixedEmpty.tags.map(tag => tag.text)).toEqual(['低价'])
    expect(mixedEmpty.groupName).toBe('[] 线路 C')
  })

  it('preserves unclosed bracket tags as plain group text', () => {
    const unclosed = parseModelLabel('deepseek-flash @ [未闭合 线路 A')
    expect(unclosed.baseName).toBe('deepseek-flash')
    expect(unclosed.tags).toEqual([])
    expect(unclosed.groupName).toBe('[未闭合 线路 A')

    const trailingUnclosed = parseModelLabel('deepseek-flash @ [低价][未闭合 线路 B')
    expect(trailingUnclosed.tags.map(tag => tag.text)).toEqual(['低价'])
    expect(trailingUnclosed.groupName).toBe('[未闭合 线路 B')
  })

  it('supports tag-only variants and plain group-name variants', () => {
    const tagsOnly = parseModelLabel('glm-5.4 @ [低价][满血]')
    expect(tagsOnly.baseName).toBe('glm-5.4')
    expect(tagsOnly.tags.map(tag => tag.text)).toEqual(['低价', '满血'])
    expect(tagsOnly.groupName).toBe('')

    const groupOnly = parseModelLabel('glm-5.4 @ 默认分组')
    expect(groupOnly.baseName).toBe('glm-5.4')
    expect(groupOnly.tags).toEqual([])
    expect(groupOnly.groupName).toBe('默认分组')
  })

  it('hashes identical tag labels to a deterministic hue', () => {
    expect(tagHueFor('低价')).toBe(tagHueFor('低价'))
    expect(tagHueFor(' 低价 ')).toBe(tagHueFor('低价'))
    expect(tagHueFor('满血')).toBe(tagHueFor('满血'))
  })

  it('allows extending label recognition via ordered recognizers', () => {
    const colonRecognizer: ModelLabelRecognizer = (name) => {
      const idx = name.indexOf(' :: ')
      if (idx <= 0)
        return undefined
      return {
        baseName: name.slice(0, idx),
        variantText: name.slice(idx + 4),
        tags: [],
        groupName: name.slice(idx + 4),
      }
    }
    const parsed = parseModelLabel('custom-model :: EU', [colonRecognizer, ...DEFAULT_LABEL_RECOGNIZERS])
    expect(parsed.baseName).toBe('custom-model')
    expect(parsed.groupName).toBe('EU')
  })

  it('reads provider captions from the description when the name only carries the provider suffix', () => {
    const parsed = parseModelLabel('DeepSeek V4.1 Flash @ Gateway', DEFAULT_LABEL_RECOGNIZERS, {
      providerName: 'Gateway',
      description: '低价 · 满血 · 国模 · 0.65x',
    })
    expect(parsed.baseName).toBe('DeepSeek V4.1 Flash')
    expect(parsed.variantText).toBe('低价 · 满血 · 国模')
    expect(parsed.tags.map(tag => tag.text)).toEqual(['低价', '满血'])
    expect(parsed.groupName).toBe('国模')
  })

  it('strips the provider suffix alone when the description names no group', () => {
    const parsed = parseModelLabel('DeepSeek V4.1 Flash @ Gateway', DEFAULT_LABEL_RECOGNIZERS, {
      providerName: 'Gateway',
    })
    expect(parsed.baseName).toBe('DeepSeek V4.1 Flash')
    expect(parsed.variantText).toBe('Gateway')
    expect(parsed.tags).toEqual([])
    expect(parsed.groupName).toBe('')
  })

  it('keeps name bracket tags when the description supplies the channel group', () => {
    const parsed = parseModelLabel('glm-5.4 @ [低价] Gateway', DEFAULT_LABEL_RECOGNIZERS, {
      providerName: 'Gateway',
      description: '国模 · 0.9x',
    })
    expect(parsed.baseName).toBe('glm-5.4')
    expect(parsed.tags.map(tag => tag.text)).toEqual(['低价'])
    expect(parsed.groupName).toBe('国模')
  })

  it('leaves a variant suffix that is not the provider name to the generic recognizer', () => {
    const parsed = parseModelLabel('glm-5.4 @ [低价] 线路 A', DEFAULT_LABEL_RECOGNIZERS, {
      providerName: 'Gateway',
      description: '国模 · 0.9x',
    })
    expect(parsed.baseName).toBe('glm-5.4')
    expect(parsed.tags.map(tag => tag.text)).toEqual(['低价'])
    expect(parsed.groupName).toBe('线路 A')
  })
})

describe('parseDescriptionCaption', () => {
  it('separates bracketed tags from the group, ratio and context', () => {
    const description = '[低价] [满血] Route 1017 · 分组倍率：0.5 × · 上下文 1024K'
    const parsed = parseDescriptionCaption(description)
    expect(parsed?.tags.map(tag => tag.text)).toEqual(['低价', '满血'])
    expect(parsed?.groupName).toBe('Route 1017')
    expect(parseModelMultiplier({ description })?.label).toBe('0.5x')
    expect(parseDescriptionCaption('分组倍率 0.28x')).toBeUndefined()
    expect(parseModelMultiplier({ description: '0.28 x' })?.value).toBe(0.28)
    expect(parseModelMultiplier({ description: '1024 × 768' })).toBeUndefined()
  })

  it('splits tags and group name while dropping ratio and capacity segments', () => {
    expect(parseDescriptionCaption('低价 · 满血 · 国模 · 0.65x')).toEqual({
      tags: [
        { text: '低价', hue: tagHueFor('低价') },
        { text: '满血', hue: tagHueFor('满血') },
      ],
      groupName: '国模',
      text: '低价 · 满血 · 国模',
    })
    expect(parseDescriptionCaption('低价 · 国模 · 上下文 200K · 1x')).toEqual({
      tags: [{ text: '低价', hue: tagHueFor('低价') }],
      groupName: '国模',
      text: '低价 · 国模',
    })
  })

  it('returns undefined when the description carries no label text', () => {
    expect(parseDescriptionCaption(undefined)).toBeUndefined()
    expect(parseDescriptionCaption('')).toBeUndefined()
    expect(parseDescriptionCaption('1.5x')).toBeUndefined()
    expect(parseDescriptionCaption('上下文 200K')).toBeUndefined()
  })
})

describe('parseModelMultiplier', () => {
  it('returns undefined when no multiplier is present or text contains non-multiplier x tokens', () => {
    expect(parseModelMultiplier({})).toBeUndefined()
    expect(parseModelMultiplier({ description: '通用对话模型' })).toBeUndefined()
    expect(parseModelMultiplier({ description: '支持 1024x768 图像输出与 0x1f 编码' })).toBeUndefined()
    expect(parseModelMultiplier({ description: '基于 gpt-4x 架构' })).toBeUndefined()
  })

  it('parses discount, neutral, and surcharge multipliers from keyword and bare formats', () => {
    expect(parseModelMultiplier({ description: '分组倍率 0.5x' })).toEqual({
      value: 0.5,
      label: '0.5x',
      tone: 'discount',
    })
    expect(parseModelMultiplier({ description: '倍率：0.5×' })).toEqual({
      value: 0.5,
      label: '0.5x',
      tone: 'discount',
    })
    expect(parseModelMultiplier({ description: '0.5x' })).toEqual({
      value: 0.5,
      label: '0.5x',
      tone: 'discount',
    })
    expect(parseModelMultiplier({ description: '分组倍率 1x' })).toEqual({
      value: 1,
      label: '1x',
      tone: 'neutral',
    })
    expect(parseModelMultiplier({ description: '1.0×' })).toEqual({
      value: 1,
      label: '1x',
      tone: 'neutral',
    })
    expect(parseModelMultiplier({ description: '分组倍率 1.5x' })).toEqual({
      value: 1.5,
      label: '1.5x',
      tone: 'surcharge',
    })
    expect(parseModelMultiplier({ description: '1.5×' })).toEqual({
      value: 1.5,
      label: '1.5x',
      tone: 'surcharge',
    })
  })

  it('prefers description over badgeText and falls back to badgeText when description has no multiplier', () => {
    expect(parseModelMultiplier({
      description: '分组倍率 0.5x',
      badgeText: '1.5x',
    })).toEqual({
      value: 0.5,
      label: '0.5x',
      tone: 'discount',
    })

    expect(parseModelMultiplier({
      description: '标准模型',
      badgeText: '1.5x',
    })).toEqual({
      value: 1.5,
      label: '1.5x',
      tone: 'surcharge',
    })
  })

  it('supports custom ordered multiplier recognizers', () => {
    const percentRecognizer: MultiplierRecognizer = (text) => {
      const match = /(\d+)%/u.exec(text)
      if (!match?.[1])
        return undefined
      const value = Number(match[1]) / 100
      return {
        value,
        label: `${value}x`,
        tone: value < 1 ? 'discount' : value > 1 ? 'surcharge' : 'neutral',
      }
    }
    expect(parseModelMultiplier({ description: '折扣 50%' }, [percentRecognizer, ...DEFAULT_MULTIPLIER_RECOGNIZERS])).toEqual({
      value: 0.5,
      label: '0.5x',
      tone: 'discount',
    })
  })
})

describe('normalizeModelMergeKey and mergeCatalogModels', () => {
  it('normalizes trim, case, and repeated whitespace for merge keys', () => {
    expect(normalizeModelMergeKey('  DeepSeek   Flash  ')).toBe('deepseek flash')
    expect(normalizeModelMergeKey('deepseek\t\nflash')).toBe('deepseek flash')
    expect(normalizeModelMergeKey('DEEPSEEK-FLASH')).toBe('deepseek-flash')
  })

  it('merges same base models across providers while preserving every provider/model variant', () => {
    const merged = mergeCatalogModels([
      {
        id: 'official',
        name: '官方服务',
        models: [
          { id: 'deepseek-flash', name: 'deepseek-flash' },
          { id: 'plain-only', name: 'plain-only' },
        ],
      },
      {
        id: 'relay',
        name: '聚合网关',
        models: [
          {
            id: 'relay-flash-1',
            name: '  DeepSeek-Flash  @ [低价][满血] DeepSeek 1017',
            description: '分组倍率 0.5x',
          },
          {
            id: 'relay-flash-2',
            name: 'deepseek-flash @ [低价][备用] DeepSeek 1017',
            description: '分组倍率 1x',
          },
          {
            id: 'relay-flash-3',
            name: 'deepseek-flash @ [高配] 专属线路',
            badge: { text: '1.5x', tone: 'warning' },
          },
        ],
      },
    ])

    expect(merged).toHaveLength(2)

    const flash = merged[0]!
    expect(flash.key).toBe('deepseek-flash')
    expect(flash.name).toBe('deepseek-flash')
    expect(flash.variants).toHaveLength(4)
    expect(flash.variants.map(v => `${v.provider.id}:${v.model.id}`)).toEqual([
      'official:deepseek-flash',
      'relay:relay-flash-1',
      'relay:relay-flash-2',
      'relay:relay-flash-3',
    ])
    expect(flash.providers.map(p => ({ id: p.provider.id, count: p.variants.length }))).toEqual([
      { id: 'official', count: 1 },
      { id: 'relay', count: 3 },
    ])
    expect(flash.variants[0]!.multiplier).toBeUndefined()
    expect(flash.variants[1]!.multiplier).toEqual({ value: 0.5, label: '0.5x', tone: 'discount' })
    expect(flash.variants[1]!.multiplierFromBadge).toBe(false)
    expect(flash.variants[2]!.multiplier).toEqual({ value: 1, label: '1x', tone: 'neutral' })
    expect(flash.variants[3]!.multiplier).toEqual({ value: 1.5, label: '1.5x', tone: 'surcharge' })
    expect(flash.variants[3]!.multiplierFromBadge).toBe(true)

    const plain = merged[1]!
    expect(plain.key).toBe('plain-only')
    expect(plain.name).toBe('plain-only')
    expect(plain.variants).toHaveLength(1)
    expect(plain.providers).toHaveLength(1)
  })

  it('merges aliased IDs and display names into one canonical model group when resolveMergeKey is supplied', () => {
    const metadata = buildModelMetadataTable([
      {
        id: 'deepseek',
        models: [
          { id: 'deepseek-flash', name: 'DeepSeek V4.1 Flash' },
          { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
        ],
      },
      {
        id: 'anthropic',
        models: [
          { id: 'claude-opus-4-7', name: 'Claude Opus 4.7' },
        ],
      },
    ])

    const merged = mergeCatalogModels(
      [
        {
          id: 'deepseek-account',
          name: 'DeepSeek',
          models: [
            { id: 'deepseek-flash', name: 'DeepSeek V4.1 Flash' },
            { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
          ],
        },
        {
          id: 'gateway',
          name: 'Gateway',
          models: [
            { id: 'gw-1', name: 'DeepSeek-V4.1-Flash @ [低价] 线路 A', description: '0.5x' },
            { id: 'gw-2', name: 'deepseek-flash @ [满血] DeepSeek 1017', description: '1x' },
            { id: 'gw-3', name: 'DeepSeek-V4.1-Pro @ [高配] 线路 B', description: '1.5x' },
            { id: 'gw-4', name: 'anthropic/claude-opus-4-7 @ [低价] Claude' },
            { id: 'gw-5', name: 'claude-opus-4.7 @ [高速] Claude' },
          ],
        },
      ],
      {
        resolveMergeKey: ({ provider, model, parsed }) => {
          const resolved = resolveModelDisplay({
            metadata,
            candidateIds: [parsed.baseName, model.id, `${provider.id}/${model.id}`],
            fallbackId: parsed.baseName,
          })
          return canonicalModelMergeKey(resolved.group, resolved.displayName)
        },
      },
    )

    expect(merged).toHaveLength(4)
    expect(merged.map(group => ({ key: group.key, count: group.variants.length }))).toEqual([
      { key: 'deepseek\0deepseek v4 1 flash', count: 3 },
      { key: 'deepseek\0deepseek v4 pro', count: 1 },
      { key: 'deepseek\0deepseek v4 1 pro', count: 1 },
      { key: 'anthropic\0claude opus 4 7', count: 2 },
    ])
  })

  it('同一模型的多个计费分组保留裸模型 ID 和各自的倍率', () => {
    const model = 'deepseek-flash'
    const official = '[满血][官Key] DeepSeek'
    const budget = '[低价][满血] DeepSeek 1017'
    const provider = {
      id: 'gateway',
      name: 'Gateway',
      models: [{ group: official, ratio: '0.65x' }, { group: budget, ratio: '0.5x' }].map(billingGroup => ({
        id: model,
        name: 'DeepSeek V4.1 Flash @ Gateway',
        description: '满血 · 官Key · DeepSeek · 0.65x',
        billingGroup,
      })),
    }
    const merged = mergeCatalogModels([provider])
    expect(merged).toHaveLength(1)
    const { variants } = merged[0].providers[0]
    expect(variants.map(v => providerRowLabel(v, v.parsed.baseName, variants.length))).toEqual(['DeepSeek', 'DeepSeek 1017'])
    expect(merged[0].variants.map(v => [v.model.id, v.model.billingGroup?.group, v.parsed.groupName, v.multiplier?.label])).toEqual([
      [model, official, 'DeepSeek', '0.65x'],
      [model, budget, 'DeepSeek 1017', '0.5x'],
    ])
  })

  it('只有一个分组时，供应商条目使用完整模型名而非 GPT 分组名', () => {
    const [luna] = mergeCatalogModels([
      { id: 'gateway', name: 'Gateway', models: [{ id: 'gpt-6-luna', name: 'GPT-6 Luna @ Gateway', description: '官key · GPT · 0.9x' }] },
      { id: 'magpie', name: 'Magpie', models: [{ id: 'gpt-6-luna', name: 'GPT-6 Luna' }] },
    ])
    const { variants } = luna.providers[0]
    const [variant] = variants
    expect(providerRowLabel(variant, variant.parsed.baseName, variants.length)).toBe('GPT-6 Luna')
    expect(variant.parsed.groupName).toBe('GPT')
    expect(variant.parsed.tags.map(tag => tag.text)).toEqual(['官key'])
    expect(variant.multiplier?.label).toBe('0.9x')
  })

  it('区分 GPT-6 Luna 模型名和 GPT 分组，不沿用其他分组的倍率', () => {
    const model = 'gpt-6-luna'
    const provider = {
      id: 'gateway',
      name: 'Gateway',
      models: [{ group: '[官key] GPT', ratio: '0.9x' }, { group: '备用' }].map(billingGroup => ({
        id: model,
        name: 'GPT-6 Luna @ Gateway',
        description: '官key · GPT · 0.9x',
        billingGroup,
      })),
    }
    const [luna] = mergeCatalogModels([provider, { id: 'magpie', name: 'Magpie', models: [{ id: model, name: 'GPT-6 Luna' }] }])
    expect(luna.providers).toHaveLength(2)
    expect(luna.variants[0].parsed).toMatchObject({ baseName: 'GPT-6 Luna', groupName: 'GPT' })
    expect(luna.variants[1].multiplier).toBeUndefined()
  })

  it('parses provider captions from descriptions during catalog merging', () => {
    const merged = mergeCatalogModels([
      {
        id: 'gateway',
        name: 'Gateway',
        models: [
          {
            id: 'deepseek-v4.1-flash',
            name: 'DeepSeek V4.1 Flash @ Gateway',
            description: '低价 · 满血 · 国模 · 0.65x',
          },
          {
            id: 'gpt-5.4',
            name: 'GPT-5.4 @ Gateway',
            description: '高价 · 1.2x',
          },
          {
            id: 'glm-5.3',
            name: 'GLM-5.3 @ Gateway',
          },
        ],
      },
    ])

    const flash = merged[0]!.variants[0]!
    expect(flash.parsed.baseName).toBe('DeepSeek V4.1 Flash')
    expect(flash.parsed.tags.map(tag => tag.text)).toEqual(['低价', '满血'])
    expect(flash.parsed.groupName).toBe('国模')
    expect(flash.multiplier).toEqual({ value: 0.65, label: '0.65x', tone: 'discount' })

    const gpt = merged[1]!.variants[0]!
    expect(gpt.parsed.tags.map(tag => tag.text)).toEqual([])
    expect(gpt.parsed.groupName).toBe('高价')
    expect(gpt.multiplier).toEqual({ value: 1.2, label: '1.2x', tone: 'surcharge' })

    const glm = merged[2]!.variants[0]!
    expect(glm.parsed.groupName).toBe('')
    expect(glm.parsed.variantText).toBe('Gateway')
    expect(glm.multiplier).toBeUndefined()
  })
})
