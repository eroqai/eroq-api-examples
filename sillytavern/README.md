# SillyTavern with eroq

eroq's chat endpoint is OpenAI-compatible, so SillyTavern connects with three fields and no proxy or extension. Your character cards then run on **eroq RP+** or **eroq RP mini**, eroq's own roleplay models, uncensored within a [written policy](https://eroq.ai/legal/aup) (fiction only; nothing involving minors, no real identifiable people without consent, nothing illegal).

## 1. Get a key

Create an account at [eroq.ai](https://eroq.ai) (free to start, no card) and a key at [eroq.ai/dashboard/keys](https://eroq.ai/dashboard/keys). The full key (`eroq_sk_…`) is shown once.

Check it from a terminal before you open SillyTavern (free, spends nothing):

```bash
export EROQ_API_KEY=eroq_sk_...
curl -sS https://eroq.ai/v1/account -H "Authorization: Bearer $EROQ_API_KEY"
```

## 2. Connect

In SillyTavern, open **API Connections** (the plug icon):

```text
API                        : Chat Completion
Chat Completion Source     : Custom (OpenAI-compatible)
Custom Endpoint (Base URL) : https://eroq.ai/v1
API Key                    : eroq_sk_…
Model                      : eroq-rp-plus     (or eroq-rp-mini)
```

Click **Connect**. "Fetch models" works too: `GET /v1/models` lists every model.

RisuAI, Agnai and other frontends with a custom OpenAI-compatible source take the same three values: base URL `https://eroq.ai/v1`, your key, a model id.

## 3. Pick a model

| Model | Use it for |
| --- | --- |
| `eroq-rp-plus` | The flagship: long scenes, persona hold, prose texture |
| `eroq-rp-mini` | Fast, cheap, in character: quick back-and-forth and group chats |

Both are billed per reply, never per token: a long context costs the same as a short one. Prices: [eroq.ai/pricing](https://eroq.ai/pricing).

## 4. Settings that matter

- **Temperature**: the models are tuned around `0.8`. Start there rather than importing exotic presets.
- **Max response length**: the API caps a reply at 1,200 tokens; 400–500 fits most cards.
- **Context**: since a reply has a flat price, size is free, but a curated context roleplays better. SillyTavern's summarize extension helps.
- **System prompt**: your cards' system blocks replace eroq's neutral preamble.
- **Streaming**: standard SSE, leave it on.
- **Repetition**: `frequency_penalty` and `presence_penalty` are honoured (`0`–`2`); `0` keeps eroq's tuned defaults.

## Troubleshooting

| Answer | Meaning |
| --- | --- |
| `401` | The key has a stray space, or was revoked: mint a new one. |
| `402` | The balance is empty; nothing was charged. Top up and continue. |
| `429` | Rate limit: wait the `Retry-After` seconds. |

More: [eroq.ai/docs/sillytavern](https://eroq.ai/docs/sillytavern) · [eroq.ai/docs/chat](https://eroq.ai/docs/chat)

To call the same endpoint from code, see [`../python/chat_stream.py`](../python/chat_stream.py) and [`../node/chat-stream.mjs`](../node/chat-stream.mjs).
