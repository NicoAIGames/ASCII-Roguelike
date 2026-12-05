/**
 * Connects keyboard events to ScreenController and GameSession via KeybindingManager.
 */
export function attachGameInput({
    target = window,
    keybindings,
    screenController,
    gameSession = null,
    getGameSession = null,
    waveController = null,
    getWaveController = null,
    translator,
    onRender,
}) {
    const resolveSession = getGameSession ?? (() => gameSession);
    const resolveWaveController =
        getWaveController ?? (() => waveController);

    const handleKeyDown = (event) => {
        // Non-gameplay screens only accept the menu-back shortcut.
        if (!screenController.isGameplayScreen()) {
            if (
                keybindings.getActionForKey("ui", event.key) === "close_menu"
            ) {
                event.preventDefault();
                screenController.handleBackShortcut();
            }

            return;
        }

        const activeSession = resolveSession();
        const activeWaveController = resolveWaveController();
        if (!activeSession) return;

        // Modal door collision popup captures all keyboard input until dismissed.
        if (screenController.isDoorPopupOpen()) {
            const popupAction = keybindings.getActionForKey(
                "doorPopup",
                event.key,
            );

            if (popupAction === "cancel") {
                event.preventDefault();
                screenController.closeDoorCollisionPopup();
                return;
            }

            if (popupAction === "open" || popupAction === "kick") {
                event.preventDefault();
                screenController.chooseDoorPopupOption(popupAction);
                return;
            }

            event.preventDefault();
            return;
        }

        const devAction = keybindings.getActionForKey("dev", event.key);

        if (devAction === "toggle_invulnerable") {
            event.preventDefault();
            activeSession.toggleInvulnerable();
            return;
        }

        if (devAction === "teleport_nearest_stairs") {
            event.preventDefault();
            if (activeWaveController?.isBusy()) return;
            activeSession.teleportToNearestStairs();
            onRender();
            return;
        }

        if (devAction === "toggle_reveal_map") {
            event.preventDefault();
            activeSession.toggleRevealAll();
            onRender();
            return;
        }

        const uiAction = keybindings.getActionForKey("ui", event.key);

        if (uiAction === "open_settings") {
            event.preventDefault();
            screenController.logMessage(
                translator.t("log.settingsNotImplemented"),
                { category: "system" },
            );
            return;
        }

        if (uiAction === "open_action_log") {
            event.preventDefault();
            screenController.setScreen("action_log");
            return;
        }

        if (uiAction === "open_level_up") {
            event.preventDefault();
            screenController.openLevelUpScreen();
            return;
        }

        if (uiAction === "open_inventory") {
            event.preventDefault();
            screenController.openInventoryScreen();
            return;
        }

        if (uiAction === "open_equipment") {
            event.preventDefault();
            screenController.openEquipmentScreen();
            return;
        }

        // When awaiting a door direction, capture directional or cancel keys before normal movement.
        if (screenController.pendingDoorAction) {
            if (uiAction === "cancel") {
                event.preventDefault();
                screenController.cancelDoorDirectionSelection();
                return;
            }

            if (activeWaveController?.isBusy()) {
                event.preventDefault();
                return;
            }

            const direction = keybindings.getDeltaForKey(
                "directions",
                event.key,
            );

            if (direction) {
                event.preventDefault();
                const actionId = screenController.consumePendingDoorAction();
                if (actionId) {
                    if (activeWaveController) {
                        activeWaveController.runAction(() =>
                            activeSession.prepareDoorAction(
                                actionId,
                                ...direction,
                            ),
                        );
                    } else {
                        activeSession.executeDoorAction(actionId, ...direction);
                        onRender();
                    }
                }
            }

            return;
        }

        if (activeWaveController?.isBusy()) {
            return;
        }

        const action = keybindings.getActionForEvent("actions", event);

        if (action === "wait") {
            event.preventDefault();
            if (activeWaveController) {
                activeWaveController.runAction(() =>
                    activeSession.prepareWaitTurn(),
                );
            } else {
                activeSession.waitTurn();
                onRender();
            }
            return;
        }

        if (action === "descend_stairs") {
            event.preventDefault();
            activeSession.changeFloor("down");
            onRender();
            return;
        }

        if (action === "ascend_stairs") {
            event.preventDefault();
            activeSession.changeFloor("up");
            onRender();
            return;
        }

        if (action === "pickup_item") {
            event.preventDefault();
            if (activeWaveController) {
                activeWaveController.runAction(() =>
                    activeSession.preparePickupItem(),
                );
            } else {
                activeSession.pickupItemsAtPlayer();
                onRender();
            }
            return;
        }

        if (action === "open_door" || action === "close_door") {
            event.preventDefault();
            screenController.startDoorDirectionSelection(action);
            onRender();
            return;
        }

        const movement = keybindings.getDeltaForKey("movement", event.key);

        if (!movement) return;

        event.preventDefault();
        if (activeWaveController) {
            activeWaveController.runAction(() =>
                activeSession.prepareMovePlayer(...movement),
            );
        } else {
            activeSession.movePlayer(...movement);
            onRender();
        }
    };

    target.addEventListener("keydown", handleKeyDown);
    return () => target.removeEventListener("keydown", handleKeyDown);
}
