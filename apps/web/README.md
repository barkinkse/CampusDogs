# Campus Dogs üye web uygulaması

Node 22.12+ ile bu dizinde `npm ci` çalıştırın. `.env.example` dosyasını `.env.local` olarak kopyalayın ve mevcut Supabase projesinin URL'sini ve public publishable anahtarını girin. `npm run dev` geliştirme sunucusunu, `npm run build` TypeScript denetimini ve üretim derlemesini çalıştırır. `npm run preview` ile dist çıktısını inceleyebilirsiniz.

Vercel'de depo için ayrı bir proje oluşturun. Root Directory olarak `apps/web`, framework olarak Vite, build komutu olarak `npm run build`, çıktı olarak `dist` seçin. İki public ortam değişkenini production ve preview ortamlarına ekleyip derleyin. vercel.json doğrudan açılan profil ve diğer yolları uygulamaya yönlendirir. Jüri QR kodu için üye projesinin production HTTPS adresini kullanın.

Üye istekleri anonim RLS ile çalışır. Gözlem formu member_reports tablosuna dog_id, category, severity ve description ekler. Tarih ve başlangıç durumu veritabanı varsayılanlarından gelir. Admin Paneli aynı tabloyu okur. Uçtan uca kontrol için silme yetkisi olan yöneticiyle test ortamında benzersiz bir açıklama kullanın, panelde köpek, içerik, önem, tarih ve durumu doğrulayın ve yalnızca test satırını kaldırın.

Harita son kayıtlı koordinatı OpenStreetMap üzerinde gösterir. Yakınlık sıralaması tarayıcı konum izniyle yerel olarak hesaplanır. Tasma taraması ve konum güncelleme iOS uygulamasında yapılır.
