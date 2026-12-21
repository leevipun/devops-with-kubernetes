const http = require("node:http");

const uuid = crypto.randomUUID();
let counter = 0;

setInterval(() => {
  console.log(new Date(), uuid);
}, 5000);

const server = http.createServer((req, res) => {
  if (req.url === "/") {
    res.end(`${new Date().toISOString()}: ${uuid}`);
    return;
  }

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
