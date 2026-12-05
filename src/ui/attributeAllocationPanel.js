import { ATTRIBUTE_IDS } from "../components/attributeComponent.js";
import {
    STARTING_FREE_ATTRIBUTE_POINTS,
    getCharacterCreationPointCost,
    getTotalCharacterCreationCost,
    computeDerivedAttributeStats,
} from "../systems/attributeRules.js";

const ATTRIBUTE_META = Object.freeze({
    strength: {
        labelKey: "attr.strength",
        fallbackLabel: "Strength",
        descKey: "attr.strengthDesc",
        fallbackDesc: "Melee damage & carry capacity",
    },
    constitution: {
        labelKey: "attr.constitution",
        fallbackLabel: "Constitution",
        descKey: "attr.constitutionDesc",
        fallbackDesc: "Max HP (50 + 10×CON) & out-of-combat HP regen",
    },
    endurance: {
        labelKey: "attr.endurance",
        fallbackLabel: "Endurance",
        descKey: "attr.enduranceDesc",
        fallbackDesc: "Max Stamina (20 + 5×END) & poison/fatigue resist",
    },
    toughness: {
        labelKey: "attr.toughness",
        fallbackLabel: "Toughness",
        descKey: "attr.toughnessDesc",
        fallbackDesc: "Base flat/% armor & armor scaling",
    },
    dexterity: {
        labelKey: "attr.dexterity",
        fallbackLabel: "Dexterity",
        descKey: "attr.dexterityDesc",
        fallbackDesc: "To-Hit, Evasion, Speed & stealth",
    },
    intelligence: {
        labelKey: "attr.intelligence",
        fallbackLabel: "Intelligence",
        descKey: "attr.intelligenceDesc",
        fallbackDesc: "Mana & magic power",
    },
    willpower: {
        labelKey: "attr.willpower",
        fallbackLabel: "Willpower",
        descKey: "attr.willpowerDesc",
        fallbackDesc: "Mental, CC & instant-death resist",
    },
    charisma: {
        labelKey: "attr.charisma",
        fallbackLabel: "Charisma",
        descKey: "attr.charismaDesc",
        fallbackDesc: "NPC & social interactions",
    },
    luck: {
        labelKey: "attr.luck",
        fallbackLabel: "Luck",
        descKey: "attr.luckDesc",
        fallbackDesc: "Logarithmic enemy gear quality & drop survival",
    },
});

function createZeroAttributes() {
    const attrs = {};
    for (const id of ATTRIBUTE_IDS) {
        attrs[id] = 0;
    }
    return attrs;
}

function createBalancedAttributes() {
    const attrs = {};
    for (const id of ATTRIBUTE_IDS) {
        attrs[id] = 1;
    }
    return attrs;
}

/**
 * Interactive Character Creation point-buy submenu for allocating the 7 core
 * attributes using escalating pre-run costs and displaying live derived stats.
 */
export class AttributeAllocationPanel {
    constructor({
        pointsElement = null,
        listElement,
        previewElement = null,
        resetButton = null,
        balancedButton = null,
        translator = null,
        pointBudget = STARTING_FREE_ATTRIBUTE_POINTS,
        onChange = null,
    }) {
        if (!listElement) {
            throw new TypeError(
                "AttributeAllocationPanel requires a listElement.",
            );
        }

        this.pointsElement = pointsElement;
        this.listElement = listElement;
        this.previewElement = previewElement;
        this.resetButton = resetButton;
        this.balancedButton = balancedButton;
        this.translator = translator;
        this.pointBudget = pointBudget;
        this.onChange = onChange;

        // Default to balanced (1 in all 7 attributes = 7 points spent) so
        // quick-start players immediately enter with a complete build.
        this.attributes = createBalancedAttributes();

        this.resetButton?.addEventListener("click", () => {
            this.resetAll();
        });

        this.balancedButton?.addEventListener("click", () => {
            this.applyBalanced();
        });

        this.render();
    }

    t(key, fallback, params = {}) {
        return this.translator ? this.translator.t(key, params) : fallback;
    }

    /** Returns total character-creation points currently spent across all attributes. */
    getSpentPoints() {
        let spent = 0;
        for (const id of ATTRIBUTE_IDS) {
            spent += getTotalCharacterCreationCost(this.attributes[id]);
        }
        return spent;
    }

    /** Returns remaining unspent creation points. */
    getRemainingPoints() {
        return Math.max(0, this.pointBudget - this.getSpentPoints());
    }

    /** Returns a cloned attribute map suitable for `GameSession.characterConfig.attributes`. */
    getAttributes() {
        return { ...this.attributes };
    }

    /** Attempts to raise `attributeId` by 1 if sufficient points remain. */
    increase(attributeId) {
        if (!ATTRIBUTE_IDS.includes(attributeId)) return false;

        const current = this.attributes[attributeId];
        const cost = getCharacterCreationPointCost(current);
        if (this.getRemainingPoints() < cost) {
            return false;
        }

        this.attributes[attributeId] = current + 1;
        this.render();
        this.onChange?.(this.getAttributes(), this.getRemainingPoints());
        return true;
    }

    /** Attempts to lower `attributeId` by 1 and refund its rank cost. */
    decrease(attributeId) {
        if (!ATTRIBUTE_IDS.includes(attributeId)) return false;

        const current = this.attributes[attributeId];
        if (current <= 0) {
            return false;
        }

        this.attributes[attributeId] = current - 1;
        this.render();
        this.onChange?.(this.getAttributes(), this.getRemainingPoints());
        return true;
    }

    /** Resets all 7 attributes to 0, freeing the entire point budget for specialization. */
    resetAll() {
        this.attributes = createZeroAttributes();
        this.render();
        this.onChange?.(this.getAttributes(), this.getRemainingPoints());
    }

    /** Allocates 1 rank into each of the 7 attributes. */
    applyBalanced() {
        this.attributes = createBalancedAttributes();
        this.render();
        this.onChange?.(this.getAttributes(), this.getRemainingPoints());
    }

    /** Formats a short summary badge for the parent Character Creation button. */
    getSummaryLabel() {
        const remaining = this.getRemainingPoints();
        if (remaining > 0) {
            return this.t(
                "ui.pointsLeftBadge",
                `${remaining} pts left`,
                { count: remaining },
            );
        }

        return this.t("ui.allPointsSpent", "Allocated");
    }

    /** Re-renders remaining points, attribute rows, and derived preview stats. */
    render() {
        const remaining = this.getRemainingPoints();

        if (this.pointsElement) {
            this.pointsElement.textContent = this.t(
                "ui.availablePoints",
                `Points Remaining: ${remaining} / ${this.pointBudget}`,
                { remaining, budget: this.pointBudget },
            );
        }

        this.listElement.replaceChildren();

        for (const id of ATTRIBUTE_IDS) {
            const meta = ATTRIBUTE_META[id];
            const rank = this.attributes[id];
            const nextCost = getCharacterCreationPointCost(rank);

            const row = document.createElement("div");
            row.className = "attribute-row";

            const info = document.createElement("div");
            info.className = "attribute-info";

            const nameEl = document.createElement("div");
            nameEl.className = "attribute-name";
            nameEl.textContent = this.t(meta.labelKey, meta.fallbackLabel);

            const descEl = document.createElement("div");
            descEl.className = "attribute-desc";
            descEl.textContent = this.t(meta.descKey, meta.fallbackDesc);

            info.append(nameEl, descEl);

            const stepper = document.createElement("div");
            stepper.className = "attribute-stepper";

            const minusBtn = document.createElement("button");
            minusBtn.type = "button";
            minusBtn.className = "attribute-step-btn";
            minusBtn.textContent = "−";
            minusBtn.disabled = rank <= 0;
            minusBtn.setAttribute(
                "aria-label",
                `Decrease ${meta.fallbackLabel}`,
            );
            minusBtn.addEventListener("click", () => this.decrease(id));

            const valueEl = document.createElement("span");
            valueEl.className = "attribute-value";
            valueEl.textContent = String(rank);

            const plusBtn = document.createElement("button");
            plusBtn.type = "button";
            plusBtn.className = "attribute-step-btn is-plus";
            plusBtn.textContent = `+ (${nextCost})`;
            plusBtn.disabled = remaining < nextCost;
            plusBtn.setAttribute(
                "aria-label",
                `Increase ${meta.fallbackLabel} (cost ${nextCost})`,
            );
            plusBtn.addEventListener("click", () => this.increase(id));

            stepper.append(minusBtn, valueEl, plusBtn);
            row.append(info, stepper);
            this.listElement.appendChild(row);
        }

        this.renderPreview();
    }

    /** Renders live derived combat and survival stats beneath the attribute rows. */
    renderPreview() {
        if (!this.previewElement) return;

        const derived = computeDerivedAttributeStats(this.attributes);
        const speed = Math.max(0.1, 1 + derived.speedBonus);
        this.previewElement.replaceChildren();

        const items = [
            {
                label: this.t("ui.hp", "HP"),
                value: String(derived.maxHealth),
            },
            {
                label: this.t("ui.stamina", "STA"),
                value: String(derived.maxStamina),
            },
            {
                label: this.t("ui.mana", "MP"),
                value: String(derived.maxMana),
            },
            {
                label: this.t("ui.previewMelee", "Melee Dmg"),
                value: `+${derived.meleeDamageBonus}`,
            },
            {
                label: this.t("ui.previewHitDodge", "Hit / Dodge"),
                value: `+${derived.toHit} / +${derived.evasion}`,
            },
            {
                label: this.t("ui.previewArmor", "Armor"),
                value: `${derived.baseFlatArmor} flat · ${derived.basePercentArmor}%`,
            },
            {
                label: this.t("ui.previewSpeed", "Speed"),
                value: `${speed.toFixed(2)}x`,
            },
            {
                label: this.t("ui.previewDeathResist", "Death Save"),
                value: `${Math.round(derived.instantDeathResistance * 100)}%`,
            },
            {
                label: this.t("ui.previewLuck", "Loot Drop Bonus"),
                value: `+${Math.round(derived.dropSurvivalBonus * 100)}%`,
            },
        ];

        for (const item of items) {
            const box = document.createElement("div");
            box.className = "attribute-preview-item";

            const labelEl = document.createElement("span");
            labelEl.className = "attribute-preview-label";
            labelEl.textContent = item.label;

            const valueEl = document.createElement("span");
            valueEl.className = "attribute-preview-value";
            valueEl.textContent = item.value;

            box.append(labelEl, valueEl);
            this.previewElement.appendChild(box);
        }
    }
}
