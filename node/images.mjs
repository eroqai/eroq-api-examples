#!/usr/bin/env node
// Generate an image with the eroq API, poll the job, save the file. Node 18 or later, no dependencies.
//
//   export EROQ_API_KEY=eroq_sk_...
//   node images.mjs "portrait of a starship mechanic, warm hangar light, 35mm"
//   node images.mjs "a lighthouse in a storm, oil painting" --model eroq-one --aspect 16:9 --batch 2
//   node images.mjs "a quiet street at dawn" --private
//
// Image generation is asynchronous: POST /v1/images/generations answers 202 with
// one job per take, then GET /v1/images/generations/{id} (free) walks
// processing -> succeeded | failed. A failed take refunds itself.
//
// Docs: https://eroq.ai/docs/images  ·  https://eroq.ai/docs/image-status

import { createWriteStream } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'

const API = `${(process.env.EROQ_API_URL ?? 'https://eroq.ai').replace(/\/$/, '')}/v1`
const KEY = process.env.EROQ_API_KEY
const EXTENSIONS = { 'image/webp': '.webp', 'image/png': '.png', 'image/jpeg': '.jpg' }

/** One API call. Waits out a 429 (Retry-After) and throws on an error answer. */
async function call(method, path, body) {
  for (;;) {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${KEY}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (res.status === 429) {
      const wait = Number(res.headers.get('retry-after') ?? 5)
      console.error(`rate limited, retrying in ${wait}s`)
      await sleep(wait * 1000)
      continue
    }
    const data = await res.json()
    if (!res.ok) throw new Error(`HTTP ${res.status} ${data.error?.code}: ${data.error?.message}`)
    return data
  }
}

/** Poll one job until it lands. Returns its `data` items. */
async function waitFor(jobId, { every = 3000, timeout = 600_000 } = {}) {
  const deadline = Date.now() + timeout
  let lastPhase
  while (Date.now() < deadline) {
    const job = await call('GET', `/images/generations/${jobId}`)
    if (job.status === 'succeeded') {
      console.log(`${jobId}: done in ${((job.generation_ms ?? 0) / 1000).toFixed(1)}s`)
      return job.data ?? []
    }
    if (job.status === 'failed') {
      console.error(`${jobId}: failed (${job.error?.code}): ${job.error?.message} - credits refunded`)
      return []
    }
    if (job.phase !== lastPhase) {
      lastPhase = job.phase
      console.log(`${jobId}: ${lastPhase ?? job.status}`)
    }
    await sleep(every)
  }
  console.error(`${jobId}: still processing - poll it again later (job ids live 24 hours)`)
  return []
}

/** Write one `data` item: a signed URL (download it) or inline base64 (private renders). */
async function save(item, stem) {
  const path = stem + (EXTENSIONS[item.content_type] ?? '.webp')
  if (item.b64_json) {
    await writeFile(path, Buffer.from(item.b64_json, 'base64'))
  }
  else {
    // Signed URLs expire after 30 minutes: download now, or poll the job again for a fresh one
    const res = await fetch(item.url)
    if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`)
    await pipeline(Readable.fromWeb(res.body), createWriteStream(path))
  }
  return path
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      model: { type: 'string', default: 'eroq-uncensored' },
      aspect: { type: 'string', default: '1:1' },
      batch: { type: 'string', default: '1' },
      private: { type: 'boolean', default: false },
      out: { type: 'string', default: 'image' },
    },
  })
  if (!KEY) throw new Error('Set EROQ_API_KEY first (create a key at https://eroq.ai/dashboard/keys).')
  const prompt = positionals[0]
  if (!prompt) throw new Error('Usage: node images.mjs "prompt" [--model id] [--aspect 1:1] [--batch 1-4] [--private]')

  const body = { model: values.model, prompt, aspect: values.aspect, batch: Number(values.batch) }
  if (values.private) body.private = true

  const started = await call('POST', '/images/generations', body)
  console.log(`${started.model}: ${started.usage?.credits_spent} credits spent, ${started.usage?.credits_remaining} left`)

  // A private render on a hosted engine comes back inline, in this very answer
  let items = started.data ?? []
  if (!items.length) {
    for (const job of started.jobs ?? []) items = items.concat(await waitFor(job.id))
  }

  for (const [index, item] of items.entries()) {
    const stem = items.length === 1 ? values.out : `${values.out}-${index + 1}`
    console.log('saved', await save(item, stem))
  }
  if (!items.length) process.exitCode = 1
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
