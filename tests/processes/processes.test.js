import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { Process } from "../../src/processes/process.js";
import { ProcessManager } from "../../src/processes/processManager.js";

class TestProcess extends Process {
    constructor(options = {}) {
        super({
            type: "test",
            target: { type: "entity", id: 1 },
            updateInterval: 2,
            ...options,
        });

        this.updateCount = 0;
    }

    advance(context) {
        this.updateCount++;
        return context;
    }
}

class MergeTestProcess extends Process {
    constructor(intensity, options = {}) {
        super({
            type: "merge-test",
            target: { type: "entity", id: 1 },
            updateInterval: 1,
            stackingMode: "merge",
            ...options,
        });

        this.intensity = intensity;
    }

    advance() {}

    mergeWith(otherProcess) {
        this.intensity += otherProcess.intensity;
    }
}

describe("Process Framework", () => {
    it("creates processes with scheduling information", () => {
        const process = new TestProcess({
            startTime: 10,
            updateInterval: 5,
        });

        assert.equal(process.startTime, 10);
        assert.equal(process.nextUpdateTime, 15);
        assert.equal(process.active, true);
    });

    it("supports entity and tile targets", () => {
        const entityProcess = new TestProcess();

        const tileProcess = new TestProcess({
            target: { type: "tile", x: 5, y: 8, z: 0 },
        });

        assert.equal(entityProcess.target.type, "entity");
        assert.equal(tileProcess.target.type, "tile");
    });

    it("rejects invalid targets", () => {
        assert.throws(
            () =>
                new TestProcess({
                    target: { type: "entity", id: -1 },
                }),
        );

        assert.throws(
            () =>
                new TestProcess({
                    target: { type: "tile", x: 1, y: 2 },
                }),
        );
    });

    it("calculates expiration time", () => {
        const process = new TestProcess({
            startTime: 10,
            duration: 20,
        });

        assert.equal(process.expiresAt, 30);
        assert.equal(process.isExpired(29), false);
        assert.equal(process.isExpired(30), true);
    });

    it("detects when a process is due", () => {
        const process = new TestProcess({
            startTime: 5,
            updateInterval: 3,
        });

        assert.equal(process.isDue(7), false);
        assert.equal(process.isDue(8), true);
    });

    it("advances its next scheduled update", () => {
        const process = new TestProcess({
            startTime: 0,
            updateInterval: 4,
        });

        process.scheduleNextUpdate();

        assert.equal(process.nextUpdateTime, 8);
    });

    it("registers processes with unique IDs", () => {
        const manager = new ProcessManager();

        const first = manager.addProcess(new TestProcess());
        const second = manager.addProcess(new TestProcess());

        assert.notEqual(first.id, second.id);
        assert.equal(manager.getAllProcesses().length, 2);
    });

    it("keeps independent processes separate", () => {
        const manager = new ProcessManager();

        manager.addProcess(new TestProcess());
        manager.addProcess(new TestProcess());

        assert.equal(manager.getAllProcesses().length, 2);
    });

    it("merges processes using their own merge behavior", () => {
        const manager = new ProcessManager();

        const first = manager.addProcess(new MergeTestProcess(3));

        const second = manager.addProcess(new MergeTestProcess(5));

        assert.equal(first.id, second.id);
        assert.equal(first.intensity, 8);
        assert.equal(manager.getAllProcesses().length, 1);
    });

    it("does not merge processes on different targets", () => {
        const manager = new ProcessManager();

        manager.addProcess(new MergeTestProcess(3));

        manager.addProcess(
            new MergeTestProcess(5, {
                target: { type: "entity", id: 2 },
            }),
        );

        assert.equal(manager.getAllProcesses().length, 2);
    });

    it("finds processes by type and target", () => {
        const manager = new ProcessManager();

        manager.addProcess(new TestProcess());
        manager.addProcess(
            new TestProcess({
                target: { type: "entity", id: 2 },
            }),
        );

        assert.equal(manager.getProcessesByType("test").length, 2);
        assert.equal(
            manager.getProcessesForTarget({
                type: "entity",
                id: 1,
            }).length,
            1,
        );
    });

    it("returns due processes in scheduled order", () => {
        const manager = new ProcessManager();

        manager.addProcess(
            new TestProcess({
                startTime: 0,
                updateInterval: 5,
            }),
        );

        manager.addProcess(
            new TestProcess({
                startTime: 0,
                updateInterval: 2,
            }),
        );

        const due = manager.getDueProcesses(5);

        assert.equal(due.length, 2);
        assert.equal(due[0].nextUpdateTime, 2);
        assert.equal(due[1].nextUpdateTime, 5);
    });

    it("removes expired processes", () => {
        const manager = new ProcessManager();

        manager.addProcess(
            new TestProcess({
                startTime: 0,
                duration: 5,
            }),
        );

        manager.addProcess(
            new TestProcess({
                startTime: 0,
                duration: 20,
            }),
        );

        assert.equal(manager.removeExpiredProcesses(5), 1);
        assert.equal(manager.getAllProcesses().length, 1);
    });

    it("removes all processes associated with a target", () => {
        const manager = new ProcessManager();

        manager.addProcess(new TestProcess());
        manager.addProcess(new TestProcess());

        assert.equal(
            manager.removeProcessesForTarget({
                type: "entity",
                id: 1,
            }),
            2,
        );

        assert.equal(manager.getAllProcesses().length, 0);
    });

    it("deactivates processes when removed", () => {
        const manager = new ProcessManager();
        const process = manager.addProcess(new TestProcess());

        assert.equal(manager.removeProcess(process.id), true);
        assert.equal(process.active, false);
    });
});
