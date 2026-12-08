#!/usr/bin/env node
// Roleplay chat with streaming on eroq's OpenAI-compatible endpoint. Node 18 or later, no dependencies.
//
//   export EROQ_API_KEY=eroq_sk_...
//   node chat-stream.mjs "The reactor is making that noise again."
//   node chat-stream.mjs --model eroq-rp-plus --interactive
//
// POST /v1/chat/completions takes the OpenAI shape (model + messages) and, with
// "stream": true, answers server-sent events: `data: {chunk}` lines, a final
// `chat.completion.usage` event with the meter, then `data: [DONE]`. If the engine
// fails before any text streamed, an `error` event arrives and the call is refunded.
// Credits are flat per reply, never per token.
//
// Models: eroq-rp-plus (the flagship roleplay model) and eroq-rp-mini (fast, cheap,
// in character). The API is stateless: send the history you want the model to see.
// `context` carries the persona and the scene outside the transcript.
//
// Docs: https://eroq.ai/docs/chat  ·  https://eroq.ai/docs/streaming

import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'

const API = `${(process.env.EROQ_API_URL ?? 'https://eroq.ai').replace(/\/$/, '')}/v1`
const KEY = process.env.EROQ_API_KEY
const PERSONA = 'Mira: sardonic starship mechanic, dry humor, hates small talk. Scene: engine bay, mid-shift.'

/** Send one turn with stream: true, print the reply as it arrives, return it. */
async function streamReply(body) {
  const res = await fetch(`${API}/chat/completions`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, stream: true }),
  })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(`HTTP ${res.status} ${data.error?.code}: ${data.error?.message}`)
  }

  const decoder = new TextDecoder()
  let buffer = ''
  let reply = ''
  let usageShown = false
  // End the reply's line (the usage event already did when it came)
  const finish = () => {
    if (!usageShown) process.stdout.write('\n')
    return reply
  }
  for await (const bytes of res.body) {
    buffer += decoder.decode(bytes, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') return finish()
      const event = JSON.parse(data)
      if (event.error) {
        console.error(`\n[${event.error.code}] ${event.error.message}`)
        return reply
      }
      if (event.object === 'chat.completion.usage') {
        process.stdout.write('\n')
        console.error(`[${event.usage.credits_spent} credits, ${event.usage.credits_remaining} left]`)
        usageShown = true
        continue
      }
      const text = event.choices?.[0]?.delta?.content ?? ''
      reply += text
      process.stdout.write(text)
    }
  }
  return finish()
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'model': { type: 'string', default: 'eroq-rp-mini' },
      'context': { type: 'string', default: PERSONA },
      'interactive': { type: 'boolean', short: 'i', default: false },
      'private': { type: 'boolean', default: false },
    },
  })
  if (!KEY) throw new Error('Set EROQ_API_KEY first (create a key at https://eroq.ai/dashboard/keys).')

  const messages = [{ role: 'user', content: positionals[0] ?? 'The reactor is making that noise again.' }]
  const terminal = values.interactive ? createInterface({ input: process.stdin }) : null
  const lines = terminal?.[Symbol.asyncIterator]()
  for (;;) {
    const body = { model: values.model, context: values.context, messages }
    if (values.private) body.private = true // the conversation is not written anywhere on eroq's side
    const reply = await streamReply(body)
    if (!lines) break
    messages.push({ role: 'assistant', content: reply })
    process.stdout.write('you> ')
    const { value, done } = await lines.next()
    const turn = done ? '' : value.trim()
    if (!turn) break
    messages.push({ role: 'user', content: turn })
  }
  terminal?.close()
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
