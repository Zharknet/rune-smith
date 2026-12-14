import https from 'node:https';
import { lookup } from 'node:dns';
import { isIP, BlockList } from 'node:net';

const blocked = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0',8], ['10.0.0.0',8], ['100.64.0.0',10], ['127.0.0.0',8],
  ['169.254.0.0',16], ['172.16.0.0',12], ['192.0.0.0',24], ['192.0.2.0',24],
  ['192.88.99.0',24], ['192.168.0.0',16], ['198.18.0.0',15], ['198.51.100.0',24],
  ['203.0.113.0',24], ['224.0.0.0',3]
]) blocked.addSubnet(network, bits);

export function publicAddress(address) {
  return isIP(address) === 4 && !blocked.check(address);
}

const configured = new Set((process.env.SCRAPER_HOSTS || '').toLowerCase().split(',').map(s => s.trim()));
const providers = new Set(['raw.communitydragon.org','ddragon.leagueoflegends.com',
  'op.gg','lol-api-champion.op.gg','tftacademy.com']);

export function permitted(url, hosts = configured) {
  return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
    !isIP(url.hostname) && !url.hostname.includes(':') && hosts.has(url.hostname);
}

// Resolve inside the socket lookup so the checked address is the one used for TLS.
function publicLookup(host, options, done) {
  lookup(host, {family:4}, (error, address) => {
    if (error || !publicAddress(address)) return done(new Error('Destination unavailable'));
    done(null, address, 4);
  });
}

export async function download(input, {signal, headers, riot = false} = {}) {
  const url = new URL(input);
  if (riot) {
    if (!/^[a-z0-9]+\.api\.riotgames\.com$/.test(url.hostname) ||
        !permitted(url, new Set([url.hostname]))) throw Error('Invalid Riot destination');
  } else if (!permitted(url, providers) && !permitted(url)) throw Error('Invalid destination');
  const limit = url.pathname === '/robots.txt' ? 524288 :
    url.hostname === 'raw.communitydragon.org' ? 96 * 1024 ** 2 : 12 * 1024 ** 2;
  const response = await new Promise((resolve, reject) => {
    https.get(url, {headers, signal, lookup:publicLookup, family:4, agent:false}, resolve).on('error', reject);
  });
  const status = response.statusCode;
  const ok = status >= 200 && status < 300;
  if (!ok) response.destroy();
  const chunks = [];
  let size = 0;
  if (ok) {
    for await (const chunk of response) {
      size += chunk.length;
      if (size > limit) throw Error('Provider response too large');
      chunks.push(chunk);
    }
  }
  const body = Buffer.concat(chunks).toString('utf8');
  return {status, ok, url:url.href, headers:new Headers(response.headers), text:()=>body, json:()=>JSON.parse(body)};
}
