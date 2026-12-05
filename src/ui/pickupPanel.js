import { formatItemSummary } from "../items/itemDefinitions.js";

/**
 * Renders the multi-item ground Pickup overlay listing every item resting on
 * the player's current tile with per-item Take actions and a Pick All button.
 */
export class PickupPanel {
    constructor({
        panel,
        listElement,
        pickAllButton = null,
        translator = null,
        onPickItem = null,
        onPickAll = null,
        onEmpty = null,
    }) {
        if (!panel || !listElement) {
            throw new TypeError("PickupPanel requires panel and listElement.");
        }

        this.panel = panel;
        this.listElement = listElement;
        this.pickAllButton = pickAllButton;
        this.translator = translator;
        this.onPickItem = onPickItem;
        this.onPickAll = onPickAll;
        this.onEmpty = onEmpty;
        this.isOpen = false;

        this.pickAllButton?.addEventListener("click", () => {
            const updated = this.onPickAll?.();
            if (!updated || (updated.groundItemsHere?.length ?? 0) === 0) {
                this.onEmpty?.();
            } else {
                this.render(updated);
            }
        });
    }

    t(key, fallback, params = {}) {
        return this.translator ? this.translator.t(key, params) : fallback;
    }

    open(snapshot) {
        this.render(snapshot);
        this.panel.hidden = false;
        this.panel.setAttribute("aria-hidden", "false");
        this.isOpen = true;
    }

    close() {
        this.panel.hidden = true;
        this.panel.setAttribute("aria-hidden", "true");
        this.isOpen = false;
    }

    render(snapshot) {
        const items = snapshot?.groundItemsHere ?? [];
        this.listElement.replaceChildren();

        if (this.pickAllButton) {
            this.pickAllButton.disabled = items.length === 0;
        }

        if (items.length === 0) {
            const emptyEl = document.createElement("p");
            emptyEl.className = "menu-placeholder-note";
            emptyEl.textContent = this.t(
                "log.nothingToPickup",
                "There is nothing here to pick up.",
            );
            this.listElement.appendChild(emptyEl);
            return;
        }

        for (const item of items) {
            const row = document.createElement("div");
            row.className = "inventory-row";

            const info = document.createElement("div");
            info.className = "attribute-info";

            const title = document.createElement("div");
            title.className = "attribute-name";
            title.textContent = `[${item.glyph}] ${item.name}`;

            const desc = document.createElement("div");
            desc.className = "attribute-desc";
            desc.textContent = formatItemSummary(item);

            info.append(title, desc);

            const actions = document.createElement("div");
            actions.className = "inventory-actions";

            const takeBtn = document.createElement("button");
            takeBtn.type = "button";
            takeBtn.className = "menu-secondary-btn is-compact is-equip";
            takeBtn.textContent = this.t("ui.pickOne", "Take");
            takeBtn.addEventListener("click", () => {
                const updated = this.onPickItem?.(item.instanceId);
                if (!updated || (updated.groundItemsHere?.length ?? 0) === 0) {
                    this.onEmpty?.();
                } else {
                    this.render(updated);
                }
            });

            actions.appendChild(takeBtn);
            row.append(info, actions);
            this.listElement.appendChild(row);
        }
    }
}
