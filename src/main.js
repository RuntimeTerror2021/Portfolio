/*

TABLE OF CONTENTS:
1. DOM Content Loaded Event
2. Projects Sticky Scroller
3. Hero Section Effects
4. Skills Animation
5. Form Handling & Validation
6. Intersection Observer
7. Utility Functions

Shared navigation, scroll chrome, and accessibility helpers live in
site.js and are imported at the top of this file.
==============================================
*/

import { app as firebase, analytics } from './firebase-config.js';
import { logEvent } from 'firebase/analytics';
import { animate, inView, scroll, stagger } from 'motion';
import {
    initializeNavigation,
    initializeScrollEffects,
    initializeSmoothScrolling,
    initializeBackToTop,
    initializeAccessibility,
    initializeMediaSlots
} from './site.js';




// =========== 1. DOM Content Loaded Event ===========
document.addEventListener('DOMContentLoaded', function() {
    // Initialize all functionality when DOM is ready
    if (window.location.hostname === "aaryan-soni.web.app" || window.location.hostname === "aaryan-soni.firebaseapp.com") {
        window.location.href = "https://aasoni.dev" + window.location.pathname + window.location.search;
    }

    initializeNavigation();
    initializeScrollEffects();
    initializeHeroEffects();
    initializeProjectsScroller();
    initializeSkillsAnimation();
    initializeFormHandling();
    initializeSmoothScrolling();
    initializeScrollAnimations();
    initializeBackToTop();
    initializeAccessibility();
    initializeMediaSlots();
    initializeBlogPreview();

    loadServiceSelection();
});

// Navigation and scroll chrome live in site.js so every page shares them.

// =========== 2. Projects Sticky Scroller ===========
function initializeProjectsScroller() {
    const scroller = document.querySelector('[data-projects-scroller]');
    const sticky = document.querySelector('[data-projects-sticky]');
    const track = document.querySelector('[data-projects-track]');
    const prevBtn = document.querySelector('[data-projects-prev]');
    const nextBtn = document.querySelector('[data-projects-next]');

    if (!scroller || !sticky || !track || !prevBtn || !nextBtn) return;

    // Respect reduced motion: CSS falls back to a wrapping vertical layout
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduceMotion.matches) return;

    // Mobile: CSS stacks the cards vertically, so the scroll-linked
    // horizontal driver (main-thread janky on iOS Safari) is skipped.
    const mobile = window.matchMedia('(max-width: 768px)');
    if (mobile.matches) return;

    const cards = Array.from(track.children);
    const count = cards.length;
    if (count === 0) return;

    let currentIndex = 0;
    let maxTrackX = 0;
    let cardOffsets = [];
    let stickyTop = 0;
    let scrollDistance = 0;
    let trackAnim = null;
    let scrollEndTimer = null;

    function measure() {
        const rail = sticky.querySelector('.projects-scroller');
        const scrollerRect = rail.getBoundingClientRect();
        const stickyRect = sticky.getBoundingClientRect();
        // Visible track window: from the track's start (container edge)
        // to the sticky viewport's right clip edge.
        const windowWidth = stickyRect.right - scrollerRect.left;
        // Center of the viewport relative to the track's start.
        const viewportCenter = (stickyRect.left + stickyRect.right) / 2 - scrollerRect.left;
        // Extra scroll padding so the last card's center can reach the
        // viewport center instead of stopping at the right clip edge.
        const lastCard = cards[count - 1];
        const lastCardCenter = lastCard.offsetLeft + lastCard.offsetWidth / 2;
        const centeredMax = Math.max(0, lastCardCenter - viewportCenter);
        maxTrackX = Math.max(track.scrollWidth - windowWidth, centeredMax);
        // Evenly distribute snap positions across the full scroll range so
        // every card is reachable and the last card can be centered.
        cardOffsets = cards.map((_, index) => (
            count > 1 ? (maxTrackX * index) / (count - 1) : 0
        ));
        // Anchor of the sticky's scroll range. Measured from the non-sticky
        // wrapper so it is correct regardless of the current scroll position:
        // sticky.getBoundingClientRect().top clamps to 0 while pinned, which
        // would otherwise corrupt the anchor when re-measured mid-scroll.
        stickyTop = scroller.getBoundingClientRect().top + window.scrollY;
        scrollDistance = Math.max(0, scroller.offsetHeight - window.innerHeight);
    }

    // Read the track's current rendered offset straight from the applied
    // transform, regardless of which animation set it.
    function currentTrackX() {
        const match = track.style.transform.match(/translate(?:3d|X)\(\s*(-?[\d.]+)px/);
        return match ? parseFloat(match[1]) : 0;
    }

    function applyX(x) {
        const clamped = Math.min(0, Math.max(-maxTrackX, x));
        track.style.transform = `translate3d(${clamped}px, 0, 0)`;
    }

    function nearestIndex(x) {
        const abs = Math.abs(x);
        let best = 0;
        let bestDist = Infinity;
        cardOffsets.forEach((offset, index) => {
            const dist = Math.abs(abs - offset);
            if (dist < bestDist) {
                bestDist = dist;
                best = index;
            }
        });
        return best;
    }

    function updateArrows() {
        prevBtn.disabled = currentIndex === 0;
        nextBtn.disabled = currentIndex === count - 1;
    }

    function updateActive() {
        cards.forEach((card, index) => card.classList.toggle('is-active', index === currentIndex));
    }

    function goToIndex(index, syncScroll = false) {
        index = Math.min(Math.max(0, index), count - 1);
        currentIndex = index;
        updateArrows();
        updateActive();

        const targetX = -cardOffsets[index];

        // Animate the track only: the sticky viewport never scrolls away and
        // the cards slide at a controlled pace.
        if (trackAnim) trackAnim.stop();
        trackAnim = animate(track, { x: targetX }, {
            duration: 0.45,
            ease: 'easeOut',
            onComplete: () => {
                trackAnim = null;
                // For explicit arrow/keyboard navigation, keep the page scroll
                // in sync with the animated card so the wheel position and the
                // track never diverge. While pinned the sticky fills the
                // viewport, so this jump is invisible; it is also clamped to
                // the section's scroll range so it can never overshoot. Use
                // 'instant' — the site's CSS scroll-behavior:smooth would
                // otherwise animate the page.
                if (syncScroll && maxTrackX > 0) {
                    const progress = cardOffsets[index] / maxTrackX;
                    const target = stickyTop + progress * scrollDistance;
                    window.scrollTo({
                        top: Math.min(stickyTop + scrollDistance, Math.max(stickyTop, target)),
                        behavior: 'instant'
                    });
                }
            }
        });
    }

    prevBtn.addEventListener('click', () => goToIndex(currentIndex - 1, true));
    nextBtn.addEventListener('click', () => goToIndex(currentIndex + 1, true));

    // Keyboard navigation while the sticky section is in view
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const rect = sticky.getBoundingClientRect();
        if (rect.top >= window.innerHeight || rect.bottom <= 0) return;
        e.preventDefault();
        goToIndex(currentIndex + (e.key === 'ArrowRight' ? 1 : -1), true);
    });

    measure();

    // Drive the horizontal track from vertical scroll progress
    let lastScrollProgress = null;
    scroll((progress) => {
        // Ignore redundant scroll updates (e.g. trailing events dispatched with
        // no actual movement) that would otherwise fight arrow navigation.
        if (lastScrollProgress !== null && Math.abs(progress - lastScrollProgress) < 0.001) return;
        lastScrollProgress = progress;

        if (trackAnim) trackAnim.stop();
        const scrollX = -progress * maxTrackX;

        // If an arrow animation left the track far from the scroll-driven
        // position, glide it back instead of snapping so wheel scrolling
        // resumes smoothly.
        if (Math.abs(scrollX - currentTrackX()) > 8) {
            trackAnim = animate(track, { x: scrollX }, {
                duration: 0.35,
                ease: 'easeOut',
                onComplete: () => { trackAnim = null; }
            });
        } else {
            applyX(scrollX);
        }

        // Live-highlight whichever card is closest to the snap position
        const nearest = nearestIndex(scrollX);
        if (nearest !== currentIndex) {
            currentIndex = nearest;
            updateArrows();
            updateActive();
        }

        // Snap to the nearest card once scrolling settles
        clearTimeout(scrollEndTimer);
        scrollEndTimer = setTimeout(() => {
            const snapTarget = -cardOffsets[nearestIndex(scrollX)];
            // if (Math.abs(scrollX - snapTarget) > 2) goToIndex(nearestIndex(scrollX));
        }, 150);
    }, { target: scroller, offset: ['start start', 'end end'] });

    // Sync to current scroll position on load (e.g. deep links / refresh)
    const loadProgress = scrollDistance > 0
        ? Math.min(1, Math.max(0, (window.scrollY - stickyTop) / scrollDistance))
        : 0;
    currentIndex = nearestIndex(loadProgress * maxTrackX);
    updateArrows();
    updateActive();
    applyX(-loadProgress * maxTrackX);

    // Staggered card entrance when the section scrolls into view
    let entranceDone = false;
    inView(sticky, () => {
        if (entranceDone) return;
        entranceDone = true;
        animate(cards, { opacity: [0, 1], y: [40, 0] }, {
            duration: 0.6,
            ease: 'easeOut',
            delay: stagger(0.08),
            // Clear inline styles so CSS hover/active transforms take over
            onComplete: () => cards.forEach(card => {
                card.style.opacity = '';
                card.style.transform = '';
            })
        });
    }, { amount: 0.3 });

    // Re-measure and re-snap on resize
    window.addEventListener('resize', debounce(() => {
        measure();
        goToIndex(currentIndex);
    }, 150));

    // Layout may shift after fonts/images above the section finish loading;
    // refresh geometry without disturbing the current card or scroll position.
    window.addEventListener('load', () => {
        measure();
        goToIndex(currentIndex);
    }, { once: true });
}

// =========== 4. Hero Section Effects ===========
function initializeHeroEffects() {
    // Typing animation for hero subtitle
    const typingElement = document.getElementById('typingText');
    const phrases = [
        'Full-Stack Developer',
        'Cybersecurity Enthusiast',
        'System Administrator',
        'Problem Solver',
        'Content Creator',
        'Gamer',
        'Fast Learner',
        'Tech Lover',
        'Programmer',
        'Game Designer'
    ];

    let phraseIndex = 0;
    let charIndex = 0;
    let isDeleting = false;
    let typingSpeed = 100;

    function typeText() {
        const currentPhrase = phrases[phraseIndex];

        if (isDeleting) {
            typingElement.textContent = currentPhrase.substring(0, charIndex - 1);
            charIndex--;
            typingSpeed = 50;
        } else {
            typingElement.textContent = currentPhrase.substring(0, charIndex + 1);
            charIndex++;
            typingSpeed = 100;
        }

        if (!isDeleting && charIndex === currentPhrase.length) {
            // Pause at end of phrase
            typingSpeed = 2000;
            isDeleting = true;
        } else if (isDeleting && charIndex === 0) {
            isDeleting = false;
            phraseIndex = (phraseIndex + 1) % phrases.length;
            typingSpeed = 500;
        }

        setTimeout(typeText, typingSpeed);
    }

    if (typingElement) {
        typeText();
    }

    // Animated counter for stats
    function animateCounters() {
        const counters = document.querySelectorAll('.stat-number');

        counters.forEach(counter => {
            const target = parseInt(counter.getAttribute('data-target'));
            const increment = 1;
            let current = 0;

            const updateCounter = () => {
                if (current < target) {
                    current += increment;
                    counter.textContent = Math.ceil(current);
                    setTimeout(updateCounter, 100);
                } else {
                    counter.textContent = target;
                }
            };

            updateCounter();
        });
    }

    // Update counters immediately on load (IntersectionObserver-based
    // triggering is unreliable on mobile Safari / Firefox Android)
    animateCounters();

    // Code rain effect
    createCodeRain();
}

function createCodeRain() {
    const codeRain = document.getElementById('codeRain');
    if (!codeRain) return;

    const characters = '01';
    const columnWidth = 20;
    let columnCount = 0;
    let resizeTimer = null;

    const makeDrop = (columnIndex) => {
        const drop = document.createElement('div');
        const rand = Math.random() * 5 + 3;
        drop.style.position = 'absolute';
        drop.style.left = (columnIndex * columnWidth) + 'px';
        drop.style.color = 'var(--primary-light)';
        drop.style.fontSize = '14px';
        drop.style.fontFamily = 'monospace';
        drop.style.opacity = '0.32';
        drop.style.animation = `fall ${rand}s linear infinite`;
        drop.style.filter = `blur(${(rand - 3) / 1.45}px)`;
        // drop.style.animationDelay = Math.random() * 2 + 's';

        // Create falling text
        let text = '';
        for (let j = 0; j < 20; j++) {
            text += characters[Math.floor(Math.random() * characters.length)] + '<br>';
        }
        drop.innerHTML = text;
        return drop;
    };

    const renderColumns = () => {
        const width = codeRain.clientWidth || window.innerWidth;
        const nextCount = Math.floor(width / columnWidth);

        // Add only the missing columns so existing drops keep their animation.
        for (let i = columnCount; i < nextCount; i++) {
            codeRain.appendChild(makeDrop(i));
        }

        // If the viewport shrank, remove extra columns from the end.
        if (nextCount < columnCount) {
            const drops = Array.from(codeRain.children);
            for (let i = drops.length - 1; i >= nextCount; i--) {
                drops[i].remove();
            }
        }

        columnCount = nextCount;
    };

    renderColumns();

    // Re-check after resize settles so the new width gets filled without
    // restarting the drops that are already animating.
    window.addEventListener('resize', () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(renderColumns, 150);
    });

    // Add CSS animation for falling effect
    if (!document.querySelector('#code-rain-styles')) {
        const style = document.createElement('style');
        style.id = 'code-rain-styles';
        style.textContent = `
            @keyframes fall {
                0% { transform: translateY(-100vh); }
                100% { transform: translateY(100vh); }
            }
        `;
        document.head.appendChild(style);
    }

    // Pause the rain when the hero is off-screen to avoid wasting work.
    const hero = document.getElementById('home') || codeRain.closest('.hero') || codeRain;
    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                codeRain.classList.toggle('is-paused', !entry.isIntersecting);
            });
        }, { threshold: 0 });

        observer.observe(hero);
    }
}

// =========== 5. Skills Animation ===========
function initializeSkillsAnimation() {
    const skillBars = document.querySelectorAll('.skill-progress');

    const animateSkillBars = () => {
        skillBars.forEach(bar => {
            const width = bar.getAttribute('data-width');
            bar.style.width = width + '%';
        });
    };

    // Trigger animation when skills section is visible
    const skillsSection = document.getElementById('skills');
    if (skillsSection) {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    setTimeout(animateSkillBars, 500);
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.3 });

        observer.observe(skillsSection);
    }
}

// =========== 6. Form Handling & Validation ===========
function initializeFormHandling() {
    const contactForm = document.getElementById('contactForm');

    if (contactForm) {
        contactForm.addEventListener('submit', handleFormSubmission);

        // Real-time validation
        const inputs = contactForm.querySelectorAll('input, textarea, select');
        inputs.forEach(input => {
            input.addEventListener('blur', () => validateField(input));
            input.addEventListener('input', () => clearFieldError(input));
        });
    }
}

function validateField(field) {
    const value = field.value.trim();
    const fieldName = field.name;
    const errorElement = document.getElementById(`${field.id}-error`);
    let isValid = true;
    let errorMessage = '';

    // Required field validation
    if (field.hasAttribute('required') && !value) {
        isValid = false;
        errorMessage = `${getFieldLabel(fieldName)} is required.`;
    }

    // Email validation
    if (field.type === 'email' && value) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(value)) {
            isValid = false;
            errorMessage = 'Please enter a valid email address.';
        }
    }

    // Update field styling and error message
    if (errorElement) {
        errorElement.textContent = errorMessage;
    }

    field.classList.toggle('error', !isValid);
    field.setAttribute('aria-invalid', !isValid);

    return isValid;
}

function clearFieldError(field) {
    const errorElement = document.getElementById(`${field.id}-error`);
    if (errorElement) {
        errorElement.textContent = '';
    }
    field.classList.remove('error');
    field.setAttribute('aria-invalid', 'false');
}

function getFieldLabel(fieldName) {
    const labels = {
        firstName: 'First Name',
        lastName: 'Last Name',
        email: 'Email',
        subject: 'Subject',
        message: 'Message'
    };
    return labels[fieldName] || fieldName;
}

async function handleFormSubmission(e) {
    e.preventDefault();

    const form = e.target;
    const submitButton = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    formData.append("access_key", "b7acc05f-4597-4ad6-8584-b6a40c21b23d");

    const hCaptcha = form.querySelector('textarea[name=h-captcha-response]');

    // if (/*!hCaptcha || */(hCaptcha && !hCaptcha.value)) {
    //     showNotification("Please fill out captcha field before submitting form", "warning");
    //     return
    // }

    // Validate all fields
    const inputs = form.querySelectorAll('input[required], textarea[required], select[required]');
    let isFormValid = true;

    inputs.forEach(input => {
        if (!validateField(input)) {
            isFormValid = false;
        }
    });

    if (!isFormValid) {
        showNotification('Please correct the errors in the form.', 'error');
        return;
    }

    // Show loading state
    const originalText = submitButton.innerHTML;
    submitButton.disabled = true;
    submitButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending...';

    //TODO: use firebase storage here??

    // //submit form via email temporarily
    // const subject = "New Submission from Portfolio"
    // var fname = document.getElementById('firstName').value,
    //     lname = document.getElementById('lastName').value,
    //     email = document.getElementById('email').value,
    //     inquiryTopic = document.getElementById('subject').value,
    //     message = document.getElementById('message').value;

    let completionMessage = '';
    let completionType = ''

    // const body =
    //     `Hi Aaryan,%0D%0AI am writing to ask you about ${inquiryTopic}.%0D%0AHere's my message:%0D%0A${message}
    //     %0D%0A–${fname} ${lname} [${email}]`
    //
    // location.href = `mailto:me@aasoni.dev?subject=${subject}&body=${body}`;

    try {
        const response = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (response.ok) {
            completionMessage = 'Thank you for your message! I\'ll get back to you within 24 hours.';
            completionType = 'success';
        } else {
            completionMessage = ("Error: " + data.message);
            completionType = 'error';
        }

    } catch (error) {
        completionMessage = ("Something went wrong. Please try again. - " + error);
        completionType = 'error';
    }

    // Simulate form submission (replace with actual endpoint)
    setTimeout(() => {
        // Success simulation
        showNotification(completionMessage, completionType);
        form.reset();

        // Reset button
        submitButton.disabled = false;
        submitButton.innerHTML = originalText;

        // Focus management for accessibility
        submitButton.focus();

    }, 2000);

}

// =========== 7. Scroll reveal (single mechanism: IO + CSS transition) ===========
function initializeScrollAnimations() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Hero uses CSS keyframe entrance classes; convert delay-* to animation delay.
    document.querySelectorAll('[class*="delay"]').forEach((element) => {
        const match = element.className.match(/\bdelay-(\d+)\b/);
        if (match) element.style.animationDelay = `${Number(match[1]) * 0.1}s`;
    });

    if (reduceMotion) {
        document.querySelectorAll('.scroll-animate').forEach((el) => el.classList.add('in-view'));
        return;
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('in-view');
            observer.unobserve(entry.target);
        });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

    function observeReveal(elements) {
        elements.forEach((el) => {
            if (el.dataset.revealReady === 'true') return;
            el.dataset.revealReady = 'true';
            el.classList.add('scroll-animate');

            // Subtle stagger for grid children (transition-delay, not animation-delay).
            const parent = el.parentElement;
            if (parent && (parent.classList.contains('testimonials-grid') || parent.classList.contains('skills-grid'))) {
                const index = Array.prototype.indexOf.call(parent.children, el);
                if (index > 0) el.style.transitionDelay = `${Math.min(index * 0.08, 0.32)}s`;
            }

            observer.observe(el);
        });
    }

    observeReveal(document.querySelectorAll(
        '.section-header, .about-content, .skill-category, .testimonial-card, .contact-content, .capability-list li'
    ));

    // Expose for async content (blog preview cards render after fetch).
    window.__observeReveal = observeReveal;
}

// =========== 8. Utility Functions ===========
function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <i class="fas fa-${getNotificationIcon(type)}" aria-hidden="true"></i>
            <span>${escapeHtml(message)}</span>
            <button class="notification-close" onclick="this.parentElement.parentElement.remove()" aria-label="Close notification">
                <i class="fas fa-times" aria-hidden="true"></i>
            </button>
        </div>
    `;

    // Add styles if not already present
    if (!document.querySelector('#notification-styles')) {
        const styles = document.createElement('style');
        styles.id = 'notification-styles';
        styles.textContent = `
            .notification {
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 10000;
                max-width: 400px;
                background: white;
                border-radius: 12px;
                box-shadow: 0 10px 25px rgba(0,0,0,0.15);
                animation: slideInRight 0.3s ease-out;
                border-left: 4px solid #10b981;
            }
            
            .notification span, .notification i {
                color: black;
            }
          
            
            .notification-success { border-left-color: #10b981; }
            .notification-error { border-left-color: #ef4444; }
            .notification-info { border-left-color: #3b82f6; }
            .notification-warning { border-left-color: #FE996C; }
            .notification-content {
                display: flex;
                align-items: center;
                gap: 12px;
                padding: 16px;
            }
            .notification-close {
                background: none;
                border: none;
                cursor: pointer;
                margin-left: auto;
                color: #9ca3af;
                padding: 4px;
                border-radius: 4px;
                transition: color 0.15s ease;
            }
            .notification-close:hover {
                color: #4b5563;
            }
            @keyframes slideInRight {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
        `;
        document.head.appendChild(styles);
    }

    // Add to page
    document.body.appendChild(notification);

    // Auto remove after 5 seconds
    setTimeout(() => {
        if (notification.parentElement) {
            notification.style.animation = 'slideInRight 0.3s ease-out reverse';
            setTimeout(() => notification.remove(), 300);
        }
    }, 5000);

    // Announce to screen readers
    announceToScreenReader(message);
}

function getNotificationIcon(type) {
    const icons = {
        success: 'check-circle',
        error: 'exclamation-circle',
        info: 'info-circle',
        warning: 'exclamation-triangle'
    };
    return icons[type] || 'info-circle';
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function announceToScreenReader(message) {
    const announcement = document.createElement('div');
    announcement.setAttribute('aria-live', 'polite');
    announcement.setAttribute('aria-atomic', 'true');
    announcement.style.position = 'absolute';
    announcement.style.left = '-10000px';
    announcement.style.width = '1px';
    announcement.style.height = '1px';
    announcement.style.overflow = 'hidden';
    announcement.textContent = message;

    document.body.appendChild(announcement);

    setTimeout(() => {
        if (announcement.parentElement) {
            document.body.removeChild(announcement);
        }
    }, 1000);
}

// =========== 9. Blog Preview (Home) ===========
async function initializeBlogPreview() {
    const container = document.querySelector('[data-blog-preview]');
    if (!container) return;

    try {
        const response = await fetch('blog.html', { credentials: 'same-origin' });
        if (!response.ok) throw new Error(`Failed to load blog preview: ${response.status}`);

        const html = await response.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const entries = Array.from(doc.querySelectorAll('[data-entry]'))
            .map((entry) => {
                const link = entry.querySelector('a[href]');
                const href = link ? link.getAttribute('href') : 'blog.html';
                const img = entry.querySelector('.featured-cover img, .entry-thumb img, [data-image-src]');
                return {
                    title: entry.dataset.title || '',
                    excerpt: entry.dataset.excerpt || '',
                    topic: entry.dataset.topic || 'notes',
                    date: entry.dataset.date || '',
                    status: entry.dataset.status || 'writing',
                    image: entry.dataset.image || (img ? img.getAttribute('src') : '') || '',
                    href: href || 'blog.html'
                };
            })
            .filter((entry) => entry.title && entry.date)
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 2);

        if (!entries.length) return;

        container.innerHTML = entries.map((entry) => renderBlogPreviewCard(entry)).join('');
        initializeMediaSlots();

        const cards = Array.from(container.querySelectorAll('.blog-preview-card'));
        if (typeof window.__observeReveal === 'function') {
            window.__observeReveal(cards);
        } else {
            cards.forEach((card) => card.classList.add('in-view'));
        }
    } catch (error) {
        // Keep the static fallback link to the blog.
        console.warn('Blog preview unavailable:', error);
    }
}

function renderBlogPreviewCard(entry) {
    const topicLabel = formatTopicLabel(entry.topic);
    const topicClass = `topic-${escapeHtml(entry.topic)}`;
    const dateLabel = formatPreviewDate(entry.date);
    const statusClass = entry.status === 'published' ? 'is-live' : '';
    const statusLabel = entry.status === 'published' ? 'New' : 'Writing';
    const ctaLabel = entry.status === 'published' ? 'Read entry' : 'Visit the blog';
    const mediaImg = entry.image
        ? `<img class="media-slot-img" src="${escapeAttribute(entry.image)}" alt="" loading="lazy">`
        : `<img class="media-slot-img" alt="">`;

    return `
        <a class="blog-preview-card reveal" href="${escapeAttribute(entry.href)}">
            <div class="blog-preview-media" aria-hidden="true">
                <div class="media-slot">
<!--                    <div class="media-slot-placeholder">-->
<!--                        <i class="fas fa-image" aria-hidden="true"></i>-->
<!--                        <span class="mono">preview</span>-->
<!--                    </div>-->
                    ${mediaImg}
                </div>
            </div>
            <div class="blog-preview-body">
                <div class="blog-preview-top">
                    <p class="blog-preview-meta mono">
                        <span class="topic-dot ${topicClass}" aria-hidden="true"></span>
                        ${escapeHtml(topicLabel)}
                        <span class="meta-separator" aria-hidden="true">·</span>
                        ${escapeHtml(dateLabel)}
                    </p>
                    <span class="blog-preview-status ${statusClass} mono">${statusLabel}</span>
                </div>
                <h3 class="blog-preview-title">${escapeHtml(entry.title)}</h3>
                <p class="blog-preview-excerpt">${escapeHtml(entry.excerpt)}</p>
                <span class="blog-preview-cta">
                    ${ctaLabel}
                    <i class="fas fa-arrow-right" aria-hidden="true"></i>
                </span>
            </div>
        </a>
    `;
}

function formatTopicLabel(topic) {
    if (!topic) return 'Notes';
    return topic.charAt(0).toUpperCase() + topic.slice(1);
}

function formatPreviewDate(value) {
    const [year, month, day] = value.split('-');
    if (!year || !month || !day) return value;
    return `${year}.${month}.${day}`;
}

function escapeAttribute(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

// Performance optimization: Debounce scroll events
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Apply debouncing to scroll events
// const debouncedScrollHandler = debounce(function() {
//     // Any expensive scroll operations can go here
// }, 16); // ~60fps

// window.addEventListener('scroll', debouncedScrollHandler);

// Error handling for images
document.addEventListener('error', function(e) {
    if (e.target.tagName === 'IMG') {
        e.target.src = '/placeholder.svg?height=400&width=600&text=Image+Not+Found';
        e.target.alt = 'Image not available';
    }
}, true);

// Analytics tracking (replace with your analytics code)
function trackEvent(type, action, category, label) {

    // logEvent(type, action, {
    //     event_category: category,
    //     event_label: label
    // });

    console.log(`Analytics: ${category} - ${action} - ${label}`);
}

// Track important user interactions
document.addEventListener('click', function(e) {
    const evType = 'user_interaction'
    const target = e.target.closest('button, a');
    if (target) {
        if (target.classList.contains('cta-btn')) {
            trackEvent(evType, 'click', 'CTA', target.textContent.trim());
        } else if (target.classList.contains('project-link')) {
            trackEvent(evType, 'click', 'Project', target.closest('.project-card').querySelector('h3').textContent);
        } else if (target.href && target.href.startsWith('mailto:')) {
            trackEvent(evType, 'email_click', 'Contact', target.href);
        } else if (target.href && target.href.includes('github.com')) {
            trackEvent(evType, 'github_click', 'Social', target.href);
        }
    }
});

//
// // Performance monitoring
// window.addEventListener('load', function() {
//     // Log performance metrics
//     if (window.performance && window.performance.timing) {
//         const loadTime = window.performance.timing.loadEventEnd - window.performance.timing.navigationStart;
//         console.log(`Page load time: ${loadTime}ms`);
//         trackEvent('Performance', 'page_load', loadTime);
//     }
// });

// Error handling
// window.addEventListener('error', function(e) {
//     console.error('JavaScript error:', e.error);
//     showNotification('An unexpected error occurred. Please refresh the page.', 'error');
// });


//services links handling
const serviceLinks = document.querySelectorAll("footer .footer-section.services li a")
const subjDrop = document.getElementById('subject')

serviceLinks.forEach(link => {
    link.addEventListener('click', function(e) {
        subjDrop.value = this.getAttribute('data-target');
    })
})




function loadServiceSelection() {
    if (localStorage.serviceSel) {
        console.log('Service selection loaded:', localStorage.serviceSel);
        subjDrop.value = localStorage.serviceSel;
    }
}