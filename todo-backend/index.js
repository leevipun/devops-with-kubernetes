const { randomUUID } = require("node:crypto");
const http = require("node:http");

const port = Number(process.env.PORT);
const maxTodoLength = Number(process.env.MAX_TODO_LENGTH);
const maxBodyBytes = Number(process.env.MAX_BODY_BYTES);
const todos = [];

function sendJson(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}

const server = http.createServer(async (req, res) => {
  if (req.url.split("?", 1)[0] !== "/todos") {
    return sendJson(res, 404, { error: "Not found" });
  }

  if (req.method === "GET") {
    return sendJson(res, 200, todos);
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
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

  const text = typeof input?.text === "string" ? input.text.trim() : "";
  if (!text || text.length > maxTodoLength) {
    return sendJson(res, 400, {
      error: `text must contain 1 to ${maxTodoLength} characters`,
    });
  }

  const todo = { id: randomUUID(), text };
  todos.push(todo);
  return sendJson(res, 201, todo);
});

server.listen(port, () => {
  console.log("Todo backend listening on port", server.address().port);
});
