const { setTimeout: delay } = require("node:timers/promises");

const { RANDOM_URL, TODOS_URL, MAX_TODO_LENGTH } = process.env;

async function randomTodo() {
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await fetch(RANDOM_URL, {
      redirect: "manual",
      headers: {
        "User-Agent": "TodoReadingReminder/1.0 (https://github.com/leevipun/devops-with-kubernetes)"
      },
      signal: AbortSignal.timeout(15000)
    }).catch(error => {
      console.error(error.cause?.message || error.message);
      return null;
    });
    if (!response) {
      await delay(5000);
      continue;
    }
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) {
      throw new Error("Expected a Wikipedia redirect, got " + response.status);
    }

    const article = new URL(location, RANDOM_URL);
    const text = "Read " + article.href;
    if (text.length <= Number(MAX_TODO_LENGTH)) return text;
  }
  throw new Error("Could not fetch a suitable Wikipedia article");
}

async function main() {
  const text = await randomTodo();
  const result = await fetch(TODOS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(15000)
  });
  if (!result.ok) throw new Error("Todo API returned " + result.status);
  console.log(text);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
