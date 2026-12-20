import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync } from 'node:fs';
import https from 'node:https';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';

const base = 'https://download.db-ip.com/free';

function candidateMonths() {
  if (process.env.MMDB_MONTH) return [process.env.MMDB_MONTH];
  const now = new Date();
  return [0, 1].map((monthsBack) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

const targets = [
  { name: 'dbip-city-lite', dest: 'data/dbip-city-lite.mmdb' },
  { name: 'dbip-asn-lite', dest: 'data/dbip-asn-lite.mmdb' },
];

const mmdbMarker = Buffer.from([0xab, 0xcd, 0xef, 0x4d, 0x61, 0x78, 0x4d, 0x69, 0x6e, 0x64, 0x2e, 0x63, 0x6f, 0x6d]);

function hasMmdbMagic(file) {
  if (!existsSync(file)) return false;
  return readFileSync(file).includes(mmdbMarker);
}

function download(url, dest) {
  const tmp = `${dest}.tmp`;
  const out = createWriteStream(tmp);
  return new Promise((resolve, reject) => {
    const rejectWith = (err) => {
      try {
        unlinkSync(tmp);
      } catch {}
      reject(err);
    };
    https
      .get(url, (res) => {
        if (res.statusCode !== 200) {
          out.destroy();
          rejectWith(new Error(`HTTP ${res.statusCode} for ${url}`));
          return;
        }
        pipeline(res, createGunzip(), out)
          .then(() => {
            if (hasMmdbMagic(tmp)) {
              renameSync(tmp, dest);
              console.log(`ok ${dest} (${readFileSync(dest).length} bytes)`);
              resolve();
            } else {
              rejectWith(new Error(`bad mmdb magic in ${tmp}`));
            }
          })
          .catch(rejectWith);
      })
      .on('error', rejectWith);
  });
}

mkdirSync('data', { recursive: true });

const months = candidateMonths();

for (const target of targets) {
  if (hasMmdbMagic(target.dest)) {
    console.log(`skip ${target.dest} (already present)`);
    continue;
  }
  let lastError;
  for (const month of months) {
    try {
      await download(`${base}/${target.name}-${month}.mmdb.gz`, target.dest);
      lastError = undefined;
      break;
    } catch (err) {
      if (!(err instanceof Error && err.message.startsWith('HTTP 404 '))) throw err;
      lastError = err;
    }
  }
  if (lastError) throw lastError;
}
