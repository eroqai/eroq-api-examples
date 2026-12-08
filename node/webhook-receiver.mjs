#!/usr/bin/env node
// Receive eroq webhooks and verify their signature. Node 18 or later, no dependencies.
//
//   export EROQ_WEBHOOK_SECRET=whsec_...       # printed once by `node webhooks.mjs subscribe <url>`
//   node webhook-receiver.mjs --port 8787      # put it behind a public https URL (a reverse proxy or a tunnel)
//
// Every delivery is a POST of {"id": "evt_...", "type": "...", "created": <unix>, "data": {...}}
// with the header `eroq-signature: t=<unix>,v1=<hex>`, where v1 = HMAC-SHA256(secret, "<t>.<raw body>").
// Rebuild that string from the RAW body, compare in constant time, refuse timestamps older
// than 5 minutes. eroq makes one attempt with a 10-second budget: answer 2xx at once and
// do the work after.
//
// A video.generation.succeeded event carries the job `id`, `model`, `content_type`,
// `result_url` (signed for 7 days) and `library_id`; a .failed event carries `error.code`
// (the credits are already refunded).
//
// Docs: https://eroq.ai/docs/webhooks

import { createHmac, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { parseArgs } from 'node:util'

const TOLERANCE_SECONDS = 300

/** True when `eroq-signature` matches the raw body and is less than 5 minutes old. */
function verify(rawBody, header, secret, now = Date.now() / 1000) {
  const parts = Object.fromEntries(String(header ?? '').split(',').map(item => item.split('=', 2)))
  const timestamp = Number(parts.t)
  if (!Number.isInteger(timestamp) || !parts.v1) return false
  if (Math.abs(now - timestamp) > TOLERANCE_SECONDS) return false
  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest()
  const received = Buffer.from(parts.v1, 'hex')
  return received.length === expected.length && timingSafeEqual(expected, received)
}

/** Your work goes here. It runs after the 200 is sent. */
function handle(event) {
  const { type, data = {} } = event
  if (type.endsWith('.generation.succeeded')) {
    console.log(`[${type}] ${data.id} on ${data.model}: ${data.result_url ?? 'private render, nothing stored'}`)
  }
  else if (type.endsWith('.failed')) {
    console.log(`[${type}] ${data.id}: ${data.error?.code} (credits refunded)`)
  }
  else {
    console.log(`[${type}] ${JSON.stringify(data).slice(0, 300)}`)
  }
}

function main() {
  const { values } = parseArgs({ options: { port: { type: 'string', default: '8787' } } })
  const secret = process.env.EROQ_WEBHOOK_SECRET
  if (!secret) throw new Error('Set EROQ_WEBHOOK_SECRET (the whsec_... secret printed when you subscribed).')

  createServer((req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405).end()
      return
    }
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks)
      if (!verify(raw, req.headers['eroq-signature'], secret)) {
        res.writeHead(401).end()
        return
      }
      res.writeHead(200).end()
      setImmediate(() => handle(JSON.parse(raw.toString('utf8'))))
    })
  }).listen(Number(values.port), () => {
    console.log(`listening on http://0.0.0.0:${values.port} - expose it over https and subscribe that URL`)
  })
}

try {
  main()
}
catch (error) {
  console.error(error.message)
  process.exit(1)
}
