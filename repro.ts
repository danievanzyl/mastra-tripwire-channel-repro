/**
 * Minimal reproduction: consumeAgentStream silently drops tripwire chunks.
 *
 * When a processor with strategy "block" triggers a TripWire, the agent
 * emits a { type: "tripwire" } chunk in fullStream. AgentChannels.consumeAgentStream
 * has no handler for this chunk type — it's silently skipped. Channel users
 * (Slack/Discord) receive no response at all.
 *
 * This repro creates an agent with a custom processor that always throws
 * TripWire, streams the agent, and shows the tripwire chunk exists in
 * fullStream but produces no text output — simulating what a channel user
 * would see.
 *
 * Usage: ANTHROPIC_API_KEY=sk-... npx tsx repro.ts
 *
 * Note: Requires a valid ANTHROPIC_API_KEY because Agent validates the model
 * at construction, but the LLM is never called (tripwire fires before inference).
 */

import { Agent } from "@mastra/core/agent";
import { TripWire } from "@mastra/core/agent";
import type { ProcessInputArgs, Processor } from "@mastra/core/processors";

// A minimal processor that always throws TripWire to simulate a block.
// This is what PromptInjectionDetector does internally with strategy: "block".
const alwaysBlockProcessor: Processor = {
  id: "always-block",
  processInput: async (_args: ProcessInputArgs) => {
    throw new TripWire("Blocked: prompt injection detected (test)", {
      retry: false,
      metadata: { types: ["test-injection"] },
    });
  },
};

const agent = new Agent({
  id: "repro-agent",
  name: "Repro Agent",
  instructions: "You are a test agent.",
  model: "anthropic/claude-haiku-4-5-20251001" as any,
  inputProcessors: [alwaysBlockProcessor],
});

async function main() {
  console.log("Streaming agent with a blocking input processor...\n");

  const stream = await agent.stream("Hello, this should be blocked.");

  // Simulate what consumeAgentStream does: iterate fullStream
  const chunks: { type: string; payload?: any }[] = [];
  let textOutput = "";

  for await (const chunk of stream.fullStream) {
    chunks.push({ type: chunk.type, payload: (chunk as any).payload });

    // This is what consumeAgentStream does for text:
    if (chunk.type === "text-delta") {
      textOutput += (chunk as any).payload.text;
    }

    // consumeAgentStream has NO handler for "tripwire" — it's skipped silently
  }

  console.log(
    "Chunk types received:",
    chunks.map((c) => c.type)
  );

  // Show tripwire payload if present
  const tripwireChunk = chunks.find((c) => c.type === "tripwire");
  if (tripwireChunk) {
    console.log("Tripwire payload:", JSON.stringify(tripwireChunk.payload, null, 2));
  }

  console.log('Text output (what channel user sees):', JSON.stringify(textOutput || "(empty — silence)"));
  console.log("stream.error:", stream.error ?? "(none)");

  // Verdict
  const hasTripwire = chunks.some((c) => c.type === "tripwire");
  const hasText = textOutput.length > 0;

  console.log("\n--- Result ---");
  console.log(`Tripwire chunk in stream: ${hasTripwire}`);
  console.log(`Text delivered to user:   ${hasText}`);

  if (hasTripwire && !hasText) {
    console.log("\nBUG CONFIRMED: Tripwire chunk exists but no text output.");
    console.log("A channel user would see complete silence.");
    console.log(
      "Expected: consumeAgentStream should handle tripwire chunks and post the block reason."
    );
  }
}

main().catch(console.error);
