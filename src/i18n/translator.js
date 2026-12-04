import { EN_MESSAGES } from "./locales/en.js";

/**
 * Lightweight translation registry with parameter interpolation and fallback.
 */
export class Translator {
    constructor({
        locale = "en",
        fallbackLocale = "en",
        locales = { en: EN_MESSAGES },
    } = {}) {
        this.locales = new Map();

        for (const [code, messages] of Object.entries(locales)) {
            this.registerLocale(code, messages);
        }

        if (!this.locales.has(fallbackLocale)) {
            throw new RangeError(
                `Fallback locale must be registered: ${fallbackLocale}`,
            );
        }

        this.fallbackLocale = fallbackLocale;
        this.locale = this.locales.has(locale) ? locale : fallbackLocale;
    }

    registerLocale(locale, messages) {
        if (typeof locale !== "string" || !locale.trim()) {
            throw new TypeError("Locale code must be a non-empty string.");
        }

        if (!messages || typeof messages !== "object") {
            throw new TypeError("Locale messages must be an object.");
        }

        const existing = this.locales.get(locale) ?? {};
        this.locales.set(locale, { ...existing, ...messages });
        return this;
    }

    setLocale(locale) {
        if (!this.locales.has(locale)) {
            throw new RangeError(`Unknown locale: ${locale}`);
        }

        this.locale = locale;
        return this.locale;
    }

    getLocale() {
        return this.locale;
    }

    getAvailableLocales() {
        return [...this.locales.keys()];
    }

    t(key, params = {}) {
        const activeMessages = this.locales.get(this.locale);
        const fallbackMessages = this.locales.get(this.fallbackLocale);

        const template =
            activeMessages?.[key] ?? fallbackMessages?.[key] ?? key;

        return template.replace(/\{(\w+)\}/g, (match, name) => {
            if (Object.hasOwn(params, name)) {
                return String(params[name]);
            }
            return match;
        });
    }

    applyToDom(root) {
        if (!root || typeof root.querySelectorAll !== "function") {
            return;
        }

        for (const element of root.querySelectorAll("[data-i18n]")) {
            const key = element.getAttribute("data-i18n");
            if (key) {
                element.textContent = this.t(key);
            }
        }
    }
}
