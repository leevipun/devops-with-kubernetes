const http = require("node:http");

let counter = 0;

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/pingpong") {
    res.end(`pong ${counter}`);
    counter++;
    return;
  }

  res.end("OK");
});

server.listen("3000", () => {
  console.log("Server started in port 3000");
});
