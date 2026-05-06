const jwt = require('jsonwebtoken');
const axios = require('axios');
require('dotenv').config();

async function run() {
  try {
    const payload = {
      iat: Math.floor(Date.now() / 1000) - 60,
      exp: Math.floor(Date.now() / 1000) + (10 * 60),
      iss: process.env.APP_ID
    };
    const token = jwt.sign(payload, process.env.PRIVATE_KEY, { algorithm: 'RS256' });

    console.log("JWT generated successfully.");

    const { data: installations } = await axios.get("https://api.github.com/app/installations", {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    console.log("Installations found:", installations.length);
    if (installations.length === 0) {
      console.log("No installations found!");
      return;
    }
    
    const installId = installations[0].id;
    const { data: tokenData } = await axios.post(`https://api.github.com/app/installations/${installId}/access_tokens`, {}, {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    const { data: repos } = await axios.get("https://api.github.com/installation/repositories", {
      headers: { Authorization: `Bearer ${tokenData.token}` }
    });
    
    console.log("Repositories accessible:", repos.repositories.map(r => r.full_name));
    
  } catch (err) {
    console.error("Authentication Error:", err.response ? err.response.data : err.message);
  }
}
run();
