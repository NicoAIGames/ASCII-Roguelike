import { ATTRIBUTE_IDS } from "../components/attributeComponent.js";
import {
    LEVEL_UP_SKILL_INTERVAL,
    PLACEHOLDER_SKILLS,
    computeDerivedAttributeStats,
} from "../systems/attributeRules.js";

const ATTRIBUTE_LABELS = Object.freeze({
    strength: ["attr.strength", "Strength", "attr.strengthDesc", "Melee damage & carry weight"],
    constitution: ["attr.constitution", "Constitution", "attr.constitutionDesc", "Max HP & regen delay"],
    toughness: ["attr.toughness", "Toughness", "attr.toughnessDesc", "Flat/% armor & scaling"],
    dexterity: ["attr.dexterity", "Dexterity", "attr.dexterityDesc", "To-Hit, Evasion & Speed"],
    intelligence: ["attr.intelligence", "Intelligence", "attr.intelligenceDesc", "Mana & magic power"],
    willpower: ["attr.willpower", "Willpower", "attr.willpowerDesc", "Mental, CC & death save"],
    charisma: ["attr.charisma", "Charisma", "attr.charismaDesc", "NPC & social interactions"],
    luck: ["attr.luck", "Luck", "attr.luckDesc", "Loot drop & gear quality"],
});

/**
 * Renders the in-run Level-Up / Character Progression overlay, allowing the
 * player to spend attribute points (+1 per rank, uncapped) and, starting at
 * every 5th level, view/purchase skills from the Skills submenu tab.
 */
export class LevelUpPanel {
    constructor({
        panel,
        headerMetaElement = null,
        tabsElement = null,
        attributesTabButton = null,
        skillsTabButton = null,
        contentElement,
        previewElement = null,
        translator = null,
        onSpendAttribute = null,
        onBuySkill = null,
    }) {
        if (!panel || !contentElement) {
            throw new TypeError(
                "LevelUpPanel requires panel and contentElement.",
            );
        }

        this.panel = panel;
        this.headerMetaElement = headerMetaElement;
        this.tabsElement = tabsElement;
        this.attributesTabButton = attributesTabButton;
        this.skillsTabButton = skillsTabButton;
        this.contentElement = contentElement;
        this.previewElement = previewElement;
        this.translator = translator;
        this.onSpendAttribute = onSpendAttribute;
        this.onBuySkill = onBuySkill;

        this.activeTab = "attributes";
        this.lastSnapshot = null;
        this.isOpen = false;

        this.attributesTabButton?.addEventListener("click", () => {
            this.activeTab = "attributes";
            if (this.lastSnapshot) this.render(this.lastSnapshot);
        });

        this.skillsTabButton?.addEventListener("click", () => {
            this.activeTab = "skills";
            if (this.lastSnapshot) this.render(this.lastSnapshot);
        });
    }

    t(key, fallback, params = {}) {
        return this.translator ? this.translator.t(key, params) : fallback;
    }

    hasSkillsUnlocked(snapshot) {
        const exp = snapshot?.experience;
        if (!exp) return false;
        return (
            exp.level >= LEVEL_UP_SKILL_INTERVAL ||
            exp.unspentSkillPoints > 0 ||
            (exp.purchasedSkills?.length ?? 0) > 0
        );
    }

    open(snapshot) {
        this.activeTab = "attributes";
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
        this.lastSnapshot = snapshot;
        const exp = snapshot?.experience ?? {
            level: 1,
            xp: 0,
            xpToNext: 25,
            unspentAttributePoints: 0,
            unspentSkillPoints: 0,
            purchasedSkills: [],
        };
        const attributes = snapshot?.attributes ?? {};
        const skillsUnlocked = this.hasSkillsUnlocked(snapshot);

        if (!skillsUnlocked && this.activeTab === "skills") {
            this.activeTab = "attributes";
        }

        if (this.headerMetaElement) {
            const levelText = this.t("ui.level", `Lv ${exp.level}`, {
                level: exp.level,
            });
            const xpText = this.t(
                "ui.xpDisplay",
                `XP ${exp.xp} / ${exp.xpToNext}`,
                { xp: exp.xp, xpToNext: exp.xpToNext },
            );
            const attrPtsText = this.t(
                "ui.attributePointsLabel",
                `Attribute Points: ${exp.unspentAttributePoints}`,
                { count: exp.unspentAttributePoints },
            );
            const skillPtsText = skillsUnlocked
                ? ` · ${this.t(
                      "ui.skillPointsLabel",
                      `Skill Points: ${exp.unspentSkillPoints}`,
                      { count: exp.unspentSkillPoints },
                  )}`
                : "";

            this.headerMetaElement.textContent = `${levelText} · ${xpText} · ${attrPtsText}${skillPtsText}`;
        }

        if (this.tabsElement) {
            this.tabsElement.hidden = !skillsUnlocked;
        }
        this.attributesTabButton?.classList.toggle(
            "is-active",
            this.activeTab === "attributes",
        );
        this.skillsTabButton?.classList.toggle(
            "is-active",
            this.activeTab === "skills",
        );

        this.contentElement.replaceChildren();

        if (this.activeTab === "skills" && skillsUnlocked) {
            this.renderSkills(exp);
        } else {
            this.renderAttributes(attributes, exp);
            if (!skillsUnlocked) {
                const hint = document.createElement("p");
                hint.className = "menu-subtitle-note";
                const nextSkillLevel =
                    Math.floor(exp.level / LEVEL_UP_SKILL_INTERVAL + 1) *
                    LEVEL_UP_SKILL_INTERVAL;
                hint.textContent = this.t(
                    "ui.skillsUnlockedHint",
                    `Unlocks every 5 levels (next at Level ${nextSkillLevel}).`,
                    { level: nextSkillLevel },
                );
                this.contentElement.appendChild(hint);
            }
        }

        this.renderPreview(attributes);
    }

    renderAttributes(attributes, exp) {
        const unspent = exp.unspentAttributePoints ?? 0;

        for (const id of ATTRIBUTE_IDS) {
            const [labelKey, fallbackLabel, descKey, fallbackDesc] =
                ATTRIBUTE_LABELS[id];
            const rank = attributes[id] ?? 0;

            const row = document.createElement("div");
            row.className = "attribute-row";

            const info = document.createElement("div");
            info.className = "attribute-info";

            const nameEl = document.createElement("div");
            nameEl.className = "attribute-name";
            nameEl.textContent = this.t(labelKey, fallbackLabel);

            const descEl = document.createElement("div");
            descEl.className = "attribute-desc";
            descEl.textContent = this.t(descKey, fallbackDesc);

            info.append(nameEl, descEl);

            const stepper = document.createElement("div");
            stepper.className = "attribute-stepper";

            const valueEl = document.createElement("span");
            valueEl.className = "attribute-value";
            valueEl.textContent = String(rank);

            const addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "attribute-step-btn is-plus";
            addBtn.textContent = "+1 (1 pt)";
            addBtn.disabled = unspent <= 0;
            addBtn.setAttribute("aria-label", `Increase ${fallbackLabel}`);
            addBtn.addEventListener("click", () => {
                const updated = this.onSpendAttribute?.(id);
                if (updated) this.render(updated);
            });

            stepper.append(valueEl, addBtn);
            row.append(info, stepper);
            this.contentElement.appendChild(row);
        }
    }

    renderSkills(exp) {
        const purchased = new Set(exp.purchasedSkills ?? []);
        const unspent = exp.unspentSkillPoints ?? 0;

        for (const skill of PLACEHOLDER_SKILLS) {
            const isLearned = purchased.has(skill.id);

            const row = document.createElement("div");
            row.className = "attribute-row";

            const info = document.createElement("div");
            info.className = "attribute-info";

            const nameEl = document.createElement("div");
            nameEl.className = "attribute-name";
            nameEl.textContent = this.t(skill.nameKey, skill.fallbackName);

            const descEl = document.createElement("div");
            descEl.className = "attribute-desc";
            descEl.textContent = this.t(skill.descKey, skill.fallbackDesc);

            info.append(nameEl, descEl);

            const actionBtn = document.createElement("button");
            actionBtn.type = "button";
            actionBtn.className = "attribute-step-btn is-plus";
            actionBtn.textContent = isLearned
                ? this.t("ui.learnedSkill", "Learned")
                : `${this.t("ui.buySkill", "Learn")} (1 pt)`;
            actionBtn.disabled = isLearned || unspent <= 0;
            actionBtn.addEventListener("click", () => {
                const updated = this.onBuySkill?.(skill.id);
                if (updated) this.render(updated);
            });

            row.append(info, actionBtn);
            this.contentElement.appendChild(row);
        }
    }

    renderPreview(attributes) {
        if (!this.previewElement) return;
        const derived = computeDerivedAttributeStats(attributes);
        const speed = Math.max(0.1, 1 + derived.speedBonus);
        this.previewElement.replaceChildren();

        const items = [
            { label: this.t("ui.hp", "HP"), value: String(derived.maxHealth) },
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
