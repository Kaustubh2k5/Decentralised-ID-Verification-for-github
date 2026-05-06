const { Probot } = require("probot");
require("dotenv").config();

async function run() {
  try {
    const probot = new Probot({
      appId: process.env.APP_ID,
      privateKey: process.env.PRIVATE_KEY,
      secret: process.env.WEBHOOK_SECRET,
    });
    console.log("Probot initialized");
    // Try to get installation 
    const app = await probot.auth();
    console.log("Probot authenticated as App");
  } catch (err) {
    console.error("Probot Auth Error:", err);
  }
}
run();
