

/**
 * Wire up the floating navigation: mobile drawer, scrim, escape key,
 * and (optionally) scroll-spy for the landing page's in-page anchors.
 */
export function initializeNavigation({ scrollSpy = true } = {}) {
    const hamburger = document.getElementById('hamburger');
    const navMenu = document.querySelector('.nav-menu');
    const navClose = document.getElementById('navClose');
    const navOverlay = document.getElementById('navOverlay');
    const navLinks = document.querySelectorAll('.nav-link');

    function closeMenu() {
        if (!hamburger || !navMenu) return;
        hamburger.classList.remove('active');
        navMenu.classList.remove('active');
        if (navOverlay) navOverlay.classList.remove('active');
        document.body.classList.remove('no-scroll');
        hamburger.setAttribute('aria-expanded', 'false');
    }

    function openMenu() {
        if (!hamburger || !navMenu) return;
        hamburger.classList.add('active');
        navMenu.classList.add('active');
        if (navOverlay) navOverlay.classList.add('active');
        document.body.classList.add('no-scroll');
        hamburger.setAttribute('aria-expanded', 'true');
        if (navClose) navClose.focus();
    }

    if (hamburger && navMenu) {
        hamburger.addEventListener('click', function() {
            if (hamburger.classList.contains('active')) {
                closeMenu();
            } else {
                openMenu();
            }
        });

        navMenu.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', closeMenu);
        });

        if (navClose) {
            navClose.addEventListener('click', closeMenu);
        }

        if (navOverlay) {
            navOverlay.addEventListener('click', closeMenu);
        }

        document.addEventListener('click', function(e) {
            if (!hamburger.contains(e.target) && !navMenu.contains(e.target)) {
                closeMenu();
            }
        });
    }

    if (!scrollSpy) return;

    // Active navigation link highlighting for the landing page.
    function updateActiveNavLink() {
        const sections = document.querySelectorAll('section[id]');
        const scrollPosition = window.scrollY + 100;

        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.clientHeight;
            const sectionId = section.getAttribute('id');
            const correspondingLink = document.querySelector(`.nav-link[href="#${sectionId}"]`);

            if (scrollPosition >= sectionTop && scrollPosition < sectionTop + sectionHeight) {
                navLinks.forEach(link => link.classList.remove('active'));
                if (correspondingLink) {
                    correspondingLink.classList.add('active');
                }
            }
        });
    }

    window.addEventListener('scroll', updateActiveNavLink);
}

/**
 * Hide the navbar while scrolling down; reveal it on the way back up.
 */
export function initializeScrollEffects() {
    const navbar = document.getElementById('navbar');
    if (!navbar) return;

    let lastScrollTop = 0;

    window.addEventListener('scroll', function() {
        const scrollTop = window.pageYOffset || document.documentElement.scrollTop;

        if (scrollTop > lastScrollTop && scrollTop > 50) {
            navbar.style.transform = 'translateY(-200%)';
            document.body.classList.add('nav-hidden');
        } else {
            navbar.style.transform = 'translateY(0)';
            document.body.classList.remove('nav-hidden');
        }

        lastScrollTop = scrollTop;
    });
}

/**
 * Smooth scrolling for same-page anchor links only. Cross-page links such
 * as `index.html#about` keep their normal navigation behavior.
 */
export function initializeSmoothScrolling() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    document.addEventListener('click', function(e) {
        const target = e.target.closest('a[href^="#"]');
        if (!target || target.classList.contains('skip-link')) return;

        const targetId = target.getAttribute('href');
        if (!targetId || targetId === '#') return;

        const targetElement = document.querySelector(targetId);
        if (!targetElement) return;

        e.preventDefault();
        const offsetTop = targetElement.getBoundingClientRect().top + window.scrollY - 80;
        window.scrollTo({
            top: offsetTop,
            behavior: reduceMotion ? 'auto' : 'smooth'
        });

        if (window.location.hash !== targetId) {
            window.history.pushState(null, '', targetId);
        }
    });
}

/**
 * Show the back-to-top button after scrolling and smoothly return to the top.
 */
export function initializeBackToTop() {
    const backToTopButton = document.getElementById('backToTop');
    if (!backToTopButton) return;

    window.addEventListener('scroll', function() {
        if (window.scrollY > 300) {
            backToTopButton.classList.add('visible');
        } else {
            backToTopButton.classList.remove('visible');
        }
    });

    backToTopButton.addEventListener('click', function() {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });
}

/**
 * Skip link, Enter activation for custom controls, and Escape-to-close
 * for the mobile navigation drawer.
 */
export function initializeAccessibility() {
    const skipLink = document.querySelector('.skip-link');
    if (skipLink) {
        skipLink.addEventListener('click', function(e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                target.focus();
                target.scrollIntoView({ behavior: 'smooth' });
            }
        });
    }

    document.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            const target = e.target;
            if (target.classList.contains('project-card') ||
                target.classList.contains('cta-btn')) {
                target.click();
            }
        }

        if (e.key === 'Escape') {
            const hamburger = document.getElementById('hamburger');
            const navMenu = document.querySelector('.nav-menu');
            const navOverlay = document.getElementById('navOverlay');
            if (hamburger && navMenu && navMenu.classList.contains('active')) {
                hamburger.classList.remove('active');
                navMenu.classList.remove('active');
                if (navOverlay) navOverlay.classList.remove('active');
                document.body.classList.remove('no-scroll');
                hamburger.setAttribute('aria-expanded', 'false');
                hamburger.focus();
            }
        }
    });
}

/**
 * Media slots: images with a src fill their box; images without a src keep
 * the decorative placeholder visible. Broken paths are hidden so the
 * placeholder shows through instead of a broken-image icon.
 */
export function initializeMediaSlots() {
    document.querySelectorAll('.media-slot-img').forEach(function(img) {
        if (img.dataset.slotBound === 'true') return;
        img.dataset.slotBound = 'true';

        img.addEventListener('error', function() {
            if (img.getAttribute('src')) img.classList.add('is-missing');
        });

        img.addEventListener('load', function() {
            img.classList.remove('is-missing');
        });

        if (img.getAttribute('src') && img.complete && img.naturalWidth === 0) {
            img.classList.add('is-missing');
        }
    });
}
