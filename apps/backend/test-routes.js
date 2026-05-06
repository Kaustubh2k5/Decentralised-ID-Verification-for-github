const { Probot } = require("probot");
const appFn = require("./dist/index.js");

const probot = new Probot({ appId: 123, privateKey: "test", secret: "test" });
// Wait, Probot v14 Server...
const { Server } = require("probot");
const server = new Server({ Probot: Probot, port: 3006 });
server.load(appFn).then(() => {
  // Let's print the routes of the express app!
  const expressApp = server.expressApp;
  expressApp._router.stack.forEach(layer => {
    if (layer.route) {
      console.log(layer.route.path);
    } else if (layer.name === 'router') {
      console.log("Router mounted at:", layer.regexp);
      layer.handle.stack.forEach(handler => {
         if (handler.route) console.log("  ", handler.route.path);
      });
    }
  });
  process.exit(0);
});
