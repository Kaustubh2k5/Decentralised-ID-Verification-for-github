const { Server } = require('probot');
const appFn = require('./dist/index.js');
const server = new Server({
  port: 3006
});
server.load(appFn).then(() => {
  server.start();
  const axios = require('axios');
  axios.get('http://localhost:3006/api/session?pr=8&repo=Kaustubh2k5/test-repo')
    .then(res => {
      console.log("SUCCESS", res.data);
      process.exit(0);
    })
    .catch(err => {
      console.log("FAIL", err.response?.status, err.response?.data);
      process.exit(0);
    });
});
