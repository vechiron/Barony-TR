// Barony'nin kurulum aracı. Pencerenin beklediği satırlar:
//   ADIM <günlüğe yazılacak söz> · ILERLEME <şimdi> <hedef> <saniye> · en sonda JSON {…}
//   node tools/pencere-kur.mjs durum|kur|geri-al --oyun <klasör> --json [--ayar-kok <klasör>] [--sahte-oyun-acik <dosya>]
// --ayar-kok yedek ve günlük klasörüdür, yoksa %LOCALAPPDATA%\BaronyTR. --sahte-oyun-acik yalnızca sınama içindir: dosya
// varken oyun açık sayılır. BARONYTR_SINAMA (ortam değişkeni) da öyle: sahte oyunun parmak izlerini taşıyan manifest.
// manifest.json her dosyanın özgün hâlinin (Steam'in kendi SHA-1'i) ve Türkçesinin (SHA-256) izini taşır. Metinler ceviri/
// klasöründen gelir; yazı tipleri, haritalar ve pencere resmi oyuncunun kendi dosyasından, fark/ kaydıyla üretilir; "kopya"
// türündeki resim oyunun kendi içindeki eşinden (kaynak) alınır. Önce hepsi
// hazırlanıp denetlenir, biri tutmazsa oyuna hiçbir şey yazılmaz.
// manifest'te "secmeli" olan dosya (barony.exe, içine gömülü yazılar) tanınmıyorsa yalnızca o atlanır: oyun güncellenince metinler yine kurulur.
// "uretilen" dosyayı (books/compiled_books.json) oyun ilk açılışında ve mod yüklerken kendisi yeniden yazar: içeriği ne olursa olsun
// oyun tanınır, kurarken olduğu gibi yedeklenir, Kaldır geri koyar (metinlere uymazsa oyun açılışta yine kendisi üretir).
// Durumlar: yol · ozgun · kurulu · eksik (bir kısmı özgün hâline dönmüş ya da yamanın eski sürümünden) · taninmadi (dokunulmaz)
// Çıkış: 0 iş oldu · 1 olmadı (nedeni JSON'da "hata").
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { farkUygula } from './ikili-fark.mjs';

const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const sec = (ad) => { const i = args.indexOf(ad); return i >= 0 ? args[i + 1] : undefined; };
const komut = args[0], oyun = path.resolve(sec('--oyun') || '.');
const VERI = path.resolve(sec('--ayar-kok') ?? path.join(process.env.LOCALAPPDATA || os.homedir(), 'BaronyTR'));
const YEDEK = path.join(VERI, 'yedek'), KAYIT = path.join(VERI, 'yedek.json');
const yaz = (s) => process.stdout.write(s + '\n');
const adim = (s) => yaz('ADIM ' + s), ilerle = (a, b, sn) => yaz(`ILERLEME ${a} ${b} ${sn}`);
const bitir = (o, kod = 0) => { yaz('JSON ' + JSON.stringify(o)); process.exitCode = kod; };
const ayrinti = [`--- ${new Date().toISOString()} ${komut} ---`, `oyun: ${oyun}`];

class Sorun extends Error {} // oyuncuya olduğu gibi gösterilen
const DOGRULA = "Steam'de oyuna sağ tıklayıp Özellikler > Yüklü Dosyalar > \"Oyun dosyalarının bütünlüğünü doğrula\" deyin, sonra bu pencerede Yenile'ye basın.";
const AYRINTI = "Steam'de Özellikler > Yüklü Dosyalar'dan bütünlüğü doğrulayıp Yenile'ye basın. Düzelmezse yamanın yeni sürümü gerekir.";
const ACIKLAMA = {
  yol: "Bu klasörde Barony yok. Göz At ile barony.exe'nin bulunduğu klasörü seçin.",
  ozgun: "Oyun hazır. Kur'a basın, oyun Türkçe olsun.",
  kurulu: 'Oyunu açabilirsiniz, dil seçmeniz gerekmez.',
  eksik: "Türkçenin bazı dosyaları yerinde değil. Yerine koymak için Kur'a basın.",
  eski: "Yamanın önceki sürümü kurulu. Yenilemek için Kur'a basın.",
  taninmadi: 'Oyun güncellenmiş ya da dosyaları değiştirilmiş. Bu yama oyunun bu hâline kurulamaz, hiçbir şeye dokunulmadı.',
};

const ATLANDI = 'Oyun güncellendiği için programın içindeki birkaç yazı İngilizce kalır, gerisi Türkçedir.';
const D = JSON.parse(fs.readFileSync(process.env.BARONYTR_SINAMA || path.join(KOK, 'manifest.json'), 'utf8')).dosyalar, AD = Object.keys(D);
const ozet = (tur, b) => crypto.createHash(tur).update(b).digest('hex');
const oku = (f) => { try { return fs.readFileSync(f); } catch (e) { if (['ENOENT', 'ENOTDIR'].includes(e.code)) return null; throw e; } };
const oyunMu = (k) => fs.existsSync(path.join(k, 'barony.exe')) && fs.existsSync(path.join(k, 'lang', 'en.txt'));
/** Kurulumun bıraktığı kayıt: { surum, dosyalar: { yol: { ozgun, kurulan } } } — yamanın önceki sürümünü tanımaya yarar */
const kayit = (() => { try { const k = JSON.parse(fs.readFileSync(KAYIT, 'utf8')); return k && typeof k.dosyalar === 'object' && k.dosyalar ? k : null; } catch { return null; } })();

function oyunAcikMi() {
  const sahte = sec('--sahte-oyun-acik');
  if (sahte) return fs.existsSync(sahte);
  try { return /"barony\.exe"/i.test(execFileSync('tasklist', ['/FI', 'IMAGENAME eq barony.exe', '/NH', '/FO', 'CSV'], { encoding: 'latin1', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })); }
  catch { return false; } // tasklist koşmadı: oyun dosyayı tutuyorsa yazma zaten hata verir
}

/** Her dosyanın hâli: uretilen (oyun kendisi yazmış ya da silinmiş; duruma katılmaz) · ozgun · bizim · eski (kayıttaki önceki sürümümüz) · yok · yabanci · atla (seçmeli dosya tanınmadı, ona dokunulmaz) */
function hal(r) {
  const b = oku(path.join(oyun, r)); if (!b) return D[r].uretilen ? 'uretilen' : 'yok';
  if (ozet('sha1', b) === D[r].ozgun) return 'ozgun';
  const s = ozet('sha256', b);
  return s === D[r].bizim ? 'bizim' : s === kayit?.dosyalar[r]?.kurulan ? 'eski' : D[r].uretilen ? 'uretilen' : D[r].secmeli ? 'atla' : 'yabanci';
}
/** Önceki sürümün değiştirip bu sürümün değiştirmediği dosyalar: yalnızca bizim yazdığımız hâldeyse sayılır */
const artik = () => Object.entries(kayit?.dosyalar ?? {}).filter(([r, k]) => !D[r] && !path.isAbsolute(r) && !r.split(/[\\/]/).includes('..') && oku(path.join(oyun, r)) && ozet('sha256', oku(path.join(oyun, r))) === k.kurulan).map(([r]) => r);
function olc() {
  const h = Object.fromEntries(AD.map((r) => [r, hal(r)])), say = (t) => AD.filter((r) => h[r] === t), ar = artik(), atlanan = say('atla'), n = AD.length - atlanan.length - say('uretilen').length;
  const bilinmeyen = [...say('yabanci'), ...say('yok')];
  if (bilinmeyen.length) return { durum: 'taninmadi', bilinmeyen };
  if (say('bizim').length === n && !ar.length) return { durum: 'kurulu', atlanan, ...(atlanan.length ? { aciklama: `Oyunu açabilirsiniz. ${ATLANDI}` } : {}) };
  if (say('ozgun').length === n && !ar.length) return { durum: 'ozgun', atlanan };
  return { durum: 'eksik', atlanan, aciklama: say('eski').length || ar.length ? ACIKLAMA.eski : ACIKLAMA.eksik };
}

function durum() {
  if (!oyunMu(oyun)) return { tamam: true, durum: 'yol', aciklama: ACIKLAMA.yol, oyunAcik: [] };
  const d = olc();
  if (d.bilinmeyen) adim(`Tanınmayan dosya: ${d.bilinmeyen.slice(0, 5).join(', ')}${d.bilinmeyen.length > 5 ? ` ve ${d.bilinmeyen.length - 5} dosya daha` : ''}`);
  return { tamam: true, durum: d.durum, aciklama: d.aciklama ?? ACIKLAMA[d.durum], oyunAcik: oyunAcikMi() ? ['barony.exe'] : [], ...(d.durum === 'taninmadi' ? { ayrinti: AYRINTI } : {}), ...(d.durum === 'kurulu' && kayit?.tarih ? { tarih: kayit.tarih } : {}) };
}

/** r'nin özgün içeriği: oyundaki dosya özgünse o, değilse yedeği; ikisi de değilse null */
function ozgunu(r, sha = D[r].ozgun) {
  for (const k of [oyun, YEDEK]) { const b = oku(path.join(k, r)); if (b && ozet('sha1', b) === sha) return b; }
  // oyunun kendi ürettiği dosya: yedekteki, yoksa oyundaki hâli (Türkçesi sayılmaz), o da yoksa boş liste: oyun sayıyı tutturamayınca açılışta yeniden üretir
  if (D[r]?.uretilen) return [YEDEK, oyun].map((k) => oku(path.join(k, r))).find((b) => b && ozet('sha256', b) !== D[r].bizim) ?? Buffer.from('{"version":1,"books":{}}');
  return null;
}
const YEDEK_YOK = `Oyunun özgün dosyalarının yedeği bulunamadı, hiçbir şey değiştirilmedi. ${DOGRULA}`;
/** Önce yanına yazar, sonra tek adımda yerine geçirir: yarıda kesilen yazma oyunun dosyasını bozmaz */
function koy(hedef, b) {
  fs.mkdirSync(path.dirname(hedef), { recursive: true });
  const g = `${hedef}.tr-gecici`;
  try { fs.writeFileSync(g, b); fs.renameSync(g, hedef); } catch (e) { fs.rmSync(g, { force: true }); throw e; }
}

let yazildi = false; // oyun klasörüne yazılmaya başlandı: bundan sonraki hata "değişmedi" demez
function kur() {
  const d = olc();
  if (d.durum === 'taninmadi') throw new Sorun(`${ACIKLAMA.taninmadi} ${DOGRULA}`);
  if (d.durum === 'kurulu') { ilerle(100, 100, 1); return 'Türkçe zaten kurulu, dosyaları yerinde. Oyunu açabilirsiniz.'; }
  adim('Türkçe dosyalar hazırlanıyor …'); ilerle(5, 40, 1);
  const ozgun = new Map(), yeni = new Map(), geri = new Map(), LISTE = AD.filter((r) => !d.atlanan.includes(r));
  for (const r of d.atlanan) ayrinti.push(`atlandı (tanınmadı): ${r}`);
  for (const r of LISTE) {
    const o = ozgunu(r); if (!o) throw new Sorun(YEDEK_YOK);
    let y;
    if (D[r].tur === 'kopya') { y = oku(path.join(oyun, D[r].kaynak)); if (!y || ozet('sha256', y) !== D[r].bizim) throw new Sorun(`Oyunun bir resmi eksik ya da değiştirilmiş (${D[r].kaynak}), hiçbir şey değiştirilmedi. ${DOGRULA}`); }
    else try { y = D[r].tur === 'metin' ? fs.readFileSync(path.join(KOK, 'ceviri', r)) : farkUygula(o, fs.readFileSync(path.join(KOK, 'fark', `${r}.fark`))); } catch (e) { ayrinti.push(`${r}: ${e.message}`); }
    if (!y || ozet('sha256', y) !== D[r].bizim) throw new Sorun(`Programın içindeki Türkçe dosyalar bozuk (${r}), oyuna dokunulmadı. Programı yeniden indirin.`);
    ozgun.set(r, o); yeni.set(r, y);
  }
  for (const r of artik()) { const o = ozgunu(r, kayit.dosyalar[r].ozgun); if (!o) throw new Sorun(YEDEK_YOK); geri.set(r, o); }
  adim('Özgün dosyalar yedekleniyor …'); ilerle(40, 60, 1);
  for (const [r, o] of ozgun) {
    const y = path.join(YEDEK, r), v = oku(y); if (v && v.equals(o)) continue;
    koy(y, o); if (!oku(y)?.equals(o)) throw new Error(`yedek yazılamadı: ${r}`);
  }
  // Kayıt oyuna yazmadan önce konur: yarıda kalırsa yazılanlar yine tanınır
  koy(KAYIT, JSON.stringify({ tarih: new Date().toISOString(), dosyalar: Object.fromEntries([...LISTE.map((r) => [r, { ozgun: D[r].uretilen ? ozet('sha1', ozgun.get(r)) : D[r].ozgun, kurulan: D[r].bizim }]), ...[...geri.keys()].map((r) => [r, kayit.dosyalar[r]])]) }, null, 1));
  adim('Türkçe oyuna yazılıyor …'); ilerle(60, 95, 1); yazildi = true;
  for (const [r, b] of [...yeni, ...geri]) koy(path.join(oyun, r), b);
  if (olc().durum !== 'kurulu') throw new Error('kurulumdan sonra dosyalar beklenen hâlde değil');
  adim(`${LISTE.length} dosya yazıldı ve denetlendi.`); ilerle(100, 100, 1);
  return d.atlanan.length ? `Türkçe kuruldu. ${ATLANDI}` : 'Türkçe kuruldu. Oyunu açabilirsiniz, dil seçmeniz gerekmez.';
}

function geriAl() {
  const d = olc();
  if (d.durum === 'taninmadi') throw new Sorun(`${ACIKLAMA.taninmadi} ${DOGRULA}`);
  if (d.durum === 'ozgun') return 'Türkçe zaten kurulu değil.';
  adim('Oyunun özgün dosyaları geri konuyor …'); ilerle(10, 90, 1);
  const hepsi = new Map([...AD.filter((r) => !['ozgun', 'atla'].includes(hal(r))).map((r) => [r, D[r].ozgun]), ...artik().map((r) => [r, kayit.dosyalar[r].ozgun])].map(([r, s]) => [r, ozgunu(r, s)]));
  if ([...hepsi.values()].includes(null)) throw new Sorun(YEDEK_YOK);
  yazildi = true;
  for (const [r, b] of hepsi) koy(path.join(oyun, r), b);
  if (olc().durum !== 'ozgun') throw new Error('dosyalar özgün hâline dönmedi');
  fs.rmSync(YEDEK, { recursive: true, force: true }); fs.rmSync(KAYIT, { force: true }); // oyun özgün hâlinde: yedeğe gerek kalmadı
  ilerle(100, 100, 1);
  return 'Türkçe kaldırıldı. Oyun özgün hâline döndü.';
}

const cumle = (e) => {
  const neden = e instanceof Sorun ? e.message
    : ['EPERM', 'EACCES'].includes(e.code) ? 'Oyunun klasörüne yazılamadı. Programa sağ tıklayıp "Yönetici olarak çalıştır" ile yeniden deneyin.'
      : e.code === 'EBUSY' ? 'Dosya kullanımda: oyun ya da başka bir program açık olabilir. Kapatıp yeniden deneyin.' : `Beklenmeyen bir hata: ${e.message}.`;
  return yazildi && !(e instanceof Sorun) ? `${neden} İşlem yarım kaldı, düğmeye yeniden basabilirsiniz.` : neden;
};
try {
  if (komut === 'durum') bitir(durum());
  else if (komut === 'kur' || komut === 'geri-al') {
    if (!oyunMu(oyun)) throw new Sorun(ACIKLAMA.yol);
    if (oyunAcikMi()) throw new Sorun('Oyun açık. Önce oyunu kapatın.');
    bitir({ tamam: true, mesaj: komut === 'kur' ? kur() : geriAl() });
  } else throw new Sorun('kullanım: pencere-kur.mjs durum|kur|geri-al --oyun <klasör> --json');
} catch (e) { ayrinti.push(`HATA: ${e.stack}`); bitir({ tamam: false, hata: cumle(e) }, 1); }
if (komut !== 'durum') try { fs.mkdirSync(VERI, { recursive: true }); fs.appendFileSync(path.join(VERI, 'kurulum.log'), ayrinti.join('\n') + '\n'); } catch { /* günlük yazılamadı: işin sonucu değişmez */ }
