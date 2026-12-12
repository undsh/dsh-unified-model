import { Context } from '@deepseek-ai/cordis'
import { WebServer } from '@deepseek-ai/dsh-host-webserver'
import { expect, it } from 'vitest'
import * as plugin from '@/index'
import { createUnifiedModelHandler } from '@/server/index'

it('releases the unified-model prefix on disposal and reclaims it on activation', async () => {
  const ctx = new Context()
  const server = new WebServer(ctx, { host: '127.0.0.1', port: 0 })
  const register = () => server.register({
    kind: 'prefix',
    path: '/api/unified-model',
    auth: 'required',
    handler: createUnifiedModelHandler(ctx),
  })
  try {
    for (let activation = 0; activation < 2; activation++) {
      const fiber = ctx.plugin(plugin)
      await fiber
      expect(register).toThrow('duplicate prefix route')
      await fiber.dispose()
      const release = register()
      release()
    }
  }
  finally {
    await ctx.fiber.dispose()
  }
})
