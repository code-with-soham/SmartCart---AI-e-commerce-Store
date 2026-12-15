import { makeApp } from '../server/api.js'
import { connect, secret, seed } from '../server/db.js'
import { cataloguePreview } from '../server/preview.js'

let initialization
async function initialize() {
  if (!process.env.MONGODB_URI) return cataloguePreview()
  const key = secret()
  await connect()
  await seed(false)
  const app = makeApp(key)
  app.set('trust proxy', 1)
  return app
}

export default async function handler(req, res) {
  let app
  try {
    initialization ??= initialize()
    app = await initialization
  } catch {
    initialization = undefined
    return res.status(503).json({error: 'The store database is temporarily unavailable.'})
  }
  return app(req, res)
}
