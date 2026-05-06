require('dotenv').config();
console.log(process.env.PRIVATE_KEY.includes('BEGIN RSA PRIVATE KEY') ? 'Key loaded' : 'Key missing');
console.log('Lines:', process.env.PRIVATE_KEY.split('\n').length);
