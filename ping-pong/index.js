const http = require("node:http");
const fs = require("node:fs");

const counterPath = "/data/ping-pongs";
const tempPath = `${counterPath}.tmp`;
let counter = 0;

try {
  counter = Number(fs.readFileSync(counterPath, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/pingpong") {
    const nextCounter = counter + 1;

    try {
      fs.writeFileSync(tempPath, String(nextCounter));
      fs.renameSync(tempPath, counterPath);
    } catch (error) {
      console.error("Could not save counter", error);
      res.statusCode = 500;
      return res.end("Could not save counter");
    }

    const reply = `pong ${counter}`;
    counter = nextCounter;
    return res.end(reply);
  }

  res.end("OK");
});

server.listen(3000, () => {
  console.log("Server started in port 3000");
});
