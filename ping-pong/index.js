const http = require("node:http");
const fs = require("node:fs");

const counterPath = "./data/ping-pongs";
const tempPath = `${counterPath}.tmp`;
let counter = 0;

try {
  counter = Number(fs.readFileSync(counterPath, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/pingpong") {
    const reply = `pong ${counter}`;
    counter += 1;
    return res.end(reply);
  }

  if (req.method === "GET" && req.url === "/pongs") {
    const reply = `Ping / Pongs: ${counter}`;
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end(reply);
  }

  res.end("OK");
});

server.listen(3002, () => {
  console.log("Server started in port 3000");
});
