// 测试 overview 返回的 trend 数据结构
const crypto = require('crypto');
const https = require('https');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const AK = 'RQqkziC9ouCFrPvX40QMrj2cSIMmCd3H';
const SK = 'jm49paTNhAgrCUDhEWborohA48U7vbNo';
const MID = '3QdZZLZ2nRZyppq9';

function callApi(p, biz) {
  return new Promise((resolve) => {
    const ts = String(Date.now());
    const nonce = Math.random().toString(36).slice(2, 6);
    const sp = { accessKey: AK, nonce, secretKey: SK, timestamp: ts };
    const ss = Object.keys(sp).sort().map(k => `${k}=${sp[k]}`).join('&');
    const sign = crypto.createHash('sha256').update(ss).digest('hex').toUpperCase();
    const body = JSON.stringify({ accessKey: AK, nonce, timestamp: ts, sign, maskId: MID, ...biz });
    const req = https.request('https://v6-open.51.la' + p, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      timeout: 10000,
    }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch { resolve(d); }
      });
    });
    req.on('error', e => resolve({ error: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ error: 'timeout' }); });
    req.write(body);
    req.end();
  });
}

async function main() {
  // 模拟 overview 的 trend 调用
  const r = await callApi('/open/trend/day', { startDay: '2026-07-16', endDay: '2026-07-22' });
  console.log('=== FULL RESPONSE ===');
  console.log(JSON.stringify(r, null, 2).slice(0, 2000));

  // 模拟 callLaApi 的返回值提取：resp.data?.bean ?? resp.data?.data ?? resp.data
  const extracted = r?.bean ?? r?.data ?? r;
  console.log('\n=== EXTRACTED (bean ?? data ?? raw) ===');
  console.log('type:', Array.isArray(extracted) ? 'ARRAY' : typeof extracted);
  console.log(JSON.stringify(extracted, null, 2).slice(0, 1500));

  // 模拟 extractTrend
  let trendList = [];
  if (Array.isArray(extracted)) {
    trendList = extracted;
  } else if (extracted && typeof extracted === 'object') {
    trendList = extracted.list ?? extracted.data ?? extracted.items ?? [];
    if (!Array.isArray(trendList)) trendList = [];
  }
  console.log('\n=== TREND LIST ===');
  console.log('length:', trendList.length);
  if (trendList.length > 0) {
    const last = trendList[trendList.length - 1];
    console.log('last item:', JSON.stringify(last, null, 2));
    console.log('pv:', last.pv, 'uv:', last.uv, 'ip:', last.ip, 'sv:', last.sv, 'newUserCount:', last.newUserCount);
  }
  process.exit(0);
}
main();
