const { Probot } = require("probot");
const appFn = require("./dist/index.js");

const appFnWrapped = (app, ...args) => {
  console.log("App keys:", Object.keys(app));
  // Call original
  appFn(app, ...args);
}
// Try running it
const { Server } = require("probot");
const server = new Server({ Probot: Probot, port: 3006 });
// Oh wait, appId is required
