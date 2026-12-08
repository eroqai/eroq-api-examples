# eroq API examples

[eroq](https://eroq.ai) is a private, uncensored AI studio and API: images, video, voice, music and chat, with characters that keep the same face from one render to the next, and video calls with them.
Its own engines are uncensored within a [written policy](https://eroq.ai/legal/aup), private mode never stores renders, and the API is the same one the studio runs on: OpenAI-compatible chat, async media jobs, signed webhooks, an MCP server and a CLI.

This repository holds small, working examples in **curl**, **Python** (`requests`) and **Node** (built-in `fetch`, no dependencies). Each one reads your key from `EROQ_API_KEY`.

| Example | curl | Python | Node |
| --- | --- | --- | --- |
| Image generation, with polling | [`curl/images.sh`](curl/images.sh) | [`python/images.py`](python/images.py) | [`node/images.mjs`](node/images.mjs) |
| Video generation, with polling | [`curl/videos.sh`](curl/videos.sh) | [`python/videos.py`](python/videos.py) | [`node/videos.mjs`](node/videos.mjs) |
| Webhooks: subscribe, list, delete | [`curl/webhooks.sh`](curl/webhooks.sh) | [`python/webhooks.py`](python/webhooks.py) | [`node/webhooks.mjs`](node/webhooks.mjs) |
| Webhooks: receive and verify the signature | | [`python/webhook_receiver.py`](python/webhook_receiver.py) | [`node/webhook-receiver.mjs`](node/webhook-receiver.mjs) |
| Roleplay chat, streaming (OpenAI-compatible) | [`curl/chat-stream.sh`](curl/chat-stream.sh) | [`python/chat_stream.py`](python/chat_stream.py) | [`node/chat-stream.mjs`](node/chat-stream.mjs) |
| Key, balance and model list (free) | [`curl/account.sh`](curl/account.sh) | | |

And without code: [SillyTavern setup](sillytavern/README.md) · [MCP server for Claude Desktop, Cursor and Claude Code](mcp/README.md) · [the CLI](cli/README.md).

## Quickstart

1. Create an account at [eroq.ai](https://eroq.ai) (free to start, no card) and an API key at [eroq.ai/dashboard/keys](https://eroq.ai/dashboard/keys). The full key is shown once.
2. Export it, and check it with a free call:

   ```bash
   export EROQ_API_KEY=eroq_sk_...
   curl -sS https://eroq.ai/v1/account -H "Authorization: Bearer $EROQ_API_KEY"
   ```

3. Run an example:

   ```bash
   # Python 3.10+
   pip install -r python/requirements.txt
   python python/images.py "portrait of a starship mechanic, warm hangar light, 35mm"
   python python/chat_stream.py --interactive

   # Node 18 or later
   node node/videos.mjs "slow dolly-in on a neon-lit alley in the rain"

   # curl + jq
   ./curl/chat-stream.sh "The reactor is making that noise again."
   ```

> Every generation spends credits from your balance, and a render that fails refunds itself. Listing models, reading your account, polling a job and managing webhooks are free.

## How the API works, in short

- **Base URL** `https://eroq.ai/v1`, header `Authorization: Bearer eroq_sk_…`. Keep keys on a server, never in a browser or an app.
- **Chat** (`POST /v1/chat/completions`) takes the OpenAI shape: `model` + `messages`, `stream: true` for server-sent events. eroq adds `context` (a persona or scene kept out of the transcript), `mode` (`scene`, `messaging`, `immersive`) and `memory` for long roleplay. It is stateless: send the history you want the model to see. A reply has a flat price, whatever its length.
- **Images and video are asynchronous.** The POST charges, starts the job and answers `202` with a job id (`jobs[].id` for images, `id` for video). Poll `GET /v1/images/generations/{id}` or `GET /v1/videos/generations/{id}` every few seconds: `status` goes `processing` (with `phase`: `queued` or `generating`) then `succeeded` (the file is in `data[0].url`) or `failed` (an `error` object; the credits are already back). Job ids live 24 hours.
- **Files** come back as signed URLs (30 minutes for an image): download them, poll the job again for a fresh link, or find the render in your library (`library_id`, `GET /v1/creations`).
- **Private mode** (`"private": true` on images, video and chat): private mode never stores renders. An image is returned once, inline (`b64_json`); a clip is served through a temporary URL and its file is deleted 30 minutes after upload; a private chat is not written anywhere on eroq's side.
- **Webhooks**: subscribe an https endpoint to `image.generation.*`, `video.generation.*`, `music.generation.*` or `flow.run.*`. Each delivery is signed: `eroq-signature: t=<unix>,v1=<hex>`, where `v1` = HMAC-SHA256(secret, `"<t>.<raw body>"`). eroq finishes a job when it is read: keep a poll running (or put the render in a flow) and the event fires as the job lands.
- **Errors** are `{"error": {"message", "type", "code"}}` with the HTTP status: `400` fix the request, `401` the key, `402` top up (nothing was charged), `429` wait `Retry-After` seconds, `502` retry (refunded).
- **Content**: fiction only; nothing involving minors, no real identifiable people without consent, nothing illegal ([policy](https://eroq.ai/legal/aup)). A refused media request answers `400 content_blocked` before anything is charged. Third-party video engines (Seedance, Kling, Veo, Hailuo, Wan…) also keep their providers' moderation.

## Models

Read from [`GET https://eroq.ai/v1/models`](https://eroq.ai/v1/models) on **8 December 2026**. The endpoint is public (no key) and is the source of truth: models come and go, so call it for the current list. Some resolutions are reserved to a plan; `GET /v1/engines` (with your key) says what each engine takes and what your plan unlocks.

### Chat (`POST /v1/chat/completions`)

| Model id | What it is | Plan |
| --- | --- | --- |
| `eroq-rp-plus` | The flagship roleplay model | Every account |
| `eroq-rp-mini` | Fast, cheap, in character | Every account |
| `claude-fable-5-2` | Anthropic's most capable model | Every account |

### Images (`POST /v1/images/generations`)

| Model id | What it is | Plan |
| --- | --- | --- |
| `eroq-uncensored` | Uncensored photoreal, fully private | Every account |
| `eroq-phone-uncensored` | Real phone photos, uncensored | Every account |
| `eroq-one` | Generation + instruction editing, up to 10 reference images | Every account |
| `eroq-anime` | Anime illustration, uncensored | Every account |
| `eroq-flash-image` | Fast multimodal renders, broad style range | Every account |
| `eroq-flux-image` | High-fidelity photoreal | Every account |
| `gpt-image-2-5-sunburst` | OpenAI's flagship — precise text, composition and control | Creator and up |
| `gpt-image-2-5-flare` | OpenAI's image model tuned for expressive, dramatic frames | Creator and up |
| `nano-banana-2-1` | Google's fast multimodal image model | Creator and up |
| `seedream-5-0-pro` | ByteDance's flagship — rich detail and texture | Creator and up |
| `nano-banana-pro` | Google's highest-fidelity image model | Creator and up |
| `flux-3-image` | Black Forest Labs' FLUX.3 — photoreal and typography | Hobby and up |
| `grok-imagine-2-0` | xAI's fast, characterful image model | Hobby and up |

### Video from a prompt or a picture (`POST /v1/videos/generations`)

| Model id | What it is | Resolutions | Plan |
| --- | --- | --- | --- |
| `eroq-motion-one` | Our own engine — uncensored, native audio | 480p · 768p · 1080p · 2K | Every account |
| `eroq-motion-phone` | Real phone videos, uncensored, with sound | 768p · 1080p · 2K | Every account |
| `eroq-motion-pro` | Uncensored clips, 5 to 15 seconds | 720p · 1080p | Every account |
| `seedance-2-5` | The long-take flagship — up to 30 seconds with sound | 480p · 720p | Creator and up |
| `veo-3-1` | Google’s flagship — up to 4K with native audio | 720p · 1080p · 4K | Creator and up |
| `kling-3-pro` | Fluid motion, expressive faces | 720p | Creator and up |
| `seedance-2-0` | Character consistency, up to 4K | 480p · 720p · 1080p · 4K | Creator and up |
| `hailuo-3` | 2K cinematic physics, subject references | 2K | Creator and up |
| `runway-gen-4-5` | Cinematic motion, strong prompt adherence | 720p | Creator and up |
| `veo-3-1-fast` | Veo quality, faster and a quarter of the price | 720p · 1080p · 4K | Hobby and up |
| `kling-3` | Kling motion at the standard tier | 720p | Hobby and up |
| `seedance-2-0-fast` | Seedance references and sound, faster | 480p · 720p | Hobby and up |
| `hailuo-3-max` | Fast Hailuo motion, 768p | 480p · 768p | Hobby and up |
| `grok-imagine` | Quick clips from a prompt or a start image | 480p · 720p · 1080p | Creator and up |
| `seedance-2-0-mini` | The most affordable clip on eroq | 480p · 720p | Every account |
| `veo-3-1-lite` | Veo with sound, on every account | 720p · 1080p | Every account |
| `wan-3` | Up to 30 seconds, references and sound | 480p · 720p · 1080p | Hobby and up |

### Video from a clip you send (`POST /v1/videos/edits` and the edit endpoints)

| Model id | What it is | Resolutions | Plan |
| --- | --- | --- | --- |
| `eroq-replace-pro` | Our own Replace — put your characters in any clip, every frame, uncensored | 768p · 1080p | Every account |
| `eroq-upscale` | Any clip to 1080p or 2K — same motion, sharper detail | 1080p · 2K | Every account |
| `eroq-cutout` | The person kept, the background gone — clips and pictures | 1080p | Every account |
| `eroq-dub` | Your video, said in another language — in the same voice | 1080p | Every account |

### Voice, transcription and music

| Model id | What it is | Plan |
| --- | --- | --- |
| `eroq-voice-one` | The expressive flagship voice | Every account |
| `eroq-voice-turbo` | Fast speech at two thirds the price | Every account |
| `eroq-scribe-one` | Speech-to-text | Every account |
| `eroq-music-one` | Full songs with vocals, from one sentence | Every account |
## Pricing

Every call is billed in credits, and every response says what it spent (`usage.credits_spent`, `usage.credits_remaining`). Prices per model, packs and plans: **[eroq.ai/pricing](https://eroq.ai/pricing)**; per-model rates are also in `GET /v1/models`. New accounts start with free credits, no card.

## Docs

- [Documentation](https://eroq.ai/docs) · [Quickstart](https://eroq.ai/docs/quickstart) · [Authentication](https://eroq.ai/docs/authentication) · [Errors](https://eroq.ai/docs/errors) · [Rate limits](https://eroq.ai/docs/rate-limits)
- [Chat](https://eroq.ai/docs/chat) · [Streaming](https://eroq.ai/docs/streaming) · [Images](https://eroq.ai/docs/images) · [Image status](https://eroq.ai/docs/image-status) · [Video](https://eroq.ai/docs/video) · [Video status](https://eroq.ai/docs/video-status) · [Webhooks](https://eroq.ai/docs/webhooks)
- [MCP & CLI](https://eroq.ai/docs/mcp) · [SillyTavern & frontends](https://eroq.ai/docs/sillytavern)
- Machine-readable: [OpenAPI](https://eroq.ai/openapi.json) · [llms.txt](https://eroq.ai/llms.txt)
- Related: [n8n nodes for eroq](https://github.com/eroqai/n8n-nodes-eroq) · [awesome-private-uncensored-ai](https://github.com/eroqai/awesome-private-uncensored-ai)

## Contributing

Found an example that no longer matches the API, or want one in another language? Issues and pull requests are welcome. Keep examples small, dependency-free where possible, and reading the key from `EROQ_API_KEY`.

## License

[MIT](LICENSE)
