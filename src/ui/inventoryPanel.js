import { EQUIPMENT_SLOT_MAP } from "../items/equipmentSlots.js";
import { formatItemSummary } from "../items/itemDefinitions.js";

function computeEffectiveSlotStatMap(item, slotId) {
    const stats = Object.create(null);
    if (!item) return stats;

    // Off-hand weapons attack on every 2nd turn rather than passively boosting stats;
    // shields apply 2x additive modifiers in Main Hand and 1x in Off Hand.
    if (slotId === "offHand" && item.handCategory === "weapon") {
        return stats;
    }

    const scale =
        slotId === "mainHand" && item.handCategory === "shield" ? 2 : 1;

    for (const mod of item.modifiers ?? []) {
        if (mod.mode !== "add") continue;
        stats[mod.stat] = (stats[mod.stat] ?? 0) + mod.value * scale;
    }

    return stats;
}

function buildHandComparisonLines(candidate, current, slotId) {
    const lines = [];

    if (candidate?.damageDice || current?.damageDice) {
        const formatDice = (d) => {
            if (!d) return "Unarmed";
            const bonus =
                d.bonus > 0 ? `+${d.bonus}` : d.bonus < 0 ? `${d.bonus}` : "";
            return `${d.count}d${d.sides}${bonus}`;
        };
        const candRole =
            candidate?.handCategory === "weapon" && slotId === "offHand"
                ? `${formatDice(candidate.damageDice)} (every 2nd turn)`
                : formatDice(candidate?.damageDice);
        const curRole =
            current?.handCategory === "weapon" && slotId === "offHand"
                ? `${formatDice(current.damageDice)} (every 2nd turn)`
                : formatDice(current?.damageDice);
        lines.push(`Attack: ${candRole} vs ${curRole}`);
    }

    const candStats = computeEffectiveSlotStatMap(candidate, slotId);
    const curStats = computeEffectiveSlotStatMap(current, slotId);
    const statKeys = new Set([
        ...Object.keys(candStats),
        ...Object.keys(curStats),
    ]);

    for (const stat of statKeys) {
        const nextVal = candStats[stat] ?? 0;
        const prevVal = curStats[stat] ?? 0;
        const diff = Math.round((nextVal - prevVal) * 100) / 100;
        if (diff === 0 && nextVal === 0) continue;
        const sign = diff > 0 ? "+" : "";
        const label = stat
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (c) => c.toUpperCase());
        lines.push(`${label}: ${nextVal} vs ${prevVal} (${sign}${diff})`);
    }

    const wtDiff =
        Math.round(((candidate?.weight ?? 0) - (current?.weight ?? 0)) * 10) /
        10;
    const wtSign = wtDiff > 0 ? "+" : "";
    lines.push(
        `Weight: ${candidate?.weight ?? 0} vs ${current?.weight ?? 0} (${wtSign}${wtDiff})`,
    );

    return lines;
}

/**
 * Renders the Inventory overlay allowing players to inspect items, view
 * bonuses/detriments and weight, equip gear (with auto-hand selection and
 * both-hands comparison modal), or drop items to the floor.
 */
export class InventoryPanel {
    constructor({
        panel,
        weightElement = null,
        listElement,
        detailElement = null,
        handChoiceElement = null,
        translator = null,
        onEquip = null,
        onDrop = null,
    }) {
        if (!panel || !listElement) {
            throw new TypeError(
                "InventoryPanel requires panel and listElement.",
            );
        }

        this.panel = panel;
        this.weightElement = weightElement;
        this.listElement = listElement;
        this.detailElement = detailElement;
        this.handChoiceElement = handChoiceElement;
        this.translator = translator;
        this.onEquip = onEquip;
        this.onDrop = onDrop;

        this.selectedInstanceId = null;
        this.pendingHandChoiceItem = null;
        this.isOpen = false;
    }

    t(key, fallback, params = {}) {
        return this.translator ? this.translator.t(key, params) : fallback;
    }

    open(snapshot) {
        this.pendingHandChoiceItem = null;
        this.render(snapshot);
        this.panel.hidden = false;
        this.panel.setAttribute("aria-hidden", "false");
        this.isOpen = true;
    }

    close() {
        this.closeHandChoice();
        this.panel.hidden = true;
        this.panel.setAttribute("aria-hidden", "true");
        this.isOpen = false;
    }

    hasOpenHandChoice() {
        return Boolean(this.pendingHandChoiceItem);
    }

    closeHandChoice() {
        this.pendingHandChoiceItem = null;
        if (this.handChoiceElement) {
            this.handChoiceElement.hidden = true;
            this.handChoiceElement.replaceChildren?.();
        }
    }

    handleEquipClick(item, snapshot) {
        if (item.slotType !== "hand") {
            const updated = this.onEquip?.(item.instanceId, null);
            if (updated) this.render(updated);
            return;
        }

        const equipment = snapshot?.equipment ?? [];
        const mainItem = equipment.find((s) => s.id === "mainHand")?.item ?? null;
        const offItem = equipment.find((s) => s.id === "offHand")?.item ?? null;

        if (!mainItem) {
            const updated = this.onEquip?.(item.instanceId, "mainHand");
            if (updated) this.render(updated);
            return;
        }

        if (!offItem) {
            const updated = this.onEquip?.(item.instanceId, "offHand");
            if (updated) this.render(updated);
            return;
        }

        // Both hands are occupied: prompt user to pick Main Hand vs Off Hand with comparison.
        this.pendingHandChoiceItem = item;
        this.renderHandChoice(item, mainItem, offItem);
    }

    renderHandChoice(candidate, mainItem, offItem) {
        const container = this.handChoiceElement ?? this.detailElement;
        if (!container) return;

        container.replaceChildren();
        container.hidden = false;

        const heading = document.createElement("div");
        heading.className = "attribute-name";
        heading.textContent = this.t(
            "ui.chooseHandTitle",
            `Choose Hand for [${candidate.glyph}] ${candidate.name}`,
            { name: candidate.name, glyph: candidate.glyph },
        );

        const candSummary = document.createElement("div");
        candSummary.className = "attribute-desc";
        candSummary.textContent = `${formatItemSummary(candidate) || this.t("ui.itemNoEffects", "No passive stat modifiers.")} · ${candidate.weight ?? 0} wt`;

        const grid = document.createElement("div");
        grid.className = "hand-choice-grid";

        for (const [slotId, label, current] of [
            ["mainHand", this.t("ui.mainHandLabel", "Main Hand"), mainItem],
            ["offHand", this.t("ui.offHandLabel", "Off Hand"), offItem],
        ]) {
            const card = document.createElement("div");
            card.className = "hand-choice-card";

            const cardTitle = document.createElement("div");
            cardTitle.className = "attribute-name";
            cardTitle.textContent = `${label}: [${current.glyph}] ${current.name}`;

            const curSummary = document.createElement("div");
            curSummary.className = "attribute-desc";
            curSummary.textContent =
                formatItemSummary(current) ||
                this.t("ui.itemNoEffects", "No passive stat modifiers.");

            card.append(cardTitle, curSummary);

            for (const line of buildHandComparisonLines(
                candidate,
                current,
                slotId,
            )) {
                const cmpEl = document.createElement("div");
                cmpEl.className = "attribute-desc";
                cmpEl.textContent = line;
                card.appendChild(cmpEl);
            }

            const replaceBtn = document.createElement("button");
            replaceBtn.type = "button";
            replaceBtn.className = "menu-secondary-btn is-compact is-equip";
            replaceBtn.textContent = this.t(
                "ui.equipSlotBtn",
                `Equip ${label}`,
                { slot: label },
            );
            replaceBtn.addEventListener("click", () => {
                this.pendingHandChoiceItem = null;
                if (this.handChoiceElement) {
                    this.handChoiceElement.hidden = true;
                }
                const updated = this.onEquip?.(candidate.instanceId, slotId);
                if (updated) this.render(updated);
            });

            card.appendChild(replaceBtn);
            grid.appendChild(card);
        }

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "menu-secondary-btn is-compact";
        cancelBtn.textContent = this.t("ui.cancel", "Cancel");
        cancelBtn.addEventListener("click", () => {
            this.closeHandChoice();
        });

        container.append(heading, candSummary, grid, cancelBtn);
    }

    render(snapshot) {
        const items = snapshot?.inventory ?? [];
        const carried = snapshot?.carriedWeight ?? 0;
        const capacity = snapshot?.carryCapacity ?? 50;

        if (this.weightElement) {
            this.weightElement.textContent = this.t(
                "ui.weightLabel",
                `Weight: ${carried} / ${capacity}`,
                { carried, capacity },
            );
        }

        this.listElement.replaceChildren();

        if (items.length === 0) {
            const emptyEl = document.createElement("p");
            emptyEl.className = "menu-placeholder-note";
            emptyEl.textContent = this.t(
                "ui.emptyBag",
                "Your backpack is empty.",
            );
            this.listElement.appendChild(emptyEl);
            this.renderDetail(null);
            return;
        }

        let inspectedItem = null;

        for (const item of items) {
            if (item.instanceId === this.selectedInstanceId) {
                inspectedItem = item;
            }

            const row = document.createElement("div");
            row.className = "inventory-row";

            const info = document.createElement("div");
            info.className = "attribute-info";

            const title = document.createElement("div");
            title.className = "attribute-name";
            const slotLabel =
                item.slotType === "ring"
                    ? "Ring"
                    : item.slotType === "hand"
                      ? "Hand (Main/Off)"
                      : EQUIPMENT_SLOT_MAP[item.slotType]?.label ?? item.slotType;
            title.textContent = `[${item.glyph}] ${item.name} (${slotLabel})`;

            const statsLine = document.createElement("div");
            statsLine.className = "attribute-desc";
            const summary = formatItemSummary(item);
            statsLine.textContent = summary
                ? `${summary} · ${item.weight ?? 0} wt`
                : `${item.weight ?? 0} wt`;

            info.append(title, statsLine);

            const actions = document.createElement("div");
            actions.className = "inventory-actions";

            const inspectBtn = document.createElement("button");
            inspectBtn.type = "button";
            inspectBtn.className = "menu-secondary-btn is-compact";
            inspectBtn.textContent = this.t("ui.inspect", "Inspect");
            inspectBtn.addEventListener("click", () => {
                this.selectedInstanceId =
                    this.selectedInstanceId === item.instanceId
                        ? null
                        : item.instanceId;
                this.render(snapshot);
            });

            const equipBtn = document.createElement("button");
            equipBtn.type = "button";
            equipBtn.className = "menu-secondary-btn is-compact is-equip";
            equipBtn.textContent = this.t("ui.equip", "Equip");
            equipBtn.addEventListener("click", () => {
                this.handleEquipClick(item, snapshot);
            });

            const dropBtn = document.createElement("button");
            dropBtn.type = "button";
            dropBtn.className = "menu-secondary-btn is-compact";
            dropBtn.textContent = this.t("ui.drop", "Drop");
            dropBtn.addEventListener("click", () => {
                const updated = this.onDrop?.(item.instanceId);
                if (updated) this.render(updated);
            });

            actions.append(inspectBtn, equipBtn, dropBtn);
            row.append(info, actions);
            this.listElement.appendChild(row);
        }

        this.renderDetail(inspectedItem);
    }

    renderDetail(item) {
        if (!this.detailElement) return;
        this.detailElement.replaceChildren();

        if (!item) {
            this.detailElement.hidden = true;
            return;
        }

        this.detailElement.hidden = false;

        const heading = document.createElement("div");
        heading.className = "attribute-name";
        heading.textContent = `${item.name} (${item.tier})`;

        const desc = document.createElement("div");
        desc.className = "attribute-desc";
        desc.textContent = item.description || "";

        const stats = document.createElement("div");
        stats.className = "attribute-desc";
        stats.textContent =
            formatItemSummary(item) ||
            this.t("ui.itemNoEffects", "No passive stat modifiers.");

        this.detailElement.append(heading, desc, stats);
    }
}
