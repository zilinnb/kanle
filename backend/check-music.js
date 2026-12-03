const { Sequelize } = require('sequelize');
const sequelize = new Sequelize('kanle','kanle','zzs5201314',{host:'127.0.0.1',dialect:'mysql',logging:false});
(async () => {
  const [rows] = await sequelize.query("SELECT id, short_id, title, LEFT(content, 2000) as content_preview FROM posts WHERE type='article' AND content LIKE '%data-embed=%' ORDER BY created_at DESC LIMIT 3");
  for (const r of rows) {
    console.log('=== Post:', r.short_id, r.title, '===');
    const re = /<div\s+data-embed="[^"]*"[^>]*>[\s\S]*?<\/div>/g;
    let m;
    while ((m = re.exec(r.content_preview)) !== null) {
      const embed = m[0];
      console.log('EMBED HTML:', embed.substring(0, 400));
      const payloadMatch = embed.match(/data-payload="([^"]*)"/);
      if (payloadMatch) {
        try {
          const decoded = JSON.parse(decodeURIComponent(Buffer.from(payloadMatch[1], 'base64').toString()));
          console.log('DECODED PAYLOAD:', JSON.stringify(decoded, null, 2));
        } catch(e) { console.log('DECODE ERROR:', e.message); }
      }
      console.log('---');
    }
    console.log('');
  }
  await sequelize.close();
})();
