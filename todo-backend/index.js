const { randomUUID } = require("node:crypto");
const http = require("node:http");
const { Pool } = require("pg");

let isHealthy = true;
let nc;

const prefix = process.env.NATS_NAMESPACE ? process.env.NATS_NAMESPACE + "." : "";

const port = Number(process.env.PORT);
const maxTodoLength = Number(process.env.MAX_TODO_LENGTH);
const maxBodyBytes = Number(process.env.MAX_BODY_BYTES);
const pool = new Pool();
pool.on("error", (error) => console.error(error.message));

function sendJson(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}

async function handleRequest(req, res) {
  if (req.method == "POST" && req.url == "/break") {
    if (isHealthy) {
      isHealthy = false;
      return sendJson(res, 500, { status: "unhealthy" });
    } else {
      isHealthy = true;
      return sendJson(res, 200, { status: "healthy" });
    }
  }

  if (req.method === "GET" && req.url === "/livez") {
    return sendJson(res, isHealthy ? 200 : 500, {
      status: isHealthy ? "healthy" : "unhealthy",
    });
  }

  if (req.method === "GET" && req.url === "/healthz") {
    if (!isHealthy) {
      return sendJson(res, 500, { status: "unhealthy" });
    }

    await pool.query("SELECT 1");
    return sendJson(res, 200, { status: "healthy" });
  }

  if (req.url === "/") {
    return res.end("OK");
  }
  const path = req.url.split("?", 1)[0];
  const todoId = path.match(
    /^\/todos\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i,
  )?.[1];
  if (path !== "/todos" && !todoId) {
    return sendJson(res, 404, { error: "Not found" });
  }

  if (!todoId && req.method === "GET") {
    const { rows } = await pool.query(
      "SELECT id, text, done FROM todos ORDER BY position",
    );
    return sendJson(res, 200, rows);
  }

  if (req.method !== (todoId ? "PUT" : "POST")) {
    res.setHeader("Allow", todoId ? "PUT" : "GET, POST");
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  const chunks = [];
  let bodyBytes = 0;
  let input;
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      bodyBytes += chunk.length;
      if (bodyBytes > maxBodyBytes) {
        req.resume();
        return sendJson(res, 413, { error: "Request body is too large" });
      }
      chunks.push(chunk);
    }
    input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return sendJson(res, 400, { error: "Expected a JSON body" });
  }

  if (todoId) {
    if (typeof input?.done !== "boolean") {
      return sendJson(res, 400, { error: "done must be a boolean" });
    }
    const { rows } = await pool.query(
      "UPDATE todos SET done = $1 WHERE id = $2 RETURNING id, text, done",
      [input.done, todoId],
    );
    if (!rows.length) return sendJson(res, 404, { error: "Todo not found" });
    nc.publish(prefix + "todos.updated", JSON.stringify(rows[0]));
    return sendJson(res, 200, rows[0]);
  }

  console.log("INFO: New todo received:", input?.text);
  const text = typeof input?.text === "string" ? input.text.trim() : "";
  if (!text) {
    console.error(`WARN: Todo rejected: empty todo`);
    return sendJson(res, 400, {
      error: `text must contain 1 to ${maxTodoLength} characters`,
    });
  } else if (text.length > maxTodoLength) {
    console.error(
      `WARN: Todo rejected: length ${text.length} exceeds limit ${maxTodoLength}. Content: ${text}`,
    );
    return sendJson(res, 400, {
      error: `text must contain 1 to ${maxTodoLength} characters`,
    });
  }

  const { rows } = await pool.query(
    "INSERT INTO todos (id, text) VALUES ($1, $2) RETURNING id, text, done",
    [randomUUID(), text],
  );
  console.log(`INFO: Todo ${text} saved successfully`);
  nc.publish(prefix + "todos.created", JSON.stringify(rows[0]));
  return sendJson(res, 201, rows[0]);
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    console.error(error.message);
    sendJson(res, 503, { error: "Todo service unavailable" });
  });
});

async function start() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS todos (
        id uuid PRIMARY KEY,
        text text NOT NULL,
        position bigint GENERATED ALWAYS AS IDENTITY
      );
      ALTER TABLE todos ADD COLUMN IF NOT EXISTS done boolean NOT NULL DEFAULT false
    `);
  } catch (error) {
    console.error("Database initialization failed:", error.message);
    setTimeout(start, 3000);
    return;
  }

  const { connect } = await import("@nats-io/transport-node");

  nc = await connect({
    servers: process.env.NATS_URL,
  });

  console.log("Connected to NATS");

  server.listen(port, () => {
    console.log("Todo backend listening on port", server.address().port);
  });
}

start();
