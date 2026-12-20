import { serve } from '../../../backend/server/api'
import { plannerSession } from '../../../backend/server/session'
import { privateStorage, runtimePool } from '../../../backend/server/storage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function handler(request: Request) {
  return serve(request, {
    session: plannerSession,
    database: ({ db }) => runtimePool(db),
    storage: privateStorage,
  })
}

export { handler as GET, handler as POST }
