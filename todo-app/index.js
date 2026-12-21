const http = require("node:http");

const port = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  res.end("OK");
});

server.listen(port, () => {
  console.log("Server started in port", port);
});
