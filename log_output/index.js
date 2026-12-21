const http = require("node:http");

const uuid = crypto.randomUUID();

setInterval(() => {
  console.log(new Date(), uuid);
}, 5000);

const server = http.createServer((req, res) => {
  if (req.url === "/") {
    res.end(`${new Date().toISOString()}: ${uuid}`);
    return;
  }

  res.end("OK");
});

server.listen("3000", () => {
  console.log("Server started in port 3000");
});
