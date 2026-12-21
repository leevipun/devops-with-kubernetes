const crypto = require("node:crypto");
const fs = require("node:fs");

const uuid = crypto.randomUUID();

setInterval(() => {
  try {
    fs.appendFile(
      "/logs/time",
      `${new Date().toISOString()}: ${uuid} \n`,
      (error) => {
        if (error) {
          console.error(error);
        }
      },
    );
  } catch (error) {
    console.error(error);
  }
}, 5000);
