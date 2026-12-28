// script.js
const defaultApiKey = '1dc4cbf81f0accf4fa108820d551dafc'; // کلید پیش‌فرض TMDb
const userTmdbToken = localStorage.getItem('userTmdbToken'); // توکن کاربر
const apiKey = userTmdbToken || defaultApiKey; // اولویت با توکن کاربر
const language = 'fa';
const baseImageUrl = 'https://wsrv.nl/?url=image.tmdb.org/t/p/w500';
const defaultPoster = 'https://freemovieir.github.io/images/default-freemovie-300.png';
const apiClient = window.FreeMovieApi;

// آدرس‌های API TMDb
const apiUrls = {
    now_playing: apiClient.tmdbUrl('trending/movie/week'),
    tv_trending: apiClient.tmdbUrl('trending/tv/week')
};
const escapeHtml = window.FreeMovieUI?.escapeHtml || (s => String(s ?? ''));

// شیء کش برای ذخیره تصاویر
const imageCache = {};

// تابع برای دریافت یا ذخیره تصویر از/در کش
function getCachedImage(id, fetchFunction) {
    if (imageCache[id] && imageCache[id] !== defaultPoster) {
        console.log(`تصویر کش‌شده برای شناسه ${id} بارگذاری شد`);
        return Promise.resolve(imageCache[id]);
    }
    return fetchFunction().then(poster => {
        if (poster !== defaultPoster) {
            imageCache[id] = poster;
            console.log(`تصویر برای شناسه ${id} در کش ذخیره شد`);
        } else {
            console.log(`تصویر پیش‌فرض ${defaultPoster} کش نشد`);
        }
        return poster;
    });
}

let apiKeySwitcher;

async function initializeSwitcher() {
    apiKeySwitcher = await loadApiKeys();
    console.log('سوئیچر کلید API مقداردهی شد');
}

// توابع مدیریت نوار پیشرفت
function startLoadingBar() {
    const loadingBar = document.getElementById('loading-bar');
    if (loadingBar) {
        loadingBar.style.width = '0';
        setTimeout(() => {
            loadingBar.style.width = '30%';
        }, 100);
    }
}

function updateLoadingBar(percentage) {
    const loadingBar = document.getElementById('loading-bar');
    if (loadingBar) {
        loadingBar.style.width = percentage + '%';
    }
}

function finishLoadingBar() {
    const loadingBar = document.getElementById('loading-bar');
    if (loadingBar) {
        loadingBar.style.width = '100%';
        setTimeout(() => {
            loadingBar.style.width = '0';
        }, 300);
    }
}


// --- Homepage Status Badges ---
const HOMEPAGE_STATUS_BADGE_CACHE = new Map();

function homepageBadgeToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function homepageBadgeDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function homepageBadgeGetAllReleaseDates(releaseDatesData) {
  const results = Array.isArray(releaseDatesData?.results) ? releaseDatesData.results : [];
  return results.flatMap(region => {
    const releaseDates = Array.isArray(region?.release_dates) ? region.release_dates : [];
    return releaseDates.map(item => ({
      ...item,
      region: region?.iso_3166_1 || ''
    }));
  });
}

function homepageBadgeHtml(label, variant) {
  const colors = {
    cinema: 'background:#dc2626;color:#fff;border:1px solid rgba(255,255,255,.35);',
    airing: 'background:#2563eb;color:#fff;border:1px solid rgba(255,255,255,.35);',
    soon: 'background:#9333ea;color:#fff;border:1px solid rgba(255,255,255,.35);'
  };

  return `
    <span
      class="homepage-status-badge"
      style="position:absolute;top:8px;right:8px;z-index:20;display:inline-flex;align-items:center;justify-content:center;padding:5px 9px;border-radius:999px;font-size:11px;font-weight:800;line-height:1.2;box-shadow:0 4px 12px rgba(0,0,0,.45);${colors[variant] || colors.soon}"
      title="${label}"
    >${label}</span>
  `;
}

function homepageMovieBadgeFromReleaseDates(releaseDatesData) {
  const today = homepageBadgeToday();
  const releases = homepageBadgeGetAllReleaseDates(releaseDatesData);

  const cinemaTypes = [2, 3];
  const publicTypes = [4, 5, 6];

  const past = releases.filter(item => {
    const d = homepageBadgeDate(item.release_date);
    return d && d <= today;
  });

  const future = releases.filter(item => {
    const d = homepageBadgeDate(item.release_date);
    return d && d > today;
  });

  const hasPastCinema = past.some(item => cinemaTypes.includes(item.type));
  const hasPastPublic = past.some(item => publicTypes.includes(item.type));
  const hasFutureCinema = future.some(item => cinemaTypes.includes(item.type));

  if (hasPastCinema && !hasPastPublic) {
    return homepageBadgeHtml('اکران سینما', 'cinema');
  }

  if (!hasPastPublic && hasFutureCinema) {
    return homepageBadgeHtml('به‌زودی سینما', 'soon');
  }

  return '';
}

function homepageTvBadgeFromDetails(details, item) {
  const today = homepageBadgeToday();
  const firstAirDate = homepageBadgeDate(details?.first_air_date || item?.first_air_date);
  const status = details?.status || '';

  if (firstAirDate && firstAirDate > today) {
    return homepageBadgeHtml('به‌زودی', 'soon');
  }

  if (status === 'Returning Series' || status === 'In Production') {
    return homepageBadgeHtml('در حال پخش', 'airing');
  }

  return '';
}

async function buildHomepageStatusBadge(item, type) {
  if (!item?.id) return '';

  const cacheKey = `${type}:${item.id}`;
  if (HOMEPAGE_STATUS_BADGE_CACHE.has(cacheKey)) {
    return HOMEPAGE_STATUS_BADGE_CACHE.get(cacheKey);
  }

  let badge = '';

  try {
    if (type === 'movie') {
      const url = `https://api.themoviedb.org/3/movie/${item.id}/release_dates?api_key=${apiKey}`;
      const res = await apiClient.request(url);
      if (res.ok) {
        const data = await res.json();
        badge = homepageMovieBadgeFromReleaseDates(data);
      }
    }

    if (type === 'tv') {
      const url = `https://api.themoviedb.org/3/tv/${item.id}?api_key=${apiKey}&language=fa`;
      const res = await apiClient.request(url);
      if (res.ok) {
        const data = await res.json();
        badge = homepageTvBadgeFromDetails(data, item);
      }
    }
  } catch (error) {
    console.warn(`خطا در ساخت badge برای ${type} ${item.id}:`, error.message);
  }

  HOMEPAGE_STATUS_BADGE_CACHE.set(cacheKey, badge);
  return badge;
}

async function fetchAndDisplayContent() {
    const movieContainer = document.getElementById('new-movies');
    const tvContainer = document.getElementById('trending-tv');

    const skeletonHTML = '<div class="skeleton-card"></div>'.repeat(10);
    movieContainer.innerHTML = tvContainer.innerHTML = skeletonHTML;

    try {
        startLoadingBar();

const [movieRes, tvRes] = await Promise.all([
    apiClient.request(apiUrls.now_playing),
    apiClient.request(apiUrls.tv_trending)
]);


        if (!movieRes.ok || !tvRes.ok) throw new Error('خطا در دریافت داده‌ها');

        const [movieData, tvData] = await Promise.all([movieRes.json(), tvRes.json()]);

        movieContainer.innerHTML = tvContainer.innerHTML = '';

        const renderItems = async (items, container, type) => {
            const seenIds = new Set();
            const elements = items.map(item => {
                if (seenIds.has(item.id)) return '';
                seenIds.add(item.id);

                const title = escapeHtml(item.title || item.name || 'نامشخص');
                const rawDate = item.release_date || item.first_air_date || '';
                const year = rawDate ? rawDate.slice(0, 4) : '';
                const rating = item.vote_average ? Number(item.vote_average).toFixed(1) : '';
                const overview = escapeHtml(item.overview ? item.overview.slice(0, 120) + '…' : 'توضیحات موجود نیست');
                const link = `/${type === 'movie' ? 'movie' : 'series'}/index.html?id=${item.id}`;

                // استفاده از پروکسی پایدار تصویر برای دور زدن فیلترینگ و تحریم TMDB با چند لایه Fallback
                const posterPath = item.poster_path;
                const initialPoster = posterPath ? `https://wsrv.nl/?url=image.tmdb.org/t/p/w500${posterPath}` : defaultPoster;
                const fallbackWeserv = posterPath ? `https://images.weserv.nl/?url=image.tmdb.org/t/p/w500${posterPath}` : defaultPoster;
                const fallbackDirect = posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : defaultPoster;
                const onError = `if(this.dataset.s==='3'){this.onerror=null;return;}if(this.dataset.s==='2'){this.dataset.s='3';this.src='${defaultPoster}';return;}if(this.dataset.s==='1'){this.dataset.s='2';this.src='${fallbackDirect}';return;}this.dataset.s='1';this.src='${fallbackWeserv}';`;

                return `
                    <div class="movie-card group" data-badge-type="${type}" data-badge-id="${item.id}">
                        <a href="${link}" class="poster-wrap" aria-label="${title}">
                            <img src="${initialPoster}" alt="پوستر ${title}" loading="lazy" decoding="async" width="500" height="750" referrerpolicy="no-referrer" class="poster-img" onerror="${onError}">
                            <div class="poster-overlay">
                                <p class="overlay-text">${overview}</p>
                                <span class="overlay-btn">مشاهده جزئیات</span>
                            </div>
                        </a>
                        <div class="card-info">
                            <h3 class="card-title" title="${title}">${title}</h3>
                            <div class="card-meta">
                                ${rating ? `<span class="card-rating"><i class="fas fa-star"></i> ${rating}</span>` : '<span></span>'}
                                ${year ? `<span class="card-year">${year}</span>` : ''}
                            </div>
                            <a href="${link}" class="card-btn">مشاهده</a>
                        </div>
                    </div>
                `;
            });
            container.innerHTML = elements.filter(Boolean).join('') || '<div class="state-box">داده‌ای یافت نشد.</div>';
            // Status badges load after first paint; they must not block the cards.
            container.querySelectorAll('[data-badge-id]').forEach(card => {
                const item = items.find(i => String(i.id) === card.dataset.badgeId);
                if (!item) return;
                buildHomepageStatusBadge(item, type).then(badge => {
                    if (badge) card.querySelector('.poster-wrap')?.insertAdjacentHTML('afterbegin', badge);
                }).catch(() => {});
            });
        };

        await Promise.all([
            renderItems(movieData.results || [], movieContainer, 'movie'),
            renderItems(tvData.results || [], tvContainer, 'tv')
        ]);
    } catch (error) {
        console.error('خطا در دریافت داده‌ها:', error);
        const errorHtml = `<div class="state-box"><p>${escapeHtml(error.message || 'اتصال به منبع اطلاعات برقرار نشد.')}</p><button type="button" data-retry-home>تلاش دوباره</button></div>`;
        movieContainer.innerHTML = tvContainer.innerHTML = errorHtml;
        document.querySelectorAll('[data-retry-home]').forEach(btn => btn.addEventListener('click', fetchAndDisplayContent));
    } finally {
        finishLoadingBar();
    }
}

function manageNotification() {
    const notification = document.getElementById('notification');
    const closeButton = document.getElementById('close-notification');
    const supportButton = document.getElementById('support-button');

    if (!notification) {
        console.warn('عنصر notification یافت نشد');
        return;
    }

    if (!localStorage.getItem('notificationClosed')) {
        notification.classList.remove('hidden');
    }

    closeButton?.addEventListener('click', () => {
        notification.classList.add('hidden');
        localStorage.setItem('notificationClosed', 'true');
    });

    supportButton?.addEventListener('click', () => {
        window.open('https://twitter.com/intent/tweet?text=من از فیری مووی حمایت می‌کنم! یک سایت عالی برای تماشای فیلم و سریال: https://b2n.ir/freemovie', '_blank');
    });
}

function manageDisclaimerNotice() {
    const notice = document.getElementById('disclaimer-notice');
    const closeButton = document.getElementById('close-disclaimer');

    if (!notice) {
        console.warn('عنصر disclaimer-notice یافت نشد');
        return;
    }

    if (!localStorage.getItem('disclaimerNoticeClosed')) {
        notice.classList.remove('hidden');
    } else {
        notice.classList.add('hidden');
    }

    if (closeButton && notice) {
        closeButton.addEventListener('click', () => {
        notice.classList.add('hidden');
        localStorage.setItem('disclaimerNoticeClosed', 'true');
    });
}

}

// تابع کمکی برای دانلود تصاویر
function downloadImage(url, filename) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    console.log(`${filename} دانلود شد`);
}

// تابع مدیریت پاپ‌آپ حمایت
function manageSupportPopup() {
    const popup = document.getElementById('support-popup');
    const closeButton = document.getElementById('close-popup');
    const tweetButton = document.getElementById('tweet-support');
    const downloadTwitterButton = document.getElementById('download-twitter');
    const downloadInstagramButton = document.getElementById('download-instagram');

    if (!popup) {
        console.error('عنصر support-popup یافت نشد');
        return;
    }

    console.log('تابع manageSupportPopup اجرا شد');

    popup.classList.add('hidden');

    if (closeButton) {
        closeButton.addEventListener('click', () => {
            popup.classList.add('hidden');
            console.log('پاپ‌آپ بسته شد');
        });
    }

    if (tweetButton) {
        tweetButton.addEventListener('click', () => {
            const tweetText = encodeURIComponent('من از فیری مووی حمایت می‌کنم! یک سایت عالی برای تماشای فیلم و سریال: https://b2n.ir/freemovie');
            window.open(`https://twitter.com/intent/tweet?text=${tweetText}`, '_blank');
            console.log('دکمه توییت کلیک شد');
        });
    }

    if (downloadTwitterButton) {
        downloadTwitterButton.addEventListener('click', () => {
            const twitterImageUrl = 'https://freemovieir.github.io/images/tweet.png';
            downloadImage(twitterImageUrl, 'freemovie-twitter-support.jpg');
        });
    }

    if (downloadInstagramButton) {
        downloadInstagramButton.addEventListener('click', () => {
            const instagramImageUrl = 'https://freemovieir.github.io/images/story.png';
            downloadImage(instagramImageUrl, 'freemovie-instagram-support.jpg');
        });
    }

    popup.addEventListener('click', (event) => {
        if (event.target === popup) {
            popup.classList.add('hidden');
            console.log('پاپ‌آپ با کلیک خارج بسته شد');
        }
    });
}

function manageFabButton() {
    const fab = document.getElementById('fab');
    const fabOptions = document.getElementById('fabOptions');

    if (!fab) {
        console.error('عنصر fab یافت نشد');
        return;
    }
    if (!fabOptions) {
        console.error('عنصر fabOptions یافت نشد');
        return;
    }

    fab.addEventListener('click', function(event) {
        event.stopPropagation();
        console.log('دکمه FAB کلیک شد، وضعیت فعلی hidden:', fabOptions.classList.contains('hidden'));
        fabOptions.classList.toggle('hidden');
        fab.setAttribute('aria-expanded', String(!fabOptions.classList.contains('hidden')));
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            fabOptions.classList.add('hidden');
            fab.setAttribute('aria-expanded', 'false');
        }
    });

    document.addEventListener('click', function(event) {
        if (!fab.contains(event.target) && !fabOptions.contains(event.target)) {
            fabOptions.classList.add('hidden');
            console.log('کلیک خارج از FAB، منو بسته شد');
        }
    });
}

function manageAvailabilityNotice() {
    const notice = document.getElementById('availability-notice');
    const closeButton = document.getElementById('close-availability');

    if (!notice) {
        console.warn('عنصر availability-notice یافت نشد');
        return;
    }

    if (!localStorage.getItem('availabilityNoticeClosed')) {
        notice.classList.remove('hidden');
    } else {
        notice.classList.add('hidden');
    }

    if (closeButton) {
        closeButton.addEventListener('click', () => {
            notice.classList.add('hidden');
            localStorage.setItem('availabilityNoticeClosed', 'true');
            console.log('اطلاعیه بسته شد');
        });
    }
}

// اجرای توابع پس از بارگذاری صفحه
document.addEventListener('DOMContentLoaded', async () => {
    console.log('صفحه بارگذاری شد');
    try {
        // Poster key switcher must never block the homepage content.
        initializeSwitcher().catch(error => console.warn('API key switcher unavailable:', error));
        await fetchAndDisplayContent();
        manageFabButton();
        manageNotification();
        manageDisclaimerNotice();
        manageSupportPopup();
        manageAvailabilityNotice();
    } catch (error) {
        console.error('خطا در بارگذاری اولیه:', error);
    }
});
