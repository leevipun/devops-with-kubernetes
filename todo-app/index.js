const http = require("node:http");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const port = process.env.PORT || 3000;
const page = readFileSync(path.join(__dirname, "index.html"));

const server = http.createServer((req, res) => {
  if (req.url === "/") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(page);
    return;
  }

  res.end("OK");
});

server.listen(port, () => {
  console.log("Server started in port", port);
});
