import { EN_MESSAGES } from "./locales/en.js";

/**
 * Lightweight translation registry with parameter interpolation and fallback.
 */
export class Translator {
    /**
     * Initializes the translation registry and selects the active locale.
     * Falls back to `fallbackLocale` if the requested `locale` is not registered.
     *
     * @param {Object} [options={}] - Initial configuration.
     * @param {string} [options.locale="en"] - Preferred active locale code.
     * @param {string} [options.fallbackLocale="en"] - Required fallback locale code.
     * @param {Object<string, Object<string, string>>} [options.locales] - Locale message maps.
     */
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

    /**
     * Registers or merges translation keys for a locale code.
     *
     * @param {string} locale - Non-empty locale identifier (e.g. `"en"`).
     * @param {Object<string, string>} messages - Key-to-template message map.
     * @returns {Translator} This instance for chaining.
     */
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

    /**
     * Switches the active locale to a previously registered code.
     *
     * @param {string} locale - Registered locale identifier.
     * @returns {string} The newly active locale code.
     */
    setLocale(locale) {
        if (!this.locales.has(locale)) {
            throw new RangeError(`Unknown locale: ${locale}`);
        }

        this.locale = locale;
        return this.locale;
    }

    /**
     * Returns the currently active locale code.
     *
     * @returns {string} Active locale identifier.
     */
    getLocale() {
        return this.locale;
    }

    /**
     * Lists all registered locale codes.
     *
     * @returns {string[]} Registered locale identifiers.
     */
    getAvailableLocales() {
        return [...this.locales.keys()];
    }

    /**
     * Translates a message key using the active locale, falling back to
     * `fallbackLocale` and finally to the raw key, then interpolates `{name}` tokens.
     *
     * @param {string} key - Translation key.
     * @param {Object<string, *>} [params={}] - Named interpolation values.
     * @returns {string} Formatted localized string.
     */
    t(key, params = {}) {
        const activeMessages = this.locales.get(this.locale);
        const fallbackMessages = this.locales.get(this.fallbackLocale);

        const template =
            activeMessages?.[key] ?? fallbackMessages?.[key] ?? key;

        // Leave unmatched placeholders intact so missing parameters remain visible.
        return template.replace(/\{(\w+)\}/g, (match, name) => {
            if (Object.hasOwn(params, name)) {
                return String(params[name]);
            }
            return match;
        });
    }

    /**
     * Populates `textContent` on all descendant elements carrying a `data-i18n` attribute.
     *
     * @param {ParentNode} root - DOM subtree root to localize.
     */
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
