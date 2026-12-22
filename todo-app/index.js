const { randomUUID } = require("node:crypto");
const http = require("node:http");
const { readFileSync } = require("node:fs");
const { readFile, rename, rm, stat, writeFile } = require("node:fs/promises");
const path = require("node:path");

const port = Number(process.env.PORT);
const page = readFileSync(path.join(__dirname, "index.html"), "utf8").replace(
  "{{MAX_TODO_LENGTH}}",
  process.env.MAX_TODO_LENGTH,
);
const imagePath = path.join(
  process.env.IMAGE_CACHE_DIR,
  process.env.IMAGE_FILE,
);
const imageMaxAgeMs = Number(process.env.MAX_AGE);
let imageRequest;

async function getImage() {
  const cachedImage = await stat(imagePath).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });

  if (cachedImage && Date.now() - cachedImage.mtimeMs < imageMaxAgeMs) {
    return readFile(imagePath);
  }

  const response = await fetch(process.env.IMAGE_URL, {
    signal: AbortSignal.timeout(Number(process.env.TIMEOUT_TIME)),
  });
  if (
    !response.ok ||
    response.headers.get("content-type")?.split(";")[0] !== "image/jpeg"
  ) {
    throw new Error(`Picsum did not return a JPEG (HTTP ${response.status})`);
  }

  const image = Buffer.from(await response.arrayBuffer());
  const temporaryPath = path.join(
    path.dirname(imagePath),
    `.${randomUUID()}.tmp`,
  );
  try {
    await writeFile(temporaryPath, image);
    await rename(temporaryPath, imagePath);
  } finally {
    await rm(temporaryPath, { force: true });
  }
  return image;
}

const server = http.createServer(async (req, res) => {
  if (req.url === "/") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(page);
    return;
  }

  if (req.url === "/image") {
    try {
      imageRequest ??= getImage().finally(() => {
        imageRequest = undefined;
      });
      const image = await imageRequest;
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "no-store");
      res.end(image);
    } catch (error) {
      console.error("Could not serve the image:", error);
      res.statusCode = 503;
      res.end("Image unavailable");
    }
    return;
  }

  res.end("OK");
});

server.listen(port, () => {
  console.log("Server started in port", port);
});
