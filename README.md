# Minimal Reproduction: `consumeAgentStream` silently drops tripwire chunks

**Issue:** [mastra-ai/mastra#15344](https://github.com/mastra-ai/mastra/issues/15344)

## Bug

When a processor with `strategy: "block"` triggers a TripWire, the agent emits a `{ type: "tripwire" }` chunk in `fullStream`. `AgentChannels.consumeAgentStream()` has no handler for this chunk type — it's silently skipped. Channel users (Slack/Discord) receive **no response at all**.

## Expected behavior

Channel users should see a message indicating their input was blocked, e.g. the tripwire reason.

## Actual behavior

Complete silence — no error, no message, nothing posted to the channel.

## Steps to reproduce

```bash
git clone https://github.com/<your-org>/mastra-tripwire-channel-repro.git
cd mastra-tripwire-channel-repro
npm install
ANTHROPIC_API_KEY=sk-... npm run repro
```

### Expected output

```
Streaming agent with a blocking input processor...

Chunk types received: [ 'tripwire' ]
Text output (what channel user sees): "(empty — silence)"
stream.error: (none)

--- Result ---
Tripwire chunk in stream: true
Text delivered to user:   false

BUG CONFIRMED: Tripwire chunk exists but no text output.
A channel user would see complete silence.
Expected: consumeAgentStream should handle tripwire chunks and post the block reason.
```

## Environment

- Node.js: >= 22
- `@mastra/core`: ^1.24.0
- OS: macOS / Linux
- Package manager: npm

## Notes

- The repro uses a custom processor that always returns tripwire data (same codepath as `PromptInjectionDetector` with `strategy: "block"`)
- No channel adapter is needed to demonstrate the bug — the stream itself shows the tripwire chunk is emitted but would be ignored by `consumeAgentStream`
- Requires `ANTHROPIC_API_KEY` only because `Agent` validates the model at construction — the LLM is never actually called (tripwire fires before inference)
