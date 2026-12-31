const http = require("node:http");
const { Pool } = require("pg");

const pool = new Pool();
pool.on("error", (error) => console.error(error.message));

const server = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  try {
    if (req.method === "GET" && req.url === "/healthz") {
      try {
        await pool.query("SELECT 1");
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Ok");
      } catch (error) {
        console.error("Health check failed:", error.message);
        res.writeHead(503);
        return res.end("Database unavailable");
      }
    }

    if (req.method === "GET" && req.url === "/") {
      // Return the previous value while incrementing the row atomically.
      const { rows } = await pool.query(
        "UPDATE counter SET count = count + 1 WHERE id = 1 RETURNING count - 1 AS previous",
      );
      return res.end(`pong ${rows[0].previous}`);
    }

    if (req.method === "GET" && req.url === "/pongs") {
      const { rows } = await pool.query(
        "SELECT count FROM counter WHERE id = 1",
      );
      return res.end(`Ping / Pongs: ${rows[0].count}`);
    }

    res.end("OK");
  } catch (error) {
    console.error("Counter query failed:", error.message);
    res.statusCode = 503;
    res.end("Counter unavailable");
  }
});

async function start() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS counter (
        id integer PRIMARY KEY,
        count bigint NOT NULL DEFAULT 0
      );
      INSERT INTO counter (id) VALUES (1) ON CONFLICT DO NOTHING;
    `);
    server.listen(Number(process.env.PORT));
  } catch (error) {
    console.error("Database not ready:", error.message);
    setTimeout(start, 3000);
  }
}

start();
