const http = require("node:http");
const fs = require("node:fs/promises");

const MESSAGE = process.env.MESSAGE;

const server = http.createServer(async (req, res) => {
  if (req.method !== "GET" || req.url !== "/") {
    res.writeHead(404);
    return res.end();
  }

  try {
    const log = await fs.readFile("/logs/time", "utf8");
    const latestLine = log.trimEnd().split("\n").at(-1);
    const information = await fs.readFile("/config/information.txt", "utf8");

    if (!latestLine) {
      res.writeHead(503);
      return res.end("Waiting for the first log entry\n");
    }

    const pongResponse = await fetch("http://ping-pong-svc:80/pongs", {
      signal: AbortSignal.timeout(3000),
    });

    if (!pongResponse.ok) {
      res.writeHead(502);
      return res.end("Ping pong unavailable\n");
    }

    const pongLine = (await pongResponse.text()).trim();

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end(
      `GitOps works!\nfile content: ${information.trim()}\n` +
        `env variable: MESSAGE=${MESSAGE}\n` +
        `${latestLine}\n` +
        `${pongLine}\n`,
    );
  } catch (error) {
    console.error(error);
    res.writeHead(error.code === "ENOENT" ? 503 : 500);
    return res.end("Log output unavailable\n");
  }
});

server.listen(3000, () => {
  console.log("Server started on port 3000");
});
