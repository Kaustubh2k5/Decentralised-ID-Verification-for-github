const axios = require('axios');
axios.get('http://localhost:3005/api/session?pr=8&repo=Kaustubh2k5/test-repo')
  .then(res => console.log("OK", res.data))
  .catch(err => {
     console.log("Error", err.response?.status, err.response?.data);
  });
