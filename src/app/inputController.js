/**
 * Connects keyboard events to ScreenController and GameSession via KeybindingManager.
 */
export function attachGameInput({
    target = window,
    keybindings,
    screenController,
    gameSession,
    translator,
    onRender,
}) {
    const handleKeyDown = (event) => {
        // Non-gameplay screens only accept the menu-close shortcut.
        if (!screenController.isGameplayScreen()) {
            if (
                keybindings.getActionForKey("ui", event.key) === "close_menu"
            ) {
                event.preventDefault();
                screenController.returnToGameplay();
            }

            return;
        }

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
            gameSession.toggleInvulnerable();
            return;
        }

        if (devAction === "teleport_nearest_stairs") {
            event.preventDefault();
            gameSession.teleportToNearestStairs();
            onRender();
            return;
        }

        if (devAction === "toggle_reveal_map") {
            event.preventDefault();
            gameSession.toggleRevealAll();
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

        // When awaiting a door direction, capture directional or cancel keys before normal movement.
        if (screenController.pendingDoorAction) {
            if (uiAction === "cancel") {
                event.preventDefault();
                screenController.cancelDoorDirectionSelection();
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
                    gameSession.executeDoorAction(actionId, ...direction);
                    onRender();
                }
            }

            return;
        }

        const action = keybindings.getActionForEvent("actions", event);

        if (action === "wait") {
            event.preventDefault();
            gameSession.waitTurn();
            onRender();
            return;
        }

        if (action === "descend_stairs") {
            event.preventDefault();
            gameSession.changeFloor("down");
            onRender();
            return;
        }

        if (action === "ascend_stairs") {
            event.preventDefault();
            gameSession.changeFloor("up");
            onRender();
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
        gameSession.movePlayer(...movement);
        onRender();
    };

    target.addEventListener("keydown", handleKeyDown);
    return () => target.removeEventListener("keydown", handleKeyDown);
}
