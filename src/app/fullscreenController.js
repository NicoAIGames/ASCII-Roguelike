/**
 * Wraps the browser Fullscreen API (standard + WebKit prefix fallback) so
 * mobile players can enter or exit fullscreen cleanly from the mobile menu.
 */
export class FullscreenController {
    constructor({ doc = typeof document !== "undefined" ? document : null } = {}) {
        this.doc = doc;
    }

    /** Returns true if the current browser exposes a Fullscreen API. */
    isSupported() {
        const root = this.doc?.documentElement;
        return Boolean(
            root &&
                (typeof root.requestFullscreen === "function" ||
                    typeof root.webkitRequestFullscreen === "function"),
        );
    }

    /** Returns true when an element is currently presented in fullscreen. */
    isActive() {
        if (!this.doc) return false;
        return Boolean(
            this.doc.fullscreenElement || this.doc.webkitFullscreenElement,
        );
    }

    /**
     * Requests or exits fullscreen mode.
     *
     * @returns {Promise<{ supported: boolean, active: boolean, error?: Error }>}
     */
    async toggle() {
        if (!this.isSupported()) {
            return { supported: false, active: false };
        }

        try {
            if (this.isActive()) {
                if (typeof this.doc.exitFullscreen === "function") {
                    await this.doc.exitFullscreen();
                } else if (typeof this.doc.webkitExitFullscreen === "function") {
                    await this.doc.webkitExitFullscreen();
                }
                return { supported: true, active: false };
            }

            const root = this.doc.documentElement;
            if (typeof root.requestFullscreen === "function") {
                await root.requestFullscreen();
            } else if (typeof root.webkitRequestFullscreen === "function") {
                await root.webkitRequestFullscreen();
            }

            return { supported: true, active: true };
        } catch (error) {
            return { supported: true, active: this.isActive(), error };
        }
    }

    /** Subscribes `listener` to fullscreen changes and returns an unsubscribe fn. */
    onChange(listener) {
        if (!this.doc || typeof this.doc.addEventListener !== "function") {
            return () => {};
        }

        this.doc.addEventListener("fullscreenchange", listener);
        this.doc.addEventListener("webkitfullscreenchange", listener);

        return () => {
            this.doc.removeEventListener("fullscreenchange", listener);
            this.doc.removeEventListener("webkitfullscreenchange", listener);
        };
    }
}
