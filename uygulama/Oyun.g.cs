using System.Reflection;
[assembly: AssemblyTitle(@"Barony Türkçe Yama")] [assembly: AssemblyProduct(@"Barony Türkçe Yama")] [assembly: AssemblyCompany("Vechiron")]
[assembly: AssemblyVersion("1.0.0.0")] [assembly: AssemblyInformationalVersion("1.0.0")]
namespace TurkceYama { static class Oyun {
  public const string AD = @"Barony", ALT_BASLIK = @"Barony için Türkçe çeviri", STEAM_NO = @"371970", STEAM_KLASORU = @"Barony", KLASOR_TARIFI = @"içinde barony.exe olan",
    KUR_SURESI = @"Birkaç saniye sürer. Bu sırada oyunu açmayın.", BILGI = @"Oyunun İngilizcesinin yerine Türkçe geçer, dil seçmek gerekmez. Steam oyunun dosyalarını yenilerse yazılar İngilizceye dönebilir: bu pencereyi yeniden açıp Kur'a basın. Kaldır'a basınca oyun özgün hâline döner.", GIRIS = @"pencere-kur.mjs",
    NE = @"Türkçe", NEYI = @"Türkçeyi", NE_KUCUK = @"Türkçe", DONECEK = @"oyun yeniden İngilizce olacak.", DONUYOR = @"Oyunun özgün dosyaları geri konuyor.";
  public static readonly string[] ISARET = { @"barony.exe", @"lang/en.txt" };
} }
