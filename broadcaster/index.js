import { connect } from "@nats-io/transport-node";

const { NATS_URL, WEBHOOK_URL, NATS_NAMESPACE } = process.env;
const prefix = NATS_NAMESPACE ? NATS_NAMESPACE + "." : "";

async function start() {
  if (!NATS_URL) throw new Error("Missing NATS_URL");
  if (WEBHOOK_URL && !["https:", "http:"].includes(new URL(WEBHOOK_URL).protocol)) {
    throw new Error("Invalid webhook protocol");
  }

  const nc = await connect({ servers: NATS_URL });
  const messages = nc.subscribe(prefix + "todos.*", { queue: "broadcaster" });
  await nc.flush();
  console.log("Listening on " + prefix + "todos.*", WEBHOOK_URL ? "(webhook enabled)" : "(log only)");

  process.once("SIGTERM", () => nc.drain());
  process.once("SIGINT", () => nc.drain());

  for await (const msg of messages) {
    const event = msg.subject.slice(prefix.length);
    if (event !== "todos.created" && event !== "todos.updated") continue;

    try {
      const { id, text, done } = msg.json();
      if (typeof id !== "string" || typeof text !== "string" || typeof done !== "boolean") {
        throw new Error("Invalid todo");
      }
      console.log(msg.subject, id, { done });
      if (!WEBHOOK_URL) continue;

      const response = await fetch(WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event, id, text, done }),
        signal: AbortSignal.timeout(5000),
        redirect: "error",
      });
      await response.body?.cancel();
      if (!response.ok) {
        console.error("Webhook rejected", msg.subject, response.status);
      }
    } catch (error) {
      console.error("Failed to process", msg.subject, error.name);
    }
  }

  const error = await nc.closed();
  if (error) throw error;
}

start().catch((error) => {
  console.error("Broadcaster stopped:", error.message);
  process.exitCode = 1;
});
