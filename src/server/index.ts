import type { Context } from '@deepseek-ai/cordis'
import type { ModelSelection } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-api-settings-controller'
import type { PeerScope } from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-llm'
/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Buffer } from 'node:buffer'
import { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { getPiAiModelMetadata } from '@/server/model-metadata'

const PREFIX = '/api/unified-model'

class SelectionError extends Error {}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'cache-control': 'no-store',
      'content-type': 'application/json; charset=utf-8',
    },
  })
}

function failure(status: number, message: string): Response {
  return json({ message }, status)
}

function parseSelectionBody(body: unknown): ModelSelection {
  if (typeof body !== 'object' || body === null)
    throw new SelectionError('invalid_selection')
  const record = body as Record<string, unknown>
  const provider = typeof record.provider === 'string' ? record.provider.trim() : ''
  const model = typeof record.model === 'string' ? record.model.trim() : ''
  if (provider === '' || model === '')
    throw new SelectionError('invalid_selection')
  if (record.reasoningEffort !== undefined && typeof record.reasoningEffort !== 'string')
    throw new SelectionError('invalid_selection')
  const reasoningEffort = typeof record.reasoningEffort === 'string' ? record.reasoningEffort.trim() : undefined
  return {
    provider,
    model,
    ...(reasoningEffort ? { reasoningEffort: ReasoningEffortId(reasoningEffort) } : {}),
  }
}

async function saveDefaultSelection(ctx: Context, requested: ModelSelection): Promise<ModelSelection> {
  const defaultModel = ctx.get('agentDefaultModel') as Context['agentDefaultModel'] | undefined
  if (!defaultModel)
    throw new Error('default_model_unavailable')
  const llm = ctx.get('llm') as Context['llm'] | undefined
  let resolved: ModelSelection = requested
  if (llm) {
    try {
      const call = await llm.resolveCallConfig({
        provider: requested.provider,
        model: requested.model,
        ...(requested.reasoningEffort ? { reasoningEffort: requested.reasoningEffort } : {}),
      })
      resolved = {
        provider: call.provider,
        model: call.model,
        ...(call.reasoningEffort ? { reasoningEffort: call.reasoningEffort } : {}),
      }
    }
    catch (error) {
      throw new SelectionError(error instanceof Error ? error.message : 'invalid_selection')
    }
  }
  await defaultModel.saveSelection(resolved)
  return defaultModel.currentSelection()
}

async function readRequestBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '')
    throw new SelectionError('invalid_selection')
  try {
    return JSON.parse(text)
  }
  catch {
    throw new SelectionError('invalid_selection')
  }
}

async function answer(ctx: Context, req: IncomingMessage, peer?: PeerScope): Promise<Response> {
  if (peer?.principal.kind !== 'owner')
    return failure(401, 'owner_required')
  const { pathname } = new URL(req.url ?? '/', 'http://127.0.0.1')
  const action = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : ''
  try {
    if (req.method === 'GET' && action === '/catalog') {
      const controller = ctx.get('modelController') as Context['modelController'] | undefined
      if (!controller)
        return failure(503, 'model_controller_unavailable')
      return json(await controller.catalog())
    }
    if (req.method === 'GET' && action === '/metadata')
      return json({ models: await getPiAiModelMetadata() })
    if (action === '/default') {
      const defaultModel = ctx.get('agentDefaultModel') as Context['agentDefaultModel'] | undefined
      if (!defaultModel)
        return failure(503, 'default_model_unavailable')
      if (req.method === 'GET')
        return json({ selection: defaultModel.currentSelection() })
      if (req.method === 'PATCH') {
        const selection = await saveDefaultSelection(ctx, parseSelectionBody(await readRequestBody(req)))
        return json({ selection })
      }
    }
    return failure(404, 'not_found')
  }
  catch (error) {
    if (error instanceof SelectionError)
      return failure(400, error.message)
    return failure(500, error instanceof Error ? error.message : String(error))
  }
}

/** Serve one admitted `/api/unified-model/*` request and write its response. */
export function createUnifiedModelHandler(ctx: Context) {
  return async (req: IncomingMessage, res: ServerResponse, peer?: PeerScope): Promise<void> => {
    const response = await answer(ctx, req, peer)
    res.writeHead(response.status, { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' })
    res.end(await response.text())
  }
}
