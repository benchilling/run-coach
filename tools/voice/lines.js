// node tools/voice/lines.js   Writes every line the coach can say to /tmp/voice/lines.json.
const G = require('../../guide.js'), fs = require('fs'), o = { base: Object.entries(G.SAY) }; fs.mkdirSync('/tmp/voice', { recursive: true });
for (const u of ['mi', 'km']) { o[u] = []; for (let s = G.PACES[u][0]; s <= G.PACES[u][1]; s += 5) o[u].push(['p' + s, G.paceSay(s, u)]); } fs.writeFileSync('/tmp/voice/lines.json', JSON.stringify(o)); console.log(Object.values(o).flat().length, 'lines');
