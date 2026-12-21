const http = require("node:http");
const fs = require("node:fs/promises");

const server = http.createServer(async (req, res) => {
  if (req.method !== "GET" || req.url !== "/") {
    res.writeHead(404);
    return res.end();
  }

  try {
    const log = await fs.readFile("/logs/time", "utf8");
    const latestLine = log.trimEnd().split("\n").at(-1);

    if (!latestLine) {
      res.writeHead(503);
      return res.end("Waiting for the first log entry\n");
    }

    const count = await fs
      .readFile("/data/ping-pongs", "utf8")
      .catch((error) => {
        if (error.code === "ENOENT") return "0";
        throw error;
      });

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end(`${latestLine}\nPing / Pongs: ${count.trim()}\n`);
  } catch (error) {
    console.error(error);
    res.writeHead(error.code === "ENOENT" ? 503 : 500);
    return res.end("Log output unavailable\n");
  }
});

server.listen(3000, () => {
  console.log("Server started on port 3000");
});
