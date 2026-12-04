import test from "node:test";
import assert from "node:assert/strict";

import { ActionLog } from "../../src/ui/actionLog.js";

function createFakeElement() {
    const prevDocument = globalThis.document;
    globalThis.document = {
        createElement(tag) {
            return {
                tag,
                className: "",
                textContent: "",
            };
        },
    };

    const children = [];
    return {
        element: {
            replaceChildren(...nodes) {
                children.length = 0;
                children.push(...nodes);
            },
            appendChild(node) {
                children.push(node);
            },
            getChildren() {
                return children;
            },
        },
        restore() {
            globalThis.document = prevDocument;
        },
    };
}

test("ActionLog timed mode shows at most 3 entries for 5 seconds and queues extras FIFO", () => {
    const { element, restore } = createFakeElement();
    const scheduled = [];
    let nextTimerId = 1;

    try {
        const log = new ActionLog(element, {
            timedMode: true,
            timedMaxVisible: 3,
            timedDurationMs: 5000,
            schedule: (fn, ms) => {
                const id = nextTimerId++;
                scheduled.push({ id, fn, ms, cancelled: false });
                return id;
            },
            cancelSchedule: (id) => {
                const item = scheduled.find((entry) => entry.id === id);
                if (item) item.cancelled = true;
            },
        });

        log.add("Msg 1");
        log.add("Msg 2");
        log.add("Msg 3");
        log.add("Msg 4");
        log.add("Msg 5");

        assert.equal(scheduled.length, 3);
        assert.ok(scheduled.every((item) => item.ms === 5000));
        assert.deepEqual(
            element.getChildren().map((c) => c.textContent),
            ["Msg 1", "Msg 2", "Msg 3"],
        );

        // Expire the first message -> Msg 4 enters from the queue.
        scheduled[0].fn();
        assert.deepEqual(
            element.getChildren().map((c) => c.textContent),
            ["Msg 2", "Msg 3", "Msg 4"],
        );

        // Expire the second message -> Msg 5 enters from the queue.
        scheduled[1].fn();
        assert.deepEqual(
            element.getChildren().map((c) => c.textContent),
            ["Msg 3", "Msg 4", "Msg 5"],
        );

        // Expire remaining active messages -> overlay becomes empty while history remains intact.
        scheduled[2].fn();
        scheduled[3].fn();
        scheduled[4].fn();
        assert.equal(element.getChildren().length, 0);
        assert.equal(log.getEntries().length, 5);
    } finally {
        restore();
    }
});
