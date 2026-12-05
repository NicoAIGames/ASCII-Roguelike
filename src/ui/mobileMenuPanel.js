/**
 * Scrollable extra menu overlay for mobile screens (replaces right-side buttons).
 * Lists Dev Settings as the first submenu, followed by active tools and
 * placeholders for future RPG screens (Inventory, Equipment, Character, Skills, Spells).
 */
export class MobileMenuPanel {
    constructor({
        panel,
        contentElement,
        translator = null,
        getDevState = () => ({ revealAll: false, invulnerable: false }),
        getExperienceState = () => ({
            level: 1,
            unspentAttributePoints: 0,
            unspentSkillPoints: 0,
        }),
        isFullscreenActive = () => false,
        onToggleRevealMap,
        onToggleInvulnerable,
        onTeleportUpStairs,
        onTeleportDownStairs,
        onToggleFullscreen,
        onOpenLevelUp,
        onOpenInventory = null,
        onOpenEquipment = null,
        onOpenActionLog,
        onOpenSettings,
        onSelectPlaceholder,
    }) {
        if (!panel || !contentElement) {
            throw new TypeError(
                "MobileMenuPanel requires panel and contentElement.",
            );
        }

        this.panel = panel;
        this.contentElement = contentElement;
        this.translator = translator;
        this.getDevState = getDevState;
        this.getExperienceState = getExperienceState;
        this.isFullscreenActive = isFullscreenActive;

        this.onToggleRevealMap = onToggleRevealMap;
        this.onToggleInvulnerable = onToggleInvulnerable;
        this.onTeleportUpStairs = onTeleportUpStairs;
        this.onTeleportDownStairs = onTeleportDownStairs;
        this.onToggleFullscreen = onToggleFullscreen;
        this.onOpenLevelUp = onOpenLevelUp;
        this.onOpenInventory = onOpenInventory;
        this.onOpenEquipment = onOpenEquipment;
        this.onOpenActionLog = onOpenActionLog;
        this.onOpenSettings = onOpenSettings;
        this.onSelectPlaceholder = onSelectPlaceholder;

        this.isOpen = false;
    }

    t(key, fallback) {
        return this.translator ? this.translator.t(key) : fallback;
    }

    open() {
        this.render();
        this.panel.hidden = false;
        this.panel.setAttribute("aria-hidden", "false");
        this.isOpen = true;
    }

    close() {
        this.panel.hidden = true;
        this.panel.setAttribute("aria-hidden", "true");
        this.isOpen = false;
    }

    createSection(titleText, items) {
        const section = document.createElement("div");
        section.className = "mobile-menu-section";

        const title = document.createElement("h3");
        title.className = "mobile-menu-section-title";
        title.textContent = titleText;
        section.appendChild(title);

        for (const item of items) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "mobile-menu-item";
            if (item.placeholder) {
                button.classList.add("is-placeholder");
            }

            const label = document.createElement("span");
            label.textContent = item.label;
            button.appendChild(label);

            if (item.badge !== undefined && item.badge !== null) {
                const badge = document.createElement("span");
                badge.className = "mobile-menu-item-badge";
                badge.textContent = item.badge;
                button.appendChild(badge);
            }

            button.addEventListener("click", () => item.onClick());
            section.appendChild(button);
        }

        return section;
    }

    render() {
        this.contentElement.replaceChildren();

        const devState = this.getDevState();
        const onLabel = this.t("ui.on", "On");
        const offLabel = this.t("ui.off", "Off");
        const soonLabel = this.t("ui.comingSoon", "Coming Soon");

        // 1. Dev Settings MUST appear first per mobile design specification.
        this.contentElement.appendChild(
            this.createSection(this.t("ui.devSettings", "Dev Settings"), [
                {
                    label: this.t("ui.revealMap", "Reveal Map"),
                    badge: devState.revealAll ? onLabel : offLabel,
                    onClick: () => {
                        this.onToggleRevealMap?.();
                        this.render();
                    },
                },
                {
                    label: this.t("ui.invulnerability", "Invulnerability"),
                    badge: devState.invulnerable ? onLabel : offLabel,
                    onClick: () => {
                        this.onToggleInvulnerable?.();
                        this.render();
                    },
                },
                {
                    label: this.t("ui.teleportUpStairs", "Teleport: Up Stairs"),
                    onClick: () => {
                        this.onTeleportUpStairs?.();
                    },
                },
                {
                    label: this.t(
                        "ui.teleportDownStairs",
                        "Teleport: Down Stairs",
                    ),
                    onClick: () => {
                        this.onTeleportDownStairs?.();
                    },
                },
            ]),
        );

        // 2. Active tools (Inventory, Equipment, Level Up, Fullscreen, Action Log, Settings).
        const expState = this.getExperienceState();
        const totalUnspent =
            (expState.unspentAttributePoints ?? 0) +
            (expState.unspentSkillPoints ?? 0);

        this.contentElement.appendChild(
            this.createSection(this.t("ui.menu", "Menu"), [
                {
                    label: this.t("ui.inventory", "Inventory"),
                    onClick: () => this.onOpenInventory?.(),
                },
                {
                    label: this.t("ui.equipment", "Equipment"),
                    onClick: () => this.onOpenEquipment?.(),
                },
                {
                    label: this.t("ui.levelUp", "Level Up"),
                    badge:
                        totalUnspent > 0
                            ? String(totalUnspent)
                            : this.t("ui.level", `Lv ${expState.level}`, {
                                  level: expState.level,
                              }),
                    onClick: () => this.onOpenLevelUp?.(),
                },
                {
                    label: this.t("ui.fullscreen", "Fullscreen"),
                    badge: this.isFullscreenActive() ? onLabel : offLabel,
                    onClick: async () => {
                        await this.onToggleFullscreen?.();
                        this.render();
                    },
                },
                {
                    label: this.t("ui.actionLog", "Action Log"),
                    onClick: () => this.onOpenActionLog?.(),
                },
                {
                    label: this.t("ui.settings", "Settings"),
                    onClick: () => this.onOpenSettings?.(),
                },
            ]),
        );

        // 3. Future game screens (placeholders ready for upcoming systems).
        const futureScreens = [
            { key: "ui.character", fallback: "Character" },
            { key: "ui.skills", fallback: "Skills" },
            { key: "ui.spells", fallback: "Spells" },
        ];

        this.contentElement.appendChild(
            this.createSection(
                soonLabel,
                futureScreens.map(({ key, fallback }) => {
                    const label = this.t(key, fallback);
                    return {
                        label,
                        badge: soonLabel,
                        placeholder: true,
                        onClick: () => this.onSelectPlaceholder?.(label),
                    };
                }),
            ),
        );
    }
}
