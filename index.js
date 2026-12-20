document.addEventListener('DOMContentLoaded', () => {
    initThemeToggle();
    initActiveNavTracking();
    initContactForm();

    const yearEl = document.getElementById('current-year');
    if (yearEl) {
        yearEl.textContent = String(new Date().getFullYear());
    }
});

/**
 * Synchronizes the color-scheme meta tag, localStorage override, and Bootstrap theme attribute.
 */
function initThemeToggle() {
    const STORAGE_KEY = 'color-scheme';
    const meta = document.querySelector('meta[name="color-scheme"]');
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const toggleBtns = document.querySelectorAll('.theme-toggle-btn');

    const getStoredScheme = () => {
        try {
            const val = localStorage.getItem(STORAGE_KEY);
            return val === 'light' || val === 'dark' ? val : null;
        } catch {
            return null;
        }
    };

    const setStoredScheme = (scheme) => {
        try {
            if (scheme) {
                localStorage.setItem(STORAGE_KEY, scheme);
            } else {
                localStorage.removeItem(STORAGE_KEY);
            }
        } catch {
            // Storage unavailable; apply in-memory for the current session.
        }
    };

    const getSystemScheme = () => (mediaQuery.matches ? 'dark' : 'light');

    const applyScheme = (storedScheme) => {
        const metaValue = storedScheme || 'light dark';
        if (meta) {
            meta.setAttribute('content', metaValue);
        }
        const resolved = storedScheme || getSystemScheme();
        document.documentElement.setAttribute('data-bs-theme', resolved);
    };

    applyScheme(getStoredScheme());

    toggleBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            const currentStored = getStoredScheme();
            const currentRendered = currentStored || getSystemScheme();
            const target = currentRendered === 'dark' ? 'light' : 'dark';

            // Revert to system tracking when user switches back to match OS preference.
            const nextStored = target === getSystemScheme() ? null : target;
            setStoredScheme(nextStored);
            applyScheme(nextStored);
        });
    });

    mediaQuery.addEventListener('change', () => {
        if (!getStoredScheme()) {
            applyScheme(null);
        }
    });

    window.addEventListener('storage', (event) => {
        if (event.key === STORAGE_KEY) {
            applyScheme(getStoredScheme());
        }
    });
}

/**
 * Highlights the active section link in sidebars and mobile bottom navigation.
 */
function initActiveNavTracking() {
    const sections = document.querySelectorAll('main section[id]');
    const navLinks = document.querySelectorAll('nav a[href^="#"]');
    if (!sections.length || !navLinks.length) return;

    const setActiveLink = (sectionId) => {
        const targetHref = `#${sectionId}`;
        navLinks.forEach((link) => {
            const isMatch = link.getAttribute('href') === targetHref;
            link.classList.toggle('text-primary', isMatch);
            link.classList.toggle('text-muted', !isMatch);
            if (isMatch) {
                link.setAttribute('aria-current', 'location');
            } else {
                link.removeAttribute('aria-current');
            }
        });
    };

    const observer = new IntersectionObserver(
        (entries) => {
            const visible = entries
                .filter((entry) => entry.isIntersecting)
                .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
            if (visible.length > 0) {
                setActiveLink(visible[0].target.id);
            }
        },
        {
            rootMargin: '-25% 0px -55% 0px',
            threshold: [0.1, 0.4],
        }
    );

    sections.forEach((section) => observer.observe(section));
}

/**
 * Initializes accessible post-interaction validation and async submission for #contact-form.
 */
function initContactForm() {
    const form = document.getElementById('contact-form');
    if (!form) return;

    const statusBox = document.getElementById('form-status');
    const submitBtn = document.getElementById('contact-submit');
    const submitLabel = submitBtn?.querySelector('.submit-label');
    const controls = [...form.querySelectorAll('input:not([name="website"]), textarea')];
    const supportsUserInvalid = CSS.supports('selector(:user-invalid)');

    // Single polite live region for screen reader error announcements on blur.
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);

    let announceTimer;
    let announcedField;
    const flagged = new WeakSet();
    const announced = new WeakSet();
    const dirtyFallback = new WeakMap();

    const linkError = (el, shown) => {
        const errorId = el.dataset.error;
        if (!errorId) return;
        const ids = (el.getAttribute('aria-describedby') || '')
            .split(/\s+/)
            .filter((id) => id && id !== errorId);
        if (shown) ids.push(errorId);
        if (ids.length) {
            el.setAttribute('aria-describedby', ids.join(' '));
        } else {
            el.removeAttribute('aria-describedby');
        }
    };

    const spokenText = (node) => {
        const copy = node.cloneNode(true);
        copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
        copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
            n.replaceWith(`${n.getAttribute('aria-label')}: `);
        });
        return copy.textContent.replace(/\s+/g, ' ').trim();
    };

    const announceError = (el) => {
        const error = document.getElementById(el.dataset.error);
        if (!error) return;
        const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
        clearTimeout(announceTimer);
        announcer.textContent = '';
        announcedField = el;
        announceTimer = setTimeout(() => {
            announcer.textContent = label + spokenText(error);
        }, 500);
    };

    const isControlInvalid = (el) => {
        if (supportsUserInvalid) {
            return el.matches(':user-invalid');
        }
        return !el.validity.valid && Boolean(dirtyFallback.get(el)?.hasBlurred);
    };

    const syncAria = (el, shouldAnnounce = false) => {
        if (!controls.includes(el)) return;

        if (!supportsUserInvalid) {
            const state = dirtyFallback.get(el);
            if (state?.hasBlurred) {
                const valid = el.validity.valid;
                el.classList.toggle('user-invalid-fallback', !valid);
                el.classList.toggle('user-valid-fallback', valid);
            } else {
                el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
            }
        }

        const invalid = isControlInvalid(el);
        if (invalid) {
            if (shouldAnnounce && !announced.has(el)) {
                announceError(el);
                announced.add(el);
            }
            el.setAttribute('aria-invalid', 'true');
            linkError(el, true);
            flagged.add(el);
        } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
            el.setAttribute('aria-invalid', 'false');
            linkError(el, false);
            flagged.delete(el);
            announced.delete(el);
            if (announcedField === el) {
                clearTimeout(announceTimer);
                announcer.textContent = '';
            }
        }
    };

    const setStatus = (type, message) => {
        if (!statusBox) return;
        statusBox.className = `form-status form-status--${type}`;
        statusBox.textContent = message;
        statusBox.hidden = false;
    };

    const clearStatus = () => {
        if (!statusBox) return;
        statusBox.hidden = true;
        statusBox.textContent = '';
        statusBox.className = 'form-status';
    };

    controls.forEach((el) => syncAria(el));

    form.addEventListener(
        'blur',
        (event) => {
            const el = event.target;
            if (!controls.includes(el)) return;
            if (!supportsUserInvalid) {
                const state = dirtyFallback.get(el) || { hasInteracted: false, hasBlurred: false };
                state.hasBlurred = true;
                dirtyFallback.set(el, state);
            }
            syncAria(el, true);
        },
        true
    );

    form.addEventListener('input', (event) => {
        const el = event.target;
        if (!controls.includes(el)) return;
        if (!supportsUserInvalid) {
            const state = dirtyFallback.get(el) || { hasInteracted: false, hasBlurred: false };
            state.hasInteracted = true;
            dirtyFallback.set(el, state);
        }
        if (el.hasAttribute('aria-invalid')) {
            syncAria(el, false);
        }
    });

    form.addEventListener(
        'invalid',
        (event) => {
            const el = event.target;
            if (!controls.includes(el)) return;
            if (!supportsUserInvalid) {
                dirtyFallback.set(el, { hasInteracted: true, hasBlurred: true });
            }
            announced.add(el);
            syncAria(el, false);
        },
        true
    );

    form.addEventListener('reset', () => {
        setTimeout(() => {
            controls.forEach((el) => {
                dirtyFallback.delete(el);
                syncAria(el, false);
            });
        });
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearStatus();

        // Trim whitespace before validating so blank-only inputs fail cleanly.
        controls.forEach((el) => {
            if (typeof el.value === 'string') {
                el.value = el.value.trim();
            }
        });

        if (!form.checkValidity()) {
            const firstInvalid = controls.find((el) => !el.validity.valid);
            controls.forEach((el) => {
                if (!el.validity.valid) {
                    if (!supportsUserInvalid) {
                        dirtyFallback.set(el, { hasInteracted: true, hasBlurred: true });
                    }
                    announced.add(el);
                    syncAria(el, false);
                }
            });
            firstInvalid?.focus();
            return;
        }

        const formData = new FormData(form);
        const payload = {
            name: String(formData.get('name') || ''),
            email: String(formData.get('email') || ''),
            subject: String(formData.get('subject') || ''),
            message: String(formData.get('message') || ''),
            website: String(formData.get('website') || ''),
        };

        if (submitBtn) submitBtn.disabled = true;
        if (submitLabel) submitLabel.textContent = 'Enviando...';

        try {
            const response = await fetch(form.action, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify(payload),
            });

            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(result.error || 'No se pudo enviar el mensaje. Inténtalo de nuevo.');
            }

            form.reset();
            setStatus(
                'success',
                result.message || '¡Gracias! He recibido tu mensaje y me pondré en contacto contigo muy pronto.'
            );
        } catch (error) {
            setStatus(
                'error',
                error instanceof Error && error.message
                    ? error.message
                    : 'Ha ocurrido un error al enviar el mensaje. Prueba por correo directo.'
            );
        } finally {
            if (submitBtn) submitBtn.disabled = false;
            if (submitLabel) submitLabel.textContent = 'Enviar Mensaje';
        }
    });
}
