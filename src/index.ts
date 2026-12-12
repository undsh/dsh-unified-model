import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { createUnifiedModelHandler } from '@/server/index'

export const inject = ['webServer'] as const

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/api/unified-model',
    auth: 'required',
    handler: createUnifiedModelHandler(ctx),
  }))
}
