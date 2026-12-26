# Corpus

> Personal & social video game tracker for you and your friends.

Corpus is a personal game journal and social library. This branch runs on the web, installs as a PWA and packages the same TypeScript client for Android with Capacitor. Device acceptance is tracked in [MIGRATION_TRACKER.md](MIGRATION_TRACKER.md).

It combines a personal game journal with a closed social layer for your group, enriches everything automatically with data from IGDB and Stash, and wraps it all in an extensive gamification system that rewards you for playing and discovering.

---

## Features

### Library & Collections
- Track every game with statuses: **Playing, To Play, Beaten, Wishlist, Abandoned, On Hold**
- **Physical Shelf & Multi-Platform Tracking:** Track which console/platform editions you own with custom spine & box art rendering per platform family
- **Custom Collections & Ranked Lists:** Organize games into custom groups or numbered rankings (`Top 10`, sagas, thematic lists) with per-game notes
- Auto-populated covers, release dates, completion times, and genres from **IGDB**
- Saga progress tracker grouped by IGDB collection
- **Import Data:** Import your game history from CSV, Stash JSON/HAR or Steam.

### Reviews & Social
- Overall score + per-category breakdown (Gameplay, Soundtrack, …)
- Free-text comments with attached photos (via Supabase Storage)
- Like and comment on your friends' reviews
- Co-op partner linking: record who you played it with
- **"Who has it?"** — see instantly which friends own or have played a game
- Real-time activity feed via **Supabase Realtime**
- **Search Friends** and view their profiles directly.
- **Game Journal:** Keep track of your daily gaming sessions on your profile.

### Gamification & Achievements
- Robust XP and level system calculated securely on the database level via PostgreSQL Triggers.
- Meta achievements (app usage) and game milestones.
- **42 Franchises and Sagas Tracked:** Achievements based on the number of games you have completed from franchises and series such as *Kojima Productions, FromSoftware, Nintendo, Rockstar, Yakuza, Persona, Xenoblade, Zelda*, etc.

### Community & Discovery
- **Stash Reviews:** Synced automatically in the background via Edge Functions and `pg_cron` to show external community opinions.
- **Active Bundles:** Integrates with Barter/IGDB to show active game bundles automatically synced every 4 hours.
- Hall of Fame (pin up to 5 games) and visual Genre Map.

---

## Stack & Architecture

| Layer | Technology |
|-------|-----------|
| Frontend | React, TypeScript, Vite, Workbox and Capacitor |
| Backend / DB | Supabase (PostgreSQL + Realtime + Storage + pg_cron) |
| DevOps & Schema | Supabase CLI Migrations & Modular SQL Schema |
| Cloud logic | Supabase Edge Functions (Deno / TypeScript) |
| Local storage | IndexedDB, web storage, Capacitor Preferences and Android Keystore |
| Game metadata | IGDB API |
| Community reviews | Stash (public HTML scraping via pg_cron) |
| Bundles Sync | Barter API (via pg_cron) |

**Cost: $0.** Everything runs on free tiers sized for small personal projects.

---

## Roadmap

| Phase | Name | Status |
|-------|------|--------|
| 0 | Foundation | ✅ Completed |
| 1 | Core library | ✅ Completed |
| 2 | Real metadata (IGDB) | ✅ Completed |
| 3 | Reviews (Scores, photos, comments) | ✅ Completed |
| 4 | Profile (Avatar, Hall of Fame) | ✅ Completed |
| 5 | Social (Friends, Activity Feed, Likes) | ✅ Completed |
| 6 | Community (Stash scraper) | ✅ Completed |
| 7 | Discovery (Active Bundles, Genre Map) | ✅ Completed |
| 8 | Gamification (42 Sagas, XP, Triggers) | ✅ Completed |
| 9 | PWA and Android | Device validation pending |

---

## Database schema (overview)

```text
users                      id, username, avatar_url, banner_url, xp, level
games                      igdb_id (PK), title, cover_url, release_date, genres, hltb_time
user_games                 user_id, game_id, status, updated_at
reviews                    id, user_id, game_id, rating, rating_*, comment, image_urls
review_comments            id, review_id, user_id, comment, image_url
review_likes               review_id, user_id
social_friends             user_id_1, user_id_2, status
activity_feed              id, user_id, action_type, game_id, metadata
stash_community_reviews    game_id, user_name_original, review_text, rating
active_bundles             id, title, store_name, url, end_date, tiers
achievements               id, name, category, xp_reward, rarity
user_achievements          user_id, achievement_id
```

## Infrastructure

Corpus maintains a highly robust Supabase backend. All schema changes, storage buckets (`avatars`, `banners`, `user_uploads`), and background tasks (`pg_cron`) are strictly tracked using **Supabase CLI Migrations** (`supabase/migrations`). The public schema documentation is auto-generated and modularized in `supabase/schema/`.

---

## Cliente TypeScript

Usa Node 24 y el lockfile de npm desde la raíz de la rama. Para el desarrollo local copia `.env.local.example` a `.env.local` solo si aún no existe. Rellena la URL y la clave pública de Supabase del mismo proyecto. El catálogo llama al proxy del backend. Los secretos de IGDB, Steam y las credenciales de servidor nunca deben ir en variables `VITE_*`.

```sh
npm ci
npm run dev
```

La ruta `/design` conserva la guía interactiva. Para revisar instalación y avisos usa `npm run build` seguido de `npm run preview`. Los ajustes contienen las instrucciones para instalar la PWA. En iPhone, abre la aplicación desde el icono añadido a Inicio antes de habilitar los avisos.

### Verificación local

```sh
npm run typecheck
npm run lint
npm run test:coverage
npm run test:sql
npx playwright install chromium webkit firefox
npm run test:e2e
npm run test:performance
node scripts/hosting-fixture.mjs
npm run verify:build
```

Los navegadores de prueba utilizan los puertos locales 4173 y 4174. Las pruebas SQL se ejecutan en PostgreSQL en memoria. El [registro de migración](MIGRATION_TRACKER.md) detalla las exclusiones y la diferencia temporal en la prueba de publicaciones. Para ejecutar la versión original usa `npm run test:sql -- --original`. El comando de hosting con fixtures sirve solo para validar el build. Genera un sitio con un backend ficticio y una huella ficticia.

### Despliegue en Vercel

`vercel.json` ejecuta `npm ci` y `npm run build:hosting`. La salida es `dist/`. El build requiere estas variables de entorno públicas del proyecto. También admite los mismos nombres con prefijo `VITE_`, que tienen prioridad.

- `SUPABASE_URL` y `SUPABASE_ANON_KEY`
- `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID` y `FIREBASE_VAPID_KEY`

`APP_REDIRECT_URL` permite cambiar el retorno HTTPS de Auth. Debe estar admitido en Supabase. Para los App Links, proporciona en `ANDROID_APP_LINKS_SHA256` las huellas SHA-256 de los certificados de distribución que firmaron los APK instalados, con pares hexadecimales separados por dos puntos y una coma entre huellas. Verifica la firma de distribución si usas Play App Signing. Si la variable falta, el build omite `/.well-known/assetlinks.json`.

`npm run verify:build` analiza las funciones, el service worker, el precaché, el tamaño de entrada y los archivos públicos de rastreo. Escribe las sumas fuera del directorio público en `artifacts/web-SHA256SUMS.txt`.

Tras desplegar esa misma compilación, `npm run verify:build -- https://corpus-games.vercel.app` comprueba también la indexación de `/` e `/inicio` y contrasta el tipo y el contenido de `robots.txt`, `llms.txt`, `/.well-known/ard.json` y el manifiesto web con `dist/`. Para medir SEO en PageSpeed usa el dominio de producción. El túnel temporal de iPhone añade `X-Robots-Tag: none` y modifica `robots.txt`.

### Android

Con Java 21 y Android SDK 36, configura la ubicación del SDK en `android/local.properties` o `ANDROID_HOME`. Usa `android/app/google-services.json` del paquete `com.rafaelcasado.corpus.corpus`. La firma de distribución se lee de `android/key.properties`. Ninguno de estos archivos pertenece al repositorio.

```sh
npm run android:sync
npm run android:debug
npm run android:release
```

La sincronización recompila `dist/` para Android y copia los recursos al proyecto nativo. Ejecuta de nuevo el build web antes de servirlo. El APK y el AAB se generan en `android/app/build/outputs/`. El workflow de release comprueba firma, versión y sumas antes de empaquetarlos.

#### Pruebas dentro de Android

Usa un emulador de pruebas con el tema en «Sistema», sin sesión iniciada y sin otros dispositivos conectados. El APK de depuración comparte el identificador de la aplicación publicada. En una copia de pruebas, usa el `google-services.json` ficticio de [CI](.github/workflows/ci.yml). Estos comandos se ejecutan desde la raíz en Windows.

```powershell
npm.cmd run android:sync -- --fixture
.\android\gradlew.bat -p android :app:connectedDebugAndroidTest
```

La suite comprueba la apertura de enlaces, Atrás, la reanudación del formulario, el tema del sistema, el canal de notificaciones y el traslado de una sesión ficticia de Flutter a Android Keystore. El informe queda en `android/app/build/reports/androidTests/connected/`. Con `--fixture` las API apuntan a dominios de prueba. Las respuestas de red de Playwright solo están disponibles en las pruebas de navegador.

### Ensayo local de vuelta a Flutter

Usa el build web de referencia de `dc37f8b`, generado en otro checkout con la configuración de prueba. Tras compilar el cliente TypeScript, ejecuta `node scripts/prepare-rollback.mjs RUTA_AL_BUILD_WEB_FLUTTER`. El script crea una copia independiente en `artifacts/` que retira el worker raíz y sus cachés. Pasa la ruta que imprime a `node tests/performance/rollback.mjs RUTA_DE_LA_COPIA` para ensayar el cambio en Chromium sin publicar nada. Conserva los cambios de usuario aún sin sincronizar antes de un corte real. Android requiere otro APK firmado con el mismo certificado y un código de versión superior al instalado.

---

## Disclaimer

**Educational & Personal Use Only.**  
The community data features in this application (such as the Stash reviews scraper) are built strictly for academic and personal purposes. Corpus is a private hobby project. There is absolutely no intent to commercialize, monetize, distribute, or promote this application in any way.

---

## License

Private project. All rights reserved.
