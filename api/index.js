import { makeApp } from '../server/api.js'
import { connect, secret, seed } from '../server/db.js'
import { cataloguePreview } from '../server/preview.js'

let initialization
let retryAfter = 0
let preview
async function initialize() {
  if (!process.env.MONGODB_URI) return cataloguePreview()
  const key = secret()
  try {
    await connect()
    await seed(false)
  } catch (error) {
    // Connection messages can contain credentials. Log only a fixed diagnostic category.
    const message = String(error.message)
    const reason = /authentication failed|bad auth/i.test(message) ? 'authentication'
      : /querySrv|ENOTFOUND|ENODATA/i.test(message) ? 'DNS'
      : /allowlist|whitelist|server selection|timed out/i.test(message) ? 'network access'
      : /invalid scheme|connection string|parse/i.test(message) ? 'URI format'
      : /ENOENT/i.test(message) ? 'missing catalogue file'
      : 'database initialization'
    console.error('SmartCart startup:', reason, error.name, Number(error.code) || 0)
    throw error
  }
  const app = makeApp(key)
  app.set('trust proxy', 1)
  return app
}

export default async function handler(req, res) {
  let app
  try {
    if (retryAfter > Date.now()) return preview(req, res)
    initialization ??= initialize()
    app = await initialization
  } catch {
    initialization = undefined
    preview ??= cataloguePreview()
    retryAfter = Date.now() + 60000
    return preview(req, res)
  }
  return app(req, res)
}
