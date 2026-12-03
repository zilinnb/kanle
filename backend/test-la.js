const crypto = require('crypto');
const https = require('https');

const AK = 'RQqkziC9ouCFrPvX40QMrj2cSIMmCd3H';
const SK = 'jm49paTNhAgrCUDhEWborohA48U7vbNo';
const MID = '3QdZZLZ2nRZyppq9';

function callApi(path, bizParams) {
  return new Promise((resolve) => {
    const timestamp = String(Date.now());
    const nonce = Math.random().toString(36).slice(2, 6);
    const signParams = { accessKey: AK, nonce, secretKey: SK, timestamp };
    const signString = Object.keys(signParams).sort().map(k => `${k}=${signParams[k]}`).join('&');
    const sign = crypto.createHash('sha256').update(signString).digest('hex').toUpperCase();

    const body = JSON.stringify({ accessKey: AK, nonce, timestamp, sign, ...bizParams });
    console.log(`\n=== POST ${path} ===`);

    const req = https.request('https://v6-open.51.la' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      timeout: 10000,
    }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        console.log('HTTP:', res.statusCode);
        try {
          const parsed = JSON.parse(data);
          console.log('Response:', JSON.stringify(parsed, null, 2).slice(0, 1500));
        } catch {
          console.log('Response:', data.slice(0, 800));
        }
        resolve();
      });
    });
    req.on('error', e => { console.log('ERROR:', e.message); resolve(); });
    req.on('timeout', () => { console.log('TIMEOUT'); req.destroy(); resolve(); });
    req.write(body);
    req.end();
  });
}

async function main() {
  // 实时来路（加 minute=30）
  await callApi('/open/online/data', { maskId: MID, type: 'SRC', minute: 30 });
  // 受访页
  await callApi('/open/online/data', { maskId: MID, type: 'INTERVIEW', minute: 30 });
  // 入口页
  await callApi('/open/online/data', { maskId: MID, type: 'ENTRY', minute: 30 });
  // 活跃访客
  await callApi('/open/online/data', { maskId: MID, type: 'ACTIVE_USER', minute: 30 });
  process.exit(0);
}
main();
