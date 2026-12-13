import type { Pool } from "pg";
import { setTimeout as delay } from "node:timers/promises";
import { performance } from "node:perf_hooks";

interface WaitingSession {
    pid: number;
    blockers: number[];
}

export async function waitForBlockedRequests(
    observer: Pool,
    gatePid: number,
    applicationName: string,
    expectedCount: number,
    timeoutMs = 5000
): Promise<number[]> {
    const deadline = performance.now() + timeoutMs;

    let lastSnapshot: WaitingSession[] = [];

    while (performance.now() < deadline) {
        const result =
            await observer.query<WaitingSession>(
                `SELECT
                    pid,
                    pg_blocking_pids(pid) AS blockers
                 FROM pg_stat_activity
                 WHERE datname = current_database()
                   AND application_name = $1
                   AND wait_event_type = 'Lock'`,
                [applicationName]
            );

        lastSnapshot = result.rows;

        const blockedChain = new Set<number>([
            gatePid
        ]);

        let changed = true;

        while (changed) {
            changed = false;

            for (const session of result.rows) {
                if (
                    !blockedChain.has(session.pid) &&
                    session.blockers.some(
                        pid => blockedChain.has(pid)
                    )
                ) {
                    blockedChain.add(session.pid);
                    changed = true;
                }
            }
        }

        const waitingPids = [...blockedChain].filter(
            pid => pid !== gatePid
        );

        if (waitingPids.length >= expectedCount) {
            return waitingPids;
        }

        await delay(25);
    }

    throw new Error(
        `Expected ${expectedCount} blocked requests. ` +
        `Observed: ${JSON.stringify(lastSnapshot)}`
    );
}
