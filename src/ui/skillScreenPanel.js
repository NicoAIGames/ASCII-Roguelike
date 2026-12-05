import {
    SKILL_DEFINITIONS,
    SKILL_TAG_GROUPS,
    SKILL_TIERS,
    filterSkills,
    getMinLevelForTier,
    getSkillDefinition,
    getSubskillsFor,
} from "../skills/skillDefinitions.js";

/**
 * Reusable rich Skill Screen rendering:
 * - Multi-field search bar + multi-choice category tag popups (Tier, Mode, Effects, Resource, Attributes, Stats)
 * - Level-gated collapsible Tier sections (unlocked tiers expanded, higher tiers collapsed by default)
 * - Stackable skill counters (`0/4`) & creation single free Tier-1 pick vs. in-run point spending
 * - Full per-skill page with Overview / Subskills tabs and toggleable plain-English Advanced Details
 */
export class SkillScreenPanel {
    constructor({
        container,
        mode = "progression",
        translator = null,
        onLearnSkill = null,
        onSelectStartingSkill = null,
    }) {
        if (!container) {
            throw new TypeError("SkillScreenPanel requires a container.");
        }

        this.container = container;
        this.mode = mode;
        this.translator = translator;
        this.onLearnSkill = onLearnSkill;
        this.onSelectStartingSkill = onSelectStartingSkill;

        this.searchText = "";
        this.selectedTags = {};
        this.openPopupGroupId = null;
        this.collapsedTiers = new Map();
        this.detailSkillId = null;
        this.detailTab = "overview";
        this.showAdvancedDetails = false;
        this.selectedStartingSkillId = null;
        this.lastSnapshot = null;
    }

    t(key, fallback, params = {}) {
        return this.translator ? this.translator.t(key, params) : fallback;
    }

    getSelectedStartingSkills() {
        return this.selectedStartingSkillId ? [this.selectedStartingSkillId] : [];
    }

    getSummaryLabel() {
        if (!this.selectedStartingSkillId) {
            return this.t("ui.freeTier1SkillBadge", "1 free skill");
        }
        return (
            getSkillDefinition(this.selectedStartingSkillId)?.name ??
            this.selectedStartingSkillId
        );
    }

    resetCreationSelection() {
        this.selectedStartingSkillId = null;
        this.detailSkillId = null;
        this.render(null);
    }

    isTierExpanded(tier, playerLevel) {
        if (this.collapsedTiers.has(tier)) {
            return !this.collapsedTiers.get(tier);
        }
        // Only tiers unlocked at the player's current level start expanded.
        return playerLevel >= getMinLevelForTier(tier);
    }

    toggleTag(groupId, optionId) {
        const current = new Set(this.selectedTags[groupId] ?? []);
        if (current.has(optionId)) {
            current.delete(optionId);
        } else {
            current.add(optionId);
        }
        if (current.size === 0) {
            delete this.selectedTags[groupId];
        } else {
            this.selectedTags[groupId] = [...current];
        }
        this.render(this.lastSnapshot);
    }

    clearFilters() {
        this.searchText = "";
        this.selectedTags = {};
        this.openPopupGroupId = null;
        this.render(this.lastSnapshot);
    }

    buildSkillState(snapshot) {
        if (this.mode === "creation") {
            const picked = this.selectedStartingSkillId;
            return {
                level: 1,
                unspentSkillPoints: picked ? 0 : 1,
                skillRanks: picked ? { [picked]: 1 } : {},
            };
        }
        const exp = snapshot?.experience ?? {
            level: 1,
            unspentSkillPoints: 0,
            skillRanks: {},
        };
        return {
            level: exp.level ?? 1,
            unspentSkillPoints: exp.unspentSkillPoints ?? 0,
            skillRanks: exp.skillRanks ?? {},
        };
    }

    render(snapshot = this.lastSnapshot) {
        this.lastSnapshot = snapshot;
        const state = this.buildSkillState(snapshot);

        // Preserve cursor & focus inside the search box when typing.
        const wasSearchFocused =
            typeof document !== "undefined" &&
            document.activeElement?.dataset?.role === "skill-search-input";

        this.container.replaceChildren();

        if (this.detailSkillId) {
            const skill = getSkillDefinition(this.detailSkillId);
            if (skill) {
                this.renderDetailPage(skill, state);
                return;
            }
            this.detailSkillId = null;
        }

        this.renderHeaderToolbar(state, wasSearchFocused);
        this.renderTierSections(state);
    }

    renderHeaderToolbar(state, refocusSearch = false) {
        const toolbar = document.createElement("div");
        toolbar.className = "skill-filter-toolbar";

        const topRow = document.createElement("div");
        topRow.className = "skill-search-row";

        const searchInput = document.createElement("input");
        searchInput.type = "search";
        searchInput.className = "skill-search-input";
        searchInput.dataset.role = "skill-search-input";
        searchInput.placeholder = this.t(
            "ui.searchSkillsPlaceholder",
            "Search skills by name, tag, stat, or effect...",
        );
        searchInput.value = this.searchText;
        searchInput.addEventListener("input", (event) => {
            this.searchText = event.target.value;
            this.render(this.lastSnapshot);
        });

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "menu-secondary-btn is-compact";
        clearBtn.textContent = this.t("ui.clearFilters", "Clear Filters");
        const hasFilters =
            this.searchText.trim().length > 0 ||
            Object.keys(this.selectedTags).length > 0;
        clearBtn.disabled = !hasFilters;
        clearBtn.addEventListener("click", () => this.clearFilters());

        topRow.append(searchInput, clearBtn);

        const tagBar = document.createElement("div");
        tagBar.className = "skill-tag-filter-bar";

        for (const group of SKILL_TAG_GROUPS) {
            const wrapper = document.createElement("div");
            wrapper.className = "skill-tag-dropdown-wrap";

            const selectedCount = this.selectedTags[group.id]?.length ?? 0;
            const trigger = document.createElement("button");
            trigger.type = "button";
            trigger.className = "menu-secondary-btn is-compact skill-tag-trigger";
            if (selectedCount > 0) trigger.classList.add("is-active");
            trigger.textContent =
                selectedCount > 0
                    ? `${group.label} (${selectedCount})`
                    : `${group.label} ▾`;
            trigger.addEventListener("click", () => {
                this.openPopupGroupId =
                    this.openPopupGroupId === group.id ? null : group.id;
                this.render(this.lastSnapshot);
            });

            wrapper.appendChild(trigger);

            if (this.openPopupGroupId === group.id) {
                const popup = document.createElement("div");
                popup.className = "skill-tag-popup";
                popup.setAttribute("role", "group");
                popup.setAttribute("aria-label", `${group.label} tags`);

                for (const opt of group.options) {
                    const labelEl = document.createElement("label");
                    labelEl.className = "skill-tag-option";

                    const checkbox = document.createElement("input");
                    checkbox.type = "checkbox";
                    checkbox.checked = (
                        this.selectedTags[group.id] ?? []
                    ).includes(opt.id);
                    checkbox.addEventListener("change", () => {
                        this.toggleTag(group.id, opt.id);
                    });

                    const span = document.createElement("span");
                    span.textContent = opt.label;
                    labelEl.append(checkbox, span);
                    popup.appendChild(labelEl);
                }

                wrapper.appendChild(popup);
            }

            tagBar.appendChild(wrapper);
        }

        if (this.mode === "creation") {
            const note = document.createElement("div");
            note.className = "attribute-points-remaining";
            note.textContent = this.selectedStartingSkillId
                ? `Starting Tier 1 Skill: ${getSkillDefinition(this.selectedStartingSkillId)?.name ?? ""} (click another to swap)`
                : "Free Tier 1 Skill Available: 1 / 1";
            toolbar.append(note);
        }

        toolbar.append(topRow, tagBar);
        this.container.appendChild(toolbar);

        if (refocusSearch && typeof searchInput.focus === "function") {
            searchInput.focus();
        }
    }

    renderTierSections(state) {
        const hasSearchOrTags =
            this.searchText.trim().length > 0 ||
            Object.keys(this.selectedTags).length > 0;

        // When searching/filtering by tags, show subskills ONLY if the player already owns the parent skill.
        const ownedSkillIds =
            this.mode === "creation" ? {} : state.skillRanks;
        const filtered = filterSkills(SKILL_DEFINITIONS, {
            searchText: this.searchText,
            selectedTags: this.selectedTags,
            includeSubskills: hasSearchOrTags,
            ownedSkillIds,
        });

        if (filtered.length === 0) {
            const empty = document.createElement("p");
            empty.className = "menu-placeholder-note";
            empty.textContent = this.t(
                "ui.noMatchingSkills",
                "No skills match your active search and tag filters.",
            );
            this.container.appendChild(empty);
            return;
        }

        for (const tier of SKILL_TIERS) {
            const tierSkills = filtered.filter((s) => s.tier === tier);
            if (tierSkills.length === 0) continue;

            const minLevel = getMinLevelForTier(tier);
            const tierUnlocked = state.level >= minLevel;
            const expanded = hasSearchOrTags
                ? true
                : this.isTierExpanded(tier, state.level);

            const section = document.createElement("section");
            section.className = "skill-tier-section";

            const headerBtn = document.createElement("button");
            headerBtn.type = "button";
            headerBtn.className = "skill-tier-header";
            const statusText = tierUnlocked
                ? "Unlocked"
                : `Unlocks at Level ${minLevel}`;
            headerBtn.textContent = `${expanded ? "▼" : "▶"} Tier ${tier} (${tierSkills.length}) · ${statusText}`;
            headerBtn.addEventListener("click", () => {
                this.collapsedTiers.set(tier, expanded);
                this.render(this.lastSnapshot);
            });

            section.appendChild(headerBtn);

            if (expanded) {
                const list = document.createElement("div");
                list.className = "attribute-list";
                for (const skill of tierSkills) {
                    list.appendChild(this.buildSkillRow(skill, state));
                }
                section.appendChild(list);
            }

            this.container.appendChild(section);
        }
    }

    buildActionButtonForSkill(skill, state) {
        const currentRank = state.skillRanks[skill.id] ?? 0;
        const maxStacks = skill.maxStacks ?? 1;
        const minLevel = getMinLevelForTier(skill.tier);
        const tierUnlocked = state.level >= minLevel;
        const parentMet =
            !skill.parentSkillId ||
            (state.skillRanks[skill.parentSkillId] ?? 0) > 0;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "attribute-step-btn is-plus";

        if (this.mode === "creation") {
            const isSelected = this.selectedStartingSkillId === skill.id;
            const creationEligible =
                skill.tier === 1 && !skill.parentSkillId;
            if (!creationEligible) {
                btn.textContent = skill.parentSkillId
                    ? "Subskill"
                    : `Lv ${minLevel}`;
                btn.disabled = true;
            } else if (isSelected) {
                btn.textContent = "Selected";
                btn.classList.add("is-equip");
                btn.addEventListener("click", () => {
                    this.selectedStartingSkillId = null;
                    this.onSelectStartingSkill?.(null);
                    this.render(this.lastSnapshot);
                });
            } else {
                btn.textContent = "Select";
                btn.addEventListener("click", () => {
                    this.selectedStartingSkillId = skill.id;
                    this.onSelectStartingSkill?.(skill.id);
                    this.render(this.lastSnapshot);
                });
            }
            return btn;
        }

        if (currentRank >= maxStacks) {
            btn.textContent = maxStacks > 1 ? `Max (${currentRank}/${maxStacks})` : "Learned";
            btn.disabled = true;
            return btn;
        }

        if (!tierUnlocked) {
            btn.textContent = `Req Lv ${minLevel}`;
            btn.disabled = true;
            return btn;
        }

        if (!parentMet) {
            btn.textContent = "Req Parent";
            btn.disabled = true;
            return btn;
        }

        btn.textContent =
            maxStacks > 1
                ? `Learn (${currentRank}/${maxStacks})`
                : "Learn (1 pt)";
        btn.disabled = state.unspentSkillPoints <= 0;
        btn.addEventListener("click", () => {
            const updated = this.onLearnSkill?.(skill.id);
            if (updated) this.render(updated);
        });
        return btn;
    }

    buildSkillRow(skill, state) {
        const row = document.createElement("div");
        row.className = "attribute-row skill-row";

        const info = document.createElement("div");
        info.className = "attribute-info";

        const title = document.createElement("div");
        title.className = "attribute-name";
        const modeTag = skill.mode.toUpperCase();
        const costTag =
            skill.resource !== "none" && skill.resourceCost > 0
                ? ` · ${skill.resourceCost} ${skill.resource}`
                : "";
        const rank = state.skillRanks[skill.id] ?? 0;
        const rankTag =
            (skill.maxStacks ?? 1) > 1
                ? ` [${rank}/${skill.maxStacks}]`
                : rank > 0
                  ? " [Learned]"
                  : "";
        title.textContent = `${skill.name} (${modeTag}${costTag})${rankTag}`;

        const desc = document.createElement("div");
        desc.className = "attribute-desc";
        desc.textContent = skill.summary;

        info.append(title, desc);

        const actions = document.createElement("div");
        actions.className = "inventory-actions";

        const detailsBtn = document.createElement("button");
        detailsBtn.type = "button";
        detailsBtn.className = "menu-secondary-btn is-compact";
        detailsBtn.textContent = this.t("ui.details", "Details");
        detailsBtn.addEventListener("click", () => {
            this.detailSkillId = skill.id;
            this.detailTab = "overview";
            this.showAdvancedDetails = false;
            this.render(this.lastSnapshot);
        });

        const learnBtn = this.buildActionButtonForSkill(skill, state);
        actions.append(detailsBtn, learnBtn);
        row.append(info, actions);
        return row;
    }

    renderDetailPage(skill, state) {
        const header = document.createElement("div");
        header.className = "skill-detail-header";

        const backBtn = document.createElement("button");
        backBtn.type = "button";
        backBtn.className = "menu-secondary-btn is-compact";
        backBtn.textContent = this.t("ui.backToSkills", "← All Skills");
        backBtn.addEventListener("click", () => {
            this.detailSkillId = null;
            this.render(this.lastSnapshot);
        });

        const title = document.createElement("h3");
        title.className = "skill-detail-title";
        title.textContent = `${skill.name} (Tier ${skill.tier} · ${skill.mode})`;

        const learnBtn = this.buildActionButtonForSkill(skill, state);
        header.append(backBtn, title, learnBtn);

        const subskills = getSubskillsFor(skill.id);

        const tabsRow = document.createElement("div");
        tabsRow.className = "level-up-tabs";

        const overviewTab = document.createElement("button");
        overviewTab.type = "button";
        overviewTab.className = "level-up-tab-btn";
        overviewTab.classList.toggle("is-active", this.detailTab === "overview");
        overviewTab.textContent = "Overview";
        overviewTab.addEventListener("click", () => {
            this.detailTab = "overview";
            this.render(this.lastSnapshot);
        });

        const subskillsTab = document.createElement("button");
        subskillsTab.type = "button";
        subskillsTab.className = "level-up-tab-btn";
        subskillsTab.classList.toggle(
            "is-active",
            this.detailTab === "subskills",
        );
        subskillsTab.textContent = `Subskills (${subskills.length})`;
        subskillsTab.addEventListener("click", () => {
            this.detailTab = "subskills";
            this.render(this.lastSnapshot);
        });

        tabsRow.append(overviewTab, subskillsTab);
        this.container.append(header, tabsRow);

        if (this.detailTab === "subskills") {
            if (subskills.length === 0) {
                const none = document.createElement("p");
                none.className = "menu-placeholder-note";
                none.textContent = "This skill does not have any subskills yet.";
                this.container.appendChild(none);
                return;
            }
            const subList = document.createElement("div");
            subList.className = "attribute-list";
            for (const sub of subskills) {
                subList.appendChild(this.buildSkillRow(sub, state));
            }
            this.container.appendChild(subList);
            return;
        }

        const desc = document.createElement("p");
        desc.className = "menu-subtitle-note";
        desc.textContent = skill.fullDescription;

        const tagsLine = document.createElement("div");
        tagsLine.className = "skill-detail-tags";
        const tags = [
            `Tier ${skill.tier} (Lv ${getMinLevelForTier(skill.tier)}+)`,
            skill.mode,
            skill.resource !== "none"
                ? `${skill.resourceCost} ${skill.resource}`
                : "No Resource",
            ...skill.effects.map((e) => e.replace(/_/g, " ")),
        ];
        tagsLine.textContent = `Tags: ${tags.join(" · ")}`;

        const advBtn = document.createElement("button");
        advBtn.type = "button";
        advBtn.className = "menu-secondary-btn is-compact";
        advBtn.textContent = this.showAdvancedDetails
            ? "Hide Advanced Details"
            : "Show Advanced Details";
        advBtn.addEventListener("click", () => {
            this.showAdvancedDetails = !this.showAdvancedDetails;
            this.render(this.lastSnapshot);
        });

        this.container.append(desc, tagsLine, advBtn);

        if (this.showAdvancedDetails && skill.advancedDetails.length > 0) {
            const advBox = document.createElement("ul");
            advBox.className = "skill-advanced-list";
            for (const line of skill.advancedDetails) {
                const li = document.createElement("li");
                li.textContent = line;
                advBox.appendChild(li);
            }
            this.container.appendChild(advBox);
        }
    }
}
