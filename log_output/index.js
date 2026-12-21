const uuid = crypto.randomUUID();

setInterval(() => {
  console.log(new Date(), uuid);
}, 5000);
