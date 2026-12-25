// İki sürüm arasındaki fark kaydı: yeni dosya, eskisinden kopyalanan parçalar + yeni baytlar olarak yazılır.
// Kayıt (gzip): 'BFK1' · yeni boy (4 bayt) · sonra parçalar: tür 1 = eskiden kopyala (yer 4, boy 4) · tür 2 = yeni baytlar (boy 4, baytlar)
import { gzipSync, gunzipSync } from 'node:zlib';
const BLOK = 16;

/** yerinde: yalnızca aynı yerdeki baytlar kopyalanır (büyük ama az değişen dosya: dizin kurulmaz) */
export function farkCikar(eski, yeni, yerinde = false) {
  const dizin = new Map(), parca = [Buffer.from('BFK1'), sayi(yeni.length)];
  if (!yerinde) for (let i = 0; i + BLOK <= eski.length; i += 4) { const k = eski.toString('latin1', i, i + BLOK); if (!dizin.has(k)) dizin.set(k, i); }
  let i = 0, bas = 0;
  const yeniyiYaz = (son) => { if (son > bas) parca.push(Buffer.from([2]), sayi(son - bas), yeni.subarray(bas, son)); };
  while (i < yeni.length) {
    // önce aynı yerdeki bayta bakılır (haritalarda dosyanın boyu değişmez), sonra dizine
    let y = i < eski.length && yeni.compare(eski, i, Math.min(i + BLOK, eski.length), i, Math.min(i + BLOK, yeni.length)) === 0 ? i : dizin.get(yeni.toString('latin1', i, i + BLOK));
    if (y === undefined || i + BLOK > yeni.length) { i++; continue; }
    let n = 0; while (i + n < yeni.length && y + n < eski.length && yeni[i + n] === eski[y + n]) n++;
    while (i > bas && y > 0 && yeni[i - 1] === eski[y - 1]) { i--; y--; n++; }
    yeniyiYaz(i); parca.push(Buffer.from([1]), sayi(y), sayi(n)); i += n; bas = i;
  }
  yeniyiYaz(yeni.length);
  return gzipSync(Buffer.concat(parca), { level: 9 });
}

export function farkUygula(eski, kayit) {
  const b = gunzipSync(kayit), parca = [];
  if (b.toString('latin1', 0, 4) !== 'BFK1') throw new Error('fark kaydı okunamadı');
  for (let i = 8; i < b.length;) {
    if (b[i] === 1) { const y = b.readUInt32LE(i + 1), n = b.readUInt32LE(i + 5); parca.push(eski.subarray(y, y + n)); i += 9; }
    else if (b[i] === 2) { const n = b.readUInt32LE(i + 1); parca.push(b.subarray(i + 5, i + 5 + n)); i += 5 + n; }
    else throw new Error('fark kaydı bozuk');
  }
  const yeni = Buffer.concat(parca);
  if (yeni.length !== b.readUInt32LE(4)) throw new Error('fark kaydı bu dosyaya uymuyor');
  return yeni;
}
function sayi(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }
