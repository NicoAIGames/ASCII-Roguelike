/**
 * Drives world-time progression between player turns as an animated tick wave,
 * supporting `"adaptive"` speed (fast 500 ticks/s alone, slow 150 ticks/s when
 * enemies act or windups are active) and `"instant"` mode, while enforcing a
 * maximum player turn rate (`maxPlayerTurnsPerSecond`).
 */
export class TickWaveController {
    constructor({
        session,
        settings,
        onRender,
        now = () =>
            typeof performance !== "undefined"
                ? performance.now()
                : Date.now(),
        requestFrame = (cb) =>
            typeof requestAnimationFrame === "function"
                ? requestAnimationFrame(cb)
                : setTimeout(() => cb(now()), 16),
        cancelFrame = (id) =>
            typeof cancelAnimationFrame === "function"
                ? cancelAnimationFrame(id)
                : clearTimeout(id),
    }) {
        this.session = session;
        this.settings = settings;
        this.onRender = onRender;
        this.now = now;
        this.requestFrame = requestFrame;
        this.cancelFrame = cancelFrame;

        this.activeWave = null;
        this.frameHandle = null;
        this.lastTurnStartedAt = -Infinity;
    }

    /** Returns true if a wave is currently playing or turn-rate cooldown applies. */
    isBusy() {
        return Boolean(this.activeWave);
    }

    /** Returns true if enough real time has passed since the last player turn. */
    canAcceptNewTurn(currentNow = this.now()) {
        if (this.activeWave) return false;

        const maxTurnsPerSec = this.settings.maxPlayerTurnsPerSecond;
        if (!Number.isFinite(maxTurnsPerSec) || maxTurnsPerSec <= 0) {
            return true;
        }

        const minTurnMs = 1000 / maxTurnsPerSec;
        return currentNow - this.lastTurnStartedAt >= minTurnMs;
    }

    /**
     * Attempts to prepare a player action via `prepareFn` and advance world time
     * according to `settings.tickWaveMode` (`"adaptive"` or `"instant"`).
     *
     * @param {() => { accepted: boolean, targetTime?: number, slowRecommended?: boolean }} prepareFn
     * @returns {boolean} True if a turn action was accepted.
     */
    runAction(prepareFn) {
        const currentNow = this.now();
        if (!this.canAcceptNewTurn(currentNow)) {
            return false;
        }

        const prepared = prepareFn();
        if (!prepared?.accepted) {
            this.onRender?.();
            return false;
        }

        this.lastTurnStartedAt = currentNow;

        if (this.settings.tickWaveMode === "instant") {
            this.session.completePreparedAction(prepared);
            this.onRender?.();
            return true;
        }

        this.activeWave = {
            targetTime: prepared.targetTime,
            lastFrameTime: currentNow,
            tickRemainder: 0,
            slowActive: Boolean(prepared.slowRecommended),
        };

        this.onRender?.();
        this.scheduleNextFrame();
        return true;
    }

    scheduleNextFrame() {
        if (!this.activeWave) return;
        this.frameHandle = this.requestFrame((frameTimestamp) => {
            this.stepFrame(frameTimestamp);
        });
    }

    /** Advances the active tick wave by one animation frame. */
    stepFrame(frameTimestamp = this.now()) {
        this.frameHandle = null;
        const wave = this.activeWave;
        if (!wave) return;

        const dtSeconds = Math.min(
            0.1,
            Math.max(0, (frameTimestamp - wave.lastFrameTime) / 1000),
        );
        wave.lastFrameTime = frameTimestamp;

        const ticksPerSecond = wave.slowActive
            ? this.settings.slowTicksPerSecond
            : this.settings.fastTicksPerSecond;

        const tickBudget = wave.tickRemainder + dtSeconds * ticksPerSecond;
        const ticksToAdvance = Math.floor(tickBudget);
        wave.tickRemainder = tickBudget - ticksToAdvance;

        if (ticksToAdvance >= 1) {
            const nextTick = Math.min(
                wave.targetTime,
                this.session.simulationClock.worldTime + ticksToAdvance,
            );

            const outcome = this.session.advanceClockTo(nextTick);
            if (outcome.notableEnemyActivity) {
                wave.slowActive = true;
            }

            this.onRender?.();

            if (
                outcome.playerDefeated ||
                this.session.isWaitingForPlayerInput()
            ) {
                this.activeWave = null;
                return;
            }

            const updatedTarget =
                this.session.turnScheduler.getNextPlayerTime(
                    this.session.player.id,
                );
            if (updatedTarget !== null && updatedTarget > wave.targetTime) {
                wave.targetTime = updatedTarget;
            } else if (
                this.session.simulationClock.worldTime >= wave.targetTime &&
                !this.session.isWaitingForPlayerInput()
            ) {
                // Safety fallback: complete remaining tie-breaks synchronously.
                this.session.advanceClockTo(wave.targetTime);
                this.onRender?.();
                this.activeWave = null;
                return;
            }
        }

        if (this.activeWave) {
            this.scheduleNextFrame();
        }
    }

    /** Cancels any active animation frame handle cleanly. */
    cancel() {
        if (this.frameHandle !== null) {
            this.cancelFrame(this.frameHandle);
            this.frameHandle = null;
        }
        this.activeWave = null;
    }
}
