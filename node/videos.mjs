#!/usr/bin/env node
// Generate a video clip with the eroq API, poll the job, save the MP4. Node 18 or later, no dependencies.
//
//   export EROQ_API_KEY=eroq_sk_...
//   node videos.mjs "slow dolly-in on a neon-lit alley in the rain"
//   node videos.mjs "a red kite over the dunes at sunset" --model seedance-2-0-mini --seconds 5 --resolution 480p
//   node videos.mjs "waves on black sand, drone shot" --private
//
// Video is asynchronous: POST /v1/videos/generations answers 202 with a job id,
// then GET /v1/videos/generations/{id} (free) walks processing -> succeeded | failed.
// Renders take one to five minutes (longer for long takes). A render that fails,
// or never completes, refunds itself: you only pay for a delivered clip.
//
// Prefer to be told? Subscribe a webhook to video.generation.succeeded / .failed
// (webhooks.mjs, webhook-receiver.mjs). eroq finishes a job when it is read, so keep
// this poll (or a slower one) running: the event fires as the job lands.
//
// Docs: https://eroq.ai/docs/video  ·  https://eroq.ai/docs/video-status  ·  https://eroq.ai/docs/webhooks

import { createWriteStream } from 'node:fs'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'

const API = `${(process.env.EROQ_API_URL ?? 'https://eroq.ai').replace(/\/$/, '')}/v1`
const KEY = process.env.EROQ_API_KEY
const EXTENSIONS = { 'video/mp4': '.mp4', 'video/webm': '.webm' }

/** One API call. Waits out a 429 (Retry-After) and throws on an error answer. */
async function call(method, path, body) {
  for (;;) {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${KEY}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (res.status === 429) {
      const wait = Number(res.headers.get('retry-after') ?? 10)
      console.error(`rate limited, retrying in ${wait}s`)
      await sleep(wait * 1000)
      continue
    }
    const data = await res.json()
    if (!res.ok) throw new Error(`HTTP ${res.status} ${data.error?.code}: ${data.error?.message}`)
    return data
  }
}

/** Poll the job until it lands; returns the final job. */
async function waitFor(jobId, { every = 5000, timeout = 1_800_000 } = {}) {
  const deadline = Date.now() + timeout
  let lastPhase
  while (Date.now() < deadline) {
    const job = await call('GET', `/videos/generations/${jobId}`)
    if (job.status === 'succeeded' || job.status === 'failed') return job
    if (job.phase !== lastPhase) {
      lastPhase = job.phase
      console.log(`${jobId}: ${lastPhase ?? job.status}`)
    }
    await sleep(every)
  }
  throw new Error(`${jobId}: still processing - poll it again later (job ids live 24 hours)`)
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      model: { type: 'string', default: 'eroq-motion-one' },
      seconds: { type: 'string', default: '5' },
      resolution: { type: 'string', default: '480p' },
      aspect: { type: 'string', default: '9:16' },
      image: { type: 'string' },
      private: { type: 'boolean', default: false },
      out: { type: 'string', default: 'clip' },
    },
  })
  if (!KEY) throw new Error('Set EROQ_API_KEY first (create a key at https://eroq.ai/dashboard/keys).')
  const prompt = positionals[0]
  if (!prompt) throw new Error('Usage: node videos.mjs "prompt" [--model id] [--seconds 5] [--resolution 480p] [--aspect 9:16] [--image url] [--private]')

  const body = {
    model: values.model,
    prompt,
    seconds: Number(values.seconds),
    resolution: values.resolution,
    aspect: values.aspect,
  }
  if (values.image) body.references = [values.image] // first frame, on engines that take one
  if (values.private) body.private = true // never saved to your library; the file is deleted 30 minutes after upload

  const started = await call('POST', '/videos/generations', body)
  console.log(`${started.model}, ${started.duration}: ${started.usage?.credits_spent} credits spent, ${started.usage?.credits_remaining} left - job ${started.id}`)

  const job = await waitFor(started.id)
  if (job.status === 'failed') throw new Error(`failed (${job.error?.code}): ${job.error?.message} - credits refunded`)
  const item = job.data?.[0]
  if (!item) throw new Error('succeeded, but the file is no longer served (a private clip is deleted 30 minutes after upload)')

  const path = values.out + (EXTENSIONS[item.content_type] ?? '.mp4')
  const res = await fetch(item.url)
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`)
  await pipeline(Readable.fromWeb(res.body), createWriteStream(path))
  console.log(`saved ${path} (rendered in ${Math.round((job.generation_ms ?? 0) / 1000)}s)`)
  if (item.library_id) console.log(`in your library as ${item.library_id}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
