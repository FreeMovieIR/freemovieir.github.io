<div align="center">

<img src="./logo.png" alt="FreeMovie Logo" width="128" />

# 🎬 فیری مووی — FreeMovie

**پلتفرم آزاد، متن‌باز و رایگان برای کشف، پخش و دانلود فیلم و سریال — بدون تبلیغات، بدون ثبت‌نام و بدون اشتراک**

[![GitHub Stars](https://img.shields.io/github/stars/FreeMovieIR/freemovieir.github.io?style=flat-square&color=f59e0b&label=Stars)](https://github.com/FreeMovieIR/freemovieir.github.io/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/FreeMovieIR/freemovieir.github.io?style=flat-square&color=fbbf24&label=Forks)](https://github.com/FreeMovieIR/freemovieir.github.io/network/members)
[![Open Issues](https://img.shields.io/github/issues/FreeMovieIR/freemovieir.github.io?style=flat-square&color=334155&label=Issues)](https://github.com/FreeMovieIR/freemovieir.github.io/issues)
[![License: GPL-3.0](https://img.shields.io/github/license/FreeMovieIR/freemovieir.github.io?style=flat-square&color=1e293b&label=License)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-f59e0b?style=flat-square)](https://github.com/FreeMovieIR/freemovieir.github.io/pulls)

<p>
  <a href="https://devsponsors.github.io">
    <img src="https://devsponsors.github.io/assets/badges/sponsor.svg" alt="DevSponsors Badge">
  </a>
</p>

[**ورود به سایت**](https://freemovieir.github.io/) · [**لینک کوتاه**](https://B2n.ir/FreeMovie) · [**طراحی یکپارچه Stitch**](https://stitch.google.com/projects/7017347033150250975) · [**ربات تلگرام**](https://t.me/FreeMovieIRBot) · [**اکوسیستم پروژه‌ها**](#-اکوسیستم-پروژههای-فیری-مووی) · [**مشارکت‌کنندگان**](#-مشارکتکنندگان)

</div>

---

## ✨ فیری مووی چیه؟

**فیری مووی (FreeMovie)** یک پروژه کاملاً **اوپن‌سورس و جامعه‌محور** است که از ترکیب چند وب‌سرویس مختلف ساخته شده تا بدون هیچ هزینه، تبلیغ یا ثبت‌نامی به اطلاعات و لینک‌های فیلم و سریال دسترسی داشته باشید.

- **🆓 همیشه رایگان:** بدون اشتراک، بدون پرداخت و بدون محدودیت.
- **🚫 بدون تبلیغات و ثبت‌نام:** سایت را باز کنید و مستقیم سراغ فیلم و سریال مورد علاقه‌تان بروید.
- **🧩 متن‌باز و قابل میزبانی شخصی:** سورس را کلون کنید و بدون نیاز به فضای ذخیره‌سازی ویدیو، نسخه خودتان را بالا بیاورید.
- **🌐 دسترسی روی همه پلتفرم‌ها:** از وب‌سایت و افزونه مرورگر تا ربات تلگرام، اندروید، تلویزیون هوشمند و ریموت گوشی.

---

## 🍿 امکانات وب‌سایت اصلی

| بخش | توضیح |
|---|---|
| **فیلم، سریال و ژانرها** | مرور سریع ترندها، تازه‌ترین عناوین (`/upcoming/`)، سریال‌های برتر (`/series-top-rated/`)، در حال پخش امروز (`/airing-today-tv-show/`) و دسته‌بندی ژانرها (`/genres/`) |
| **جستجو و جستجوی حرفه‌ای** | پیدا کردن سریع فیلم و سریال از طریق `/search/` و فیلترهای پیشرفته در `/search-pro/` |
| **لیست تماشا و علاقه‌مندی‌ها** | مدیریت فیلم‌ها و سریال‌های ذخیره شده در `/watchlist/` و `/fav/` |
| **پلیر داخلی و دانلود** | دسترسی به صفحه پخش و دریافت لینک‌ها از `/player/`، `/dl/` و `/playsho/` |
| **تماشای دونفره (`Watch Party`)** | ساخت اتاق خصوصی دونفره در `/watch-party/` برای تماشای هم‌زمان لینک مستقیم ویدیو با **Firebase Anonymous Auth**، **Realtime Database**، **HLS.js** و **WebRTC** (بدون میزبانی، ذخیره یا پراکسی کردن ویدیو یا صدای میکروفن) |
| **اتاق‌های عمومی سینما (V2)** | بخش `/watch-party/public/` با چت گروهی، ری‌اکشن ایموجی، مدیریت پیام توسط میزبان، اسلومود سرورمحور و لابی کشف اتاق‌ها (جدا از اتاق خصوصی و قابل کنترل با feature flag) |
| **مدیا گیت‌وی** | سرویس مستقل `services/media-gateway` با پشتیبانی از Docker برای مدیریت جریان‌های مدیا |

---

## 🚀 اکوسیستم پروژه‌های فیری مووی

فیری مووی فقط یک وب‌سایت نیست؛ یک مجموعه کامل از ابزارهای متن‌باز در سازمان [**FreeMovieIR**](https://github.com/FreeMovieIR) است:

| پروژه | پلتفرم / تکنولوژی | توضیحات |
|---|---|---|
| [**freemovieir.github.io**](https://github.com/FreeMovieIR/freemovieir.github.io) | Web · JS / HTML / CSS / Firebase | **وب‌سایت اصلی فیری مووی** — جستجو، کاتالوگ فیلم و سریال، پلیر و تماشای هم‌زمان (Watch Party) |
| [**freemovie-android-tv**](https://github.com/FreeMovieIR/freemovie-android-tv) | Android TV · Kotlin / Compose for TV / Media3 | **اپلیکیشن نیتیو تلویزیون هوشمند و اندروید باکس** — پلیر ExoPlayer، دانلود آفلاین و سرور ریموت محلی |
| [**freemovie-android-tv-remote**](https://github.com/FreeMovieIR/freemovie-android-tv-remote) | Android · Kotlin | **اپ ریموت گوشی برای FreeMovie TV** — کنترل سریع روی Wi-Fi محلی با QR کد و کشف خودکار mDNS |
| [**freemovie-android**](https://github.com/FreeMovieIR/freemovie-android) | Android · Kotlin / Jetpack Compose / Room | **اپلیکیشن اندروید فیری مووی** — مرور فیلم و سریال با معماری MVVM و کش آفلاین |
| [**freemovie-telegram-bot**](https://github.com/FreeMovieIR/freemovie-telegram-bot) | Telegram · JS / Cloudflare Workers | **ربات تلگرام [@FreeMovieIRBot](https://t.me/FreeMovieIRBot)** — جستجوی اینلاین، اطلاعات فارسی از TMDb و ارائه لینک‌های دانلود |
| [**freemovie-frontend-vue**](https://github.com/FreeMovieIR/freemovie-frontend-vue) | Web · Vue 3 / TypeScript / Tailwind | **فرانت‌اند مدرن با Vue 3** — طراحی واکنش‌گرا، پشتیبانی کامل از RTL و مدیریت state با Pinia · [دمو](https://freemovieir.github.io/freemovie-frontend-vue/) |
| [**freemovie-extension**](https://github.com/FreeMovieIR/freemovie-extension) | Browser Extension · Manifest V3 | **افزونه مرورگر فیری مووی** — صفحه تب جدید (New Tab) اختصاصی برای کشف جدیدترین فیلم‌ها و سریال‌ها |
| [**freemovie-extension-chrome**](https://github.com/FreeMovieIR/freemovie-extension-chrome) | Chrome Extension · Manifest V3 | **افزونه لینک‌ساز دانلود** — استخراج خودکار نام فیلم/سریال از هر صفحه وب و تولید لینک دانلود فیری مووی |
| [**BandersnatchInteractive**](https://github.com/FreeMovieIR/BandersnatchInteractive) | Web · HTML5 Video | **پلیر تعاملی Bandersnatch** — تماشای تعاملی قسمت *Bandersnatch* از *Black Mirror* با زیرنویس فارسی و چندزبانه · [دمو](https://freemovieir.github.io/BandersnatchInteractive/) |
| [**OpenTweet**](https://github.com/FreeMovieIR/OpenTweet) | Web · JavaScript | ابزار سبک تحت وب برای نمایش و مدیریت توییت‌ها و بررسی موارد تکراری |
| [**FreeMovieIR**](https://github.com/FreeMovieIR/FreeMovieIR) | GitHub Org Profile | مخزن پروفایل رسمی سازمان **FreeMovieIR** در گیت‌هاب |

---

## 🛠️ اجرا و توسعه محلی

```bash
# کلون کردن پروژه
git clone https://github.com/FreeMovieIR/freemovieir.github.io.git
cd freemovieir.github.io

# نصب وابستگی‌ها
npm install

# اجرای سرور محلی
npm run watch-party:serve
```

### اسکریپت‌های کاربردی

| دستور | کاربرد |
|---|---|
| `npm run watch-party:serve` | اجرای استاتیک پروژه روی `http://127.0.0.1:8080` |
| `npm run watch-party:dev` | راه‌اندازی محیط توسعه Watch Party همراه با Firebase Emulators |
| `npm run watch-party:test` | اجرای تست‌های واحد Watch Party |
| `npm run watch-party:test:e2e` | اجرای تست‌های سرتاسری با Playwright |
| `npm run test:site` | اجرای تست‌های بخش‌های مختلف سایت |
| `npm run pages:build` | ساخت خروجی نهایی در پوشه `dist` |
| `npm run pages:test` | بررسی سلامت خروجی نهایی، کانفیگ و انکودینگ |

> **تنظیمات Watch Party:** برای اجرای محلی این بخش، فایل `watch-party/firebase-config.example.js` را به `watch-party/firebase-config.js` کپی کنید، **Firebase Anonymous Authentication** و **Realtime Database** را فعال کنید و قوانین `firebase/database.rules.json` را deploy نمایید. مستندات کامل در `watch-party/README.md` و `firebase/README.md` قرار دارد.

---

## ⚠️ چند نکته مهم

- **عدم میزبانی فایل‌ها:** فیری مووی هیچ فایل ویدیویی یا صدای میکروفنی را میزبانی، ذخیره یا پراکسی نمی‌کند؛ اطلاعات و لینک‌ها از منابع مختلف تجمیع می‌شوند.
- **خطای ۴۰۴ روی بعضی لینک‌ها:** به دلیل تنوع منابع، ممکن است لینک برخی فیلم‌ها یا سریال‌ها هنوز در دسترس نباشد؛ همواره در حال افزودن منابع جدید و پایدارتر هستیم.
- **مستندات سلب مسئولیت:** جزئیات حقوقی و توضیح بیشتر در صفحه `/disclaimer/` سایت موجود است.

---

## 🤝 مشارکت‌کنندگان

این پروژه با عشق، زمان و کدهای این عزیزان ساخته شده و هر روز بهتر می‌شود. از تک‌تک مشارکت‌کنندگان صمیمانه سپاسگزاریم! ❤️

### مشارکت‌کنندگان وب‌سایت اصلی (`freemovieir.github.io`)

| | | | |
| :---: | :---: | :---: | :---: |
| <a href="https://github.com/arminJavaan"><img src="https://avatars.githubusercontent.com/u/186399251?v=4" width="72" style="border-radius:50%" alt="arminJavaan"/><br/><sub><b>Armin Javan</b></sub></a><br/><sub>`@arminJavaan`</sub> | <a href="https://github.com/m4tinbeigi-official"><img src="https://avatars.githubusercontent.com/u/101627789?v=4" width="72" style="border-radius:50%" alt="m4tinbeigi-official"/><br/><sub><b>Rick Sanchez</b></sub></a><br/><sub>`@m4tinbeigi-official`</sub> | <a href="https://github.com/AryanpAzadeh"><img src="https://avatars.githubusercontent.com/u/56971831?v=4" width="72" style="border-radius:50%" alt="AryanpAzadeh"/><br/><sub><b>AryaAzadeh</b></sub></a><br/><sub>`@AryanpAzadeh`</sub> | <a href="https://github.com/Kamandlou"><img src="https://avatars.githubusercontent.com/u/77993374?v=4" width="72" style="border-radius:50%" alt="Kamandlou"/><br/><sub><b>Amir Hossein Kamandlou</b></sub></a><br/><sub>`@Kamandlou`</sub> |
| <a href="https://github.com/Mhp23"><img src="https://avatars.githubusercontent.com/u/52624436?v=4" width="72" style="border-radius:50%" alt="Mhp23"/><br/><sub><b>Hossein Pousti</b></sub></a><br/><sub>`@Mhp23`</sub> | <a href="https://github.com/Freedom-Guard-Net"><img src="https://avatars.githubusercontent.com/u/118625619?v=4" width="72" style="border-radius:50%" alt="Freedom-Guard-Net"/><br/><sub><b>Freedom Guard</b></sub></a><br/><sub>`@Freedom-Guard-Net`</sub> | <a href="https://github.com/Imiharila"><img src="https://avatars.githubusercontent.com/u/189226337?v=4" width="72" style="border-radius:50%" alt="Imiharila"/><br/><sub><b>Ali</b></sub></a><br/><sub>`@Imiharila`</sub> | <a href="https://github.com/thea1y"><img src="https://avatars.githubusercontent.com/u/204617395?v=4" width="72" style="border-radius:50%" alt="thea1y"/><br/><sub><b>Ali Mosaferati</b></sub></a><br/><sub>`@thea1y`</sub> |
| <a href="https://github.com/ari23yan"><img src="https://avatars.githubusercontent.com/u/100488798?v=4" width="72" style="border-radius:50%" alt="ari23yan"/><br/><sub><b>Ariyan Rahmani</b></sub></a><br/><sub>`@ari23yan`</sub> | <a href="https://github.com/TheyCallMeZamani"><img src="https://avatars.githubusercontent.com/u/8660235?v=4" width="72" style="border-radius:50%" alt="TheyCallMeZamani"/><br/><sub><b>Xamani</b></sub></a><br/><sub>`@TheyCallMeZamani`</sub> | <a href="https://github.com/Uabuan"><img src="https://avatars.githubusercontent.com/u/242695122?v=4" width="72" style="border-radius:50%" alt="Uabuan"/><br/><sub><b>Uabuan</b></sub></a><br/><sub>`@Uabuan`</sub> | |

### مشارکت‌کنندگان دیگر پروژه‌های اکوسیستم FreeMovieIR

| توسعه‌دهنده | پروژه |
|---|---|
| [**sohseyedi** (`@sohseyedi-web`)](https://github.com/sohseyedi-web) | [`freemovie-frontend-vue`](https://github.com/FreeMovieIR/freemovie-frontend-vue) |
| [**Binary Beast** (`@binaryb3ast`)](https://github.com/binaryb3ast) | [`freemovie-android`](https://github.com/FreeMovieIR/freemovie-android) |
| [**AmirArani** (`@AmirArani`)](https://github.com/AmirArani) | [`freemovie-android-tv`](https://github.com/FreeMovieIR/freemovie-android-tv) |

<p align="center">
  <a href="https://github.com/FreeMovieIR/freemovieir.github.io/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=FreeMovieIR/freemovieir.github.io" alt="Contributors Graph" />
  </a>
</p>

### چطور مشارکت کنیم؟

از هر نوع مشارکتی در کد، طراحی UI/UX، گزارش باگ، بهبود مستندات یا معرفی منابع جدید استقبال می‌کنیم:

1. ریپازیتوری را **Fork** کنید.
2. یک شاخه جدید بسازید (`git checkout -b feature/my-feature`).
3. تغییرات را تست و کامیت کنید.
4. یک **Pull Request** ثبت کنید!

---

## 🌐 لینک‌ها و شبکه‌های اجتماعی

- 🌐 **وب‌سایت اصلی (GitHub Pages):** [freemovieir.github.io](https://freemovieir.github.io/)
- 🔗 **لینک کوتاه سایت:** [B2n.ir/FreeMovie](https://B2n.ir/FreeMovie)
- 💻 **سازمان گیت‌هاب:** [github.com/FreeMovieIR](https://github.com/FreeMovieIR)
- 📣 **کانال تلگرام:** [@FreeMoviez_IR](https://t.me/FreeMoviez_IR)
- 🤖 **ربات تلگرام:** [@FreeMovieIRBot](https://t.me/FreeMovieIRBot)
- 📢 **توییتر (X):** [@FreeMovie_IR](https://twitter.com/FreeMovie_IR)
- 📸 **اینستاگرام:** [@FreeMovie_IR](https://instagram.com/FreeMovie_IR)

---

## 📄 لایسنس

این پروژه تحت لایسنس **[GPL-3.0](LICENSE)** منتشر شده است — آزاد برای استفاده، مطالعه، تغییر و اشتراک‌گذاری با حفظ متن‌باز بودن.

<div align="center">

ساخته‌شده با ❤️ توسط جامعه متن‌باز **FreeMovieIR** — همه‌چیز برای شماست!

</div>
