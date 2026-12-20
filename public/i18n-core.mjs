// Pure UI translation. Asset identifiers, numeric formats and stored data are unchanged.
export function createTranslator(dictionary) {
  const normalized = new Map(Object.entries(dictionary).map(([key,value])=>[key.replace(/\s+/g,' ').trim(),value]));
  const uppercase = new Map([...normalized].map(([key,value])=>[key.toUpperCase(),value.toUpperCase()]));
  return function translate(input) {
    if(typeof input!=='string'||!input.trim())return input;
    const key=input.replace(/\s+/g,' ').trim();
    let result=normalized.get(key);
    if(!result&&key===key.toUpperCase())result=uppercase.get(key);
    if(!result){
      const patterns=[
        [/^Selamat pagi, (.+)\.$/,'Good morning, $1.'],[/^Selamat siang, (.+)\.$/,'Good afternoon, $1.'],[/^Selamat sore, (.+)\.$/,'Good afternoon, $1.'],[/^Selamat malam, (.+)\.$/,'Good evening, $1.'],
        [/^(\d[\d.,]*) lembar$/,'$1 shares'],[/^(\d[\d.,]*) gram$/,'$1 grams'],[/^(\d+) aset aktif$/,'$1 active assets'],[/^(\d+) aset$/,'$1 assets'],[/^(\d+) catatan$/,'$1 records'],[/^(\d+) masuk$/,'$1 in'],[/^(\d+) keluar$/,'$1 out'],[/^(\d+) transaksi penjualan$/,'$1 sales'],
        [/^Harga per (.+)$/,'Price per $1'],[/^Email untuk masuk: (.+)$/,'Sign-in email: $1'],[/^Login terakhir: (.+)$/,'Last sign-in: $1'],[/^Akun dibuat (.+)$/,'Account created $1'],[/^Buka menu akun (.+)$/,'Open account menu for $1'],[/^Ubah profil (.+)$/,'Edit profile for $1'],
        [/^(\d+) aset · menampilkan (\d+), ketik pencarian untuk mempersempit$/,'$1 assets · showing $2, type to narrow your search'],[/^(\d+) aset · (\d+) pilihan$/,'$1 assets · $2 options']
      ];
      for(const [pattern,replacement] of patterns)if(pattern.test(key)){result=key.replace(pattern,replacement);break;}
    }
    if(!result&&/^(?:Bursa|Prapembukaan|Prapenutupan|Pascapenutupan|Pencocokan|Istirahat bursa)/.test(key)){
      let next=key;for(const [source,target] of normalized)if(next.startsWith(source)){next=target+next.slice(source.length);break;}
      next=next.replace('Istirahat bursa · jeda siang · sesi II','Market break · lunch · session II').replace(' · status sesi otomatis 15 detik · harga setiap 5 menit',' · session status every 15 seconds · prices every 5 minutes');
      if(next!==key)result=next;
    }
    if(!result&&/^(?:Tersimpan · )?(?:Yahoo Finance|Indodax|CoinGecko)/.test(key))result=key.replace(/^Tersimpan · /,'Saved · ').replace('dapat tertunda','may be delayed').replace('otomatis 5 menit','every 5 minutes').replace('menunggu pembaruan','waiting for an update');
    if(!result&&/^Sidaps Portfolio · Mode demo ·/.test(key))result=key.replace('Mode demo · perubahan tidak disimpan','Demo mode · changes are not saved');
    if(!result&&/^(?:Tambah pembelian|Catat penjualan) · /.test(key))result=key.replace(/^Tambah pembelian/,'Record purchase').replace(/^Catat penjualan/,'Record sale');
    if(!result&&/^Kepemilikan setelah pembelian: /.test(key))result=key.replace('Kepemilikan setelah pembelian: ','Holdings after purchase: ').replace(' · Total modal: ',' · Total invested capital: ').replace(/ lembar(?= ·)/,' shares').replace(/ gram(?= ·)/,' grams');
    if(!result&&/^Tersedia .+ · Sisa setelah penjualan .+ · Modal dilepas /.test(key))result=key.replace(/^Tersedia /,'Available ').replace(' · Sisa setelah penjualan ',' · Remaining after sale ').replace(' · Modal dilepas ',' · Released capital ').replace(' · Profit/loss penjualan ',' · Realized profit/loss ').replace(/ lembar(?= ·)/g,' shares').replace(/ gram(?= ·)/g,' grams');
    if(!result&&/^JUMLAH DIJUAL \(/.test(key))result=key.replace('JUMLAH DIJUAL','UNITS TO SELL').replace('LEMBAR','SHARES').replace('GRAM','GRAMS');
    if(!result)return input;
    return input.slice(0,input.indexOf(input.trimStart()))+result+input.slice(input.trimEnd().length);
  };
}
