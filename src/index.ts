import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { detach } from 'dsh-detach'
import { createUnifiedModelHandler } from '@/server/index'

export const inject = ['webServer'] as const

export function apply(ctx: Context): void {
  detach(ctx)
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/api/unified-model',
    auth: 'required',
    handler: createUnifiedModelHandler(ctx),
  }))
}
