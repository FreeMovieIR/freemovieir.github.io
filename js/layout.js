(function (window, document) {
    function getRootPath() {
        return '/';
    }

    function isPathActive(targetPath) {
        const current = window.location.pathname.toLowerCase();
        const target = targetPath.toLowerCase();

        if (target === '/' || target === '/index.html') {
            return current === '/' || current === '/index.html';
        }
        const clean = target.replace(/\/$/, '');
        return current === clean || current.startsWith(clean + '/');
    }

    function initTheme() {
        const saved = localStorage.getItem('theme');
        const isDark = saved ? saved === 'dark' : true;
        if (isDark) {
            document.documentElement.classList.add('dark');
            document.body.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
            document.body.classList.remove('dark');
        }
        updateThemeToggleIcon(isDark);
    }

    function toggleTheme() {
        const isDark = document.documentElement.classList.toggle('dark');
        document.body.classList.toggle('dark', isDark);
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
        updateThemeToggleIcon(isDark);
    }

    function updateThemeToggleIcon(isDark) {
        const btn = document.getElementById('theme-toggle');
        if (!btn) return;
        btn.innerHTML = `<i class="fas fa-${isDark ? 'sun' : 'moon'}" aria-hidden="true"></i>`;
        btn.setAttribute('aria-pressed', String(!isDark));
        btn.setAttribute('aria-label', isDark ? 'روشن کردن تم' : 'تیره کردن تم');
    }

    function renderHeader() {
        // Safe: template contains only hardcoded static markup and no user-supplied input
        const navItems = [
            { href: '/', icon: 'fa-home', label: 'خانه' },
            { href: '/genres/', icon: 'fa-layer-group', label: 'ژانرها' },
            { href: '/series/', icon: 'fa-tv', label: 'سریال‌ها' },
            { href: '/watchlist/', icon: 'fa-bookmark', label: 'واچ‌لیست' },
            { href: '/search/', icon: 'fa-search', label: 'جستجو' },
            { href: '/watch-party/', icon: 'fa-users-viewfinder', label: 'تماشای دونفره' },
            { href: '/settings/', icon: 'fa-cog', label: 'تنظیمات' }
        ];

        const navHtml = navItems.map(item => {
            const active = isPathActive(item.href);
            const activeClass = active ? ' bg-slate-700/70 text-amber-400 font-bold' : '';
            return `<a href="${item.href}" class="nav-link${activeClass}" aria-label="${item.label}" title="${item.label}"${active ? ' aria-current="page"' : ''}><i class="fas ${item.icon}" aria-hidden="true"></i><span class="nav-label">${item.label}</span></a>`;
        }).join('');

        const mobileNavHtml = navItems.map(item => {
            const active = isPathActive(item.href);
            const activeClass = active ? ' bg-slate-700/80 text-amber-400 font-bold' : ' text-slate-200 hover:bg-slate-700/50';
            return `<a href="${item.href}" class="flex items-center gap-3 px-4 py-3 rounded-xl transition${activeClass}"${active ? ' aria-current="page"' : ''}><i class="fas ${item.icon} w-5 text-center" aria-hidden="true"></i><span>${item.label}</span></a>`;
        }).join('');

        const headerHtml = `
            <div class="container mx-auto flex items-center justify-between gap-4 px-3 sm:px-4 h-16">
                <a href="/" class="flex items-center gap-2 shrink-0 select-none z-10">
                    <img src="/logo.png" alt="لوگوی فیری مووی" class="h-8 sm:h-9 w-auto shrink-0">
                    <span class="font-extrabold text-base sm:text-lg text-white whitespace-nowrap">فیری مووی</span>
                </a>
                <nav class="hidden md:flex items-center gap-1 lg:gap-2 min-w-0" aria-label="ناوبری اصلی">
                    ${navHtml}
                </nav>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button id="theme-toggle" class="nav-link" aria-label="تغییر تم" title="تغییر تم" type="button"><i class="fas fa-sun"></i></button>
                    <button id="mobile-menu-toggle" class="nav-link md:hidden" aria-label="باز کردن منو" aria-expanded="false" aria-controls="mobile-nav-menu" title="منو" type="button"><i class="fas fa-bars"></i></button>
                </div>
            </div>
            <nav id="mobile-nav-menu" class="hidden md:hidden border-t border-slate-700/70 bg-slate-900/95 backdrop-blur-md px-3 py-3 space-y-1 shadow-xl" aria-label="منوی موبایل">
                ${mobileNavHtml}
            </nav>
        `;

        let headerEl = document.getElementById('site-header');
        if (!headerEl) {
            headerEl = document.querySelector('header');
        }

        if (headerEl) {
            headerEl.id = 'site-header';
            headerEl.className = 'site-header';
            headerEl.innerHTML = headerHtml;
        } else {
            headerEl = document.createElement('header');
            headerEl.id = 'site-header';
            headerEl.className = 'site-header';
            headerEl.innerHTML = headerHtml;
            document.body.prepend(headerEl);
        }

        const themeBtn = document.getElementById('theme-toggle');
        if (themeBtn) {
            themeBtn.addEventListener('click', toggleTheme);
        }

        const mobileToggle = document.getElementById('mobile-menu-toggle');
        const mobileMenu = document.getElementById('mobile-nav-menu');
        if (mobileToggle && mobileMenu) {
            mobileToggle.addEventListener('click', function () {
                const isOpen = !mobileMenu.classList.toggle('hidden');
                mobileToggle.setAttribute('aria-expanded', String(isOpen));
                mobileToggle.setAttribute('aria-label', isOpen ? 'بستن منو' : 'باز کردن منو');
                mobileToggle.innerHTML = `<i class="fas fa-${isOpen ? 'times' : 'bars'}" aria-hidden="true"></i>`;
            });
        }
    }

    function renderFooter() {
        const footerHtml = `
            <div class="container mx-auto text-center px-4 py-8">
                <a href="/" class="inline-block mb-3">
                    <img src="/logo.png" alt="لوگوی فیری مووی" class="h-10 mx-auto opacity-90">
                </a>
                <p class="text-slate-400 text-sm mb-3">
                    فیری مووی - مرجع اطلاعات و دانلود رایگان فیلم و سریال
                    <br>
                    استفاده از فونت <a href="https://rastikerdar.github.io/vazirmatn/" class="footer-link" target="_blank" rel="noopener">وزیرمتن</a> به یاد صابر راستی کردار
                </p>
                <nav class="flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm mb-4">
                    <a href="/dl/" class="footer-link">دانلود اپلیکیشن</a>
                    <span class="text-slate-600">|</span>
                    <a href="/pulse/" class="footer-link">دانلود منیجر Pulse</a>
                    <span class="text-slate-600">|</span>
                    <a href="/siderow/" class="footer-link">تماشای گروهی SideRow</a>
                    <span class="text-slate-600">|</span>
                    <a href="/developer/" class="footer-link">توسعه‌دهندگان</a>
                    <span class="text-slate-600">|</span>
                    <a href="/about-freemovie/" class="footer-link">درباره فیری مووی</a>
                    <span class="text-slate-600">|</span>
                    <a href="/watch-party/" class="footer-link">تماشای دونفره</a>
                    <span class="text-slate-600">|</span>
                    <a href="/disclaimer/" class="footer-link">سلب مسئولیت</a>
                    <span class="text-slate-600">|</span>
                    <a href="/disclaimer/index-en.html" class="footer-link">DMCA</a>
                </nav>
                <div class="flex justify-center gap-4 text-xl mt-2 mb-4">
                    <a href="https://twitter.com/freemovie_ir" target="_blank" rel="noopener" class="footer-link" aria-label="توییتر"><i class="fab fa-twitter"></i></a>
                    <a href="https://instagram.com/freemovie_ir" target="_blank" rel="noopener" class="footer-link" aria-label="اینستاگرام"><i class="fab fa-instagram"></i></a>
                </div>
                <div class="flex justify-center items-center mt-3">
                    <a href="https://devsponsors.github.io" target="_blank" rel="noopener" class="inline-block transition hover:opacity-80" title="حمایت شده توسط DevSponsors">
                        <img src="https://devsponsors.github.io/assets/badges/sponsor.svg" alt="DevSponsors Badge" class="h-6 mx-auto">
                    </a>
                </div>
            </div>
        `;

        let footerEl = document.getElementById('site-footer');
        if (!footerEl) {
            footerEl = document.querySelector('footer');
        }

        if (footerEl) {
            footerEl.id = 'site-footer';
            footerEl.className = 'site-footer mt-auto';
            footerEl.innerHTML = footerHtml;
        } else {
            footerEl = document.createElement('footer');
            footerEl.id = 'site-footer';
            footerEl.className = 'site-footer mt-auto';
            footerEl.innerHTML = footerHtml;
            document.body.appendChild(footerEl);
        }
    }

    function init() {
        initTheme();
        renderHeader();
        renderFooter();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    window.FreeMovieLayout = {
        renderHeader,
        renderFooter,
        toggleTheme
    };
})(window, document);
