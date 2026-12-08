#!/usr/bin/env node
// Manage eroq webhook endpoints: subscribe, list, delete. Free. Node 18 or later, no dependencies.
//
//   export EROQ_API_KEY=eroq_sk_...
//   node webhooks.mjs subscribe https://your-server.example.com/eroq-webhook
//   node webhooks.mjs list
//   node webhooks.mjs delete <webhook id>
//
// `subscribe` prints the signing secret ONCE: keep it (webhook-receiver.mjs reads it
// from EROQ_WEBHOOK_SECRET). Endpoints must be https and public.
//
// Events: image.generation.succeeded / .failed, video.generation.succeeded / .failed,
// music.generation.succeeded / .failed, flow.run.succeeded / .failed / .waiting.
//
// Docs: https://eroq.ai/docs/webhooks

const API = `${(process.env.EROQ_API_URL ?? 'https://eroq.ai').replace(/\/$/, '')}/v1`
const KEY = process.env.EROQ_API_KEY
const DEFAULT_EVENTS = ['video.generation.succeeded', 'video.generation.failed']

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json()
  if (!res.ok) throw new Error(`HTTP ${res.status} ${data.error?.code}: ${data.error?.message}`)
  return data
}

async function main() {
  if (!KEY) throw new Error('Set EROQ_API_KEY first (create a key at https://eroq.ai/dashboard/keys).')
  const [command, arg, ...events] = process.argv.slice(2)

  if (command === 'subscribe' && arg) {
    const hook = await call('POST', '/webhooks', { url: arg, events: events.length ? events : DEFAULT_EVENTS })
    console.log(`subscribed ${hook.id} -> ${hook.url}`)
    console.log(`events: ${hook.events.join(', ')}`)
    console.log(`signing secret (shown once, store it): ${hook.secret}`)
    console.log(`\nthen: EROQ_WEBHOOK_SECRET=${hook.secret} node webhook-receiver.mjs`)
  }
  else if (command === 'list') {
    const { webhooks = [] } = await call('GET', '/webhooks')
    if (!webhooks.length) console.log('no webhook endpoints yet')
    for (const hook of webhooks) {
      console.log(`${hook.id}  ${hook.url}  ${hook.events.join(', ')}  enabled=${hook.enabled} last_status=${hook.lastStatus}`)
    }
  }
  else if (command === 'delete' && arg) {
    const result = await call('DELETE', `/webhooks/${arg}`)
    console.log(result.deleted ? 'deleted' : 'already gone')
  }
  else {
    throw new Error('Usage: node webhooks.mjs subscribe <https url> [event ...] | list | delete <id>')
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
