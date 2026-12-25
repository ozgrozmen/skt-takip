# SKT Takip — Son Kullanma Tarihi Takip & Akıllı Tarif Uygulaması

Marketten alınan ürünlerin son kullanma tarihini (SKT / TETT) **fotoğraftan OCR**, **barkod tarama** veya **manuel giriş** ile takip eden; **son 2 gün kala bildirim** gönderen ve yaklaşan ürünlere göre **yemek tarifi önerileri** sunan canlıya hazır mobil + backend projesi.

## Mimari

- **`mobile/`**: React Native + Expo (TypeScript) — Kamera (barkod + fotoğraf), ücretsiz OCR & manuel SKT düzeltme, yerel + push bildirimler (`expo-notifications`), dolap yönetimi ve tarif önerileri.
- **`backend/`**: Node.js + Express + TypeScript + Prisma + PostgreSQL — JWT kimlik doğrulama, barkod önbelleği + Open Food Facts entegrasyonu, Gemini ile fotoğraftan SKT okuma, `node-cron` 2 gün kala bildirim servisi ve katalog tabanlı tarif eşleştirme.
- **`docker-compose.yml`**: PostgreSQL 16 + Backend API için canlıya ve yerelde çalışmaya hazır konteyner kurulumu.

---

## Hızlı Kurulum (Yerel Geliştirme)

### 1. Veritabanını (PostgreSQL) Başlatma

Docker ile tek komutta PostgreSQL başlatabilirsiniz:

```bash
docker compose up -d postgres
```

> Docker kullanmıyorsanız yerel veya bulut (Supabase / Neon / Railway) PostgreSQL bağlantı adresinizi `backend/.env` içindeki `DATABASE_URL` alanına yazabilirsiniz.

### 2. Backend Kurulumu ve Veritabanı Migrasyonu

```bash
cd backend
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed
npm run dev
```

API varsayılan olarak `http://localhost:4000` adresinde çalışır (`GET /health`).

### 3. Mobil Uygulamayı Çalıştırma

```bash
cd mobile
npm install
npx expo start
```

Telefonunuzdaki **Expo Go** uygulaması ile QR kodu okutabilirsiniz.
> **Önemli:** Gerçek telefonda yerel backend'e bağlanmak için mobil uygulamadaki Giriş / Ayarlar ekranından sunucu adresini bilgisayarınızın yerel IP adresi olarak girin (örn. `http://192.168.1.42:4000`) veya `mobile/.env` dosyasına `EXPO_PUBLIC_API_URL` tanımlayın.

---

## Canlıya Alma (Production Deployment)

### A. Backend & PostgreSQL (Railway / Render / VPS + Docker)

1. **Docker Compose ile VPS'e deploy:**
   - Sunucuda `.env` oluşturup güçlü `POSTGRES_PASSWORD` ve `JWT_SECRET` tanımlayın.
   - `docker compose up -d --build` komutunu çalıştırın.
   - İlk kurulumda tarif kataloğunu yüklemek için:
     ```bash
     docker compose exec backend npx prisma db push
     docker compose exec backend npm run prisma:seed
     ```
2. **Railway / Render / Neon:**
   - PostgreSQL veritabanı oluşturun ve `DATABASE_URL` ortam değişkenini bağlayın.
   - Build komutu: `npm install && npx prisma generate && npm run build`
   - Start komutu: `npx prisma db push && npm run start`
   - Fotoğraf OCR için backend/.env içinde GEMINI_API_KEY tanımlayın. GEMINI_MODEL boşsa gemini-3.1-flash-lite kullanılır. Fotoğraflar JPEG olarak Google Gemini API’ye gönderilir. Kota hatasında, anahtar yoksa veya tarih net okunamazsa tarihi elle girin.
   - Tarifler katalogdan seçilir. Zorunlu malzemelerin en az yarısı dolapta olmalıdır. Yeni tarifleri yüklemek için backend dizininde tekrar npm run prisma:seed çalıştırabilirsiniz.

### B. Mobil Uygulama (Expo EAS Build -> Play Store / App Store)

1. `mobile/app.json` içindeki `extra.eas.projectId` ve paket adlarını (`com.skttakip.app`) kendi hesabınıza göre güncelleyin.
2. `EXPO_PUBLIC_API_URL=https://api.alanadiniz.com` değerini EAS secret veya `.env` olarak ayarlayın.
3. Build alın:
   ```bash
   cd mobile
   npx eas build --platform android --profile preview   # APK test için
   npx eas build --platform all --profile production    # Mağaza yayını için
   ```
