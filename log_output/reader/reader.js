const http = require("node:http");
const fs = require("node:fs");

const server = http.createServer((req, res) => {
  if (req.url !== "/" || req.method !== "GET") {
    res.writeHead(404);
    return res.end();
  }

  fs.readFile("/logs/time", "utf8", (error, content) => {
    if (error) {
      res.writeHead(error.code === "ENOENT" ? 503 : 500);
      return res.end("Log file unavailable\n");
    }

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(content);
  });
});

server.listen("3000", () => {
  console.log("Server started in port 3000");
});
