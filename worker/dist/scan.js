/**
 * What only shows over many rows: the hourly scan, and yesterday in one message.
 *
 * The scan counts, for each player, what the game's rules name (rows of an event, a field's total,
 * a field's largest value) over the live batches since the last scan, and says who stood at or over
 * a limit. It reads only batches newer than its cursor, by the primary key, so its cost is the
 * hour's batches and not the table: three queries and the alerts'. A finding is a message for a
 * person, never a sanction.
 *
 * The digest reads the roll-up the retention job just made, so it follows it.
 */
import { bySeverity, deliver, send } from "./alerts.js";
import { database, short, who } from "./config.js";
import { retry } from "./retry.js";
const EVENT = "json_extract(e.value,'$.event')";
/** One column of the scan and the values it binds, numbered from `at`. */
function column(rule, index, at) {
    const name = `m${index}`;
    if (rule.measure === "rows") {
        return { sql: `SUM(${EVENT} = ?${at}) AS ${name}`, values: [rule.event] };
    }
    const path = `$.ctx.${rule.field}`;
    if (rule.measure === "sum") {
        return {
            sql: `SUM(CASE WHEN ${EVENT} = ?${at} THEN COALESCE(json_extract(e.value, ?${at + 1}), ?${at + 2}) ELSE 0 END) AS ${name}`,
            values: [rule.event, path, rule.missing ?? 0],
        };
    }
    return {
        sql: `MAX(CASE WHEN ${EVENT} = ?${at} THEN json_extract(e.value, ?${at + 1}) END) AS ${name}`,
        values: [rule.event, path],
    };
}
/** The scan's one statement over the game's rules. `?1` is the cursor. */
export function scanSql(rules) {
    const columns = [];
    const values = [];
    rules.forEach((rule, index) => {
        const built = column(rule, index, values.length + 2);
        columns.push(built.sql);
        values.push(...built.values);
    });
    const sql = `SELECT json_extract(e.value,'$.actor') AS actor, ${columns.join(", ")}
		FROM batches b, json_each(b.events) e
		WHERE b.id > ?1 AND b.env = 'live' AND json_extract(e.value,'$.actor') IS NOT NULL
		GROUP BY actor`;
    return { sql, values };
}
/** What one player's row of the scan says, as alerts. Pure, so a test holds every limit. */
export function findings(config, row) {
    const actor = who(typeof row.actor === "string" ? row.actor : undefined);
    const found = [];
    config.scan.forEach((rule, index) => {
        const value = row[`m${index}`];
        if (typeof value !== "number" || value < rule.limit)
            return;
        const severity = rule.severity ?? "warning";
        const said = rule.text
            ? rule.text(value, actor)
            : `${rule.name}: ${value} in the last scan (limit ${rule.limit})`;
        found.push({
            key: `anomaly:${rule.name}:${actor}`,
            severity,
            text: `${said}, player ${actor}`,
            cooldown: config.cooldown[severity],
        });
    });
    return found;
}
/** The hourly scan: every live batch since the last one, by player. */
export async function anomalies(config, env) {
    const db = database(env, config);
    const cursor = await db.prepare(`SELECT batch_id FROM alert_cursor WHERE name = 'anomaly'`).first();
    const newest = await db.prepare(`SELECT COALESCE(MAX(id), 0) AS id FROM batches`).first();
    // A first run only sets the cursor: what came before the scan existed is not asked about.
    const from = cursor?.batch_id ?? newest?.id ?? 0;
    const to = newest?.id ?? 0;
    let alerts = [];
    if (to > from && config.scan.length > 0) {
        const { sql, values } = scanSql(config.scan);
        const scanned = await db
            .prepare(sql)
            .bind(from, ...values)
            .all();
        alerts = bySeverity((scanned.results ?? []).flatMap((row) => findings(config, row)));
    }
    await db.prepare(`INSERT OR REPLACE INTO alert_cursor (name, batch_id) VALUES ('anomaly', ?1)`).bind(to).run();
    const sent = await deliver(config, env, alerts);
    const report = { message: "anomalies", from, to, found: alerts.length, sent };
    console.log(JSON.stringify(report));
    return report;
}
const DAY_SECONDS = 86_400;
const DIGEST_DAY = `SELECT value FROM retention_state WHERE name = 'digest_day'`;
const ROLLUP_DAY = `SELECT value FROM retention_state WHERE name = 'rollup_day'`;
const DIGEST_SAVE = `INSERT OR REPLACE INTO retention_state (name, value) VALUES ('digest_day', ?1)`;
/** A unix second as its UTC `YYYY-MM-DD` day. */
function isoDay(seconds) {
    return new Date(seconds * 1000).toISOString().slice(0, 10);
}
async function saveDigestDay(db, value, day) {
    try {
        await retry(() => db.prepare(DIGEST_SAVE).bind(value).run());
        return true;
    }
    catch (error) {
        console.error(JSON.stringify({ message: "digest_failed", day, error: String(error) }));
        return false;
    }
}
/**
 * Finished days in one message each, from `events_daily`. A day is due once the nightly hour
 * after it has passed: `nightlyHourUtc` on the next UTC day. A cursor in `retention_state`
 * (`digest_day`) names the next day owed, so a night the database refused or the Worker missed
 * is sent by a later hourly run instead of being lost; a day whose roll-up has passed with no
 * live row is marked and skipped without a message. The cursor moves only after the message went
 * or the day was proven empty, and a read or write D1 refuses is retried before the run gives up.
 * Returns whether a message was sent.
 */
export async function digest(config, env, nowMs = Date.now()) {
    const digestConfig = config.digest;
    if (!digestConfig)
        return false;
    const db = database(env, config);
    const names = ["*", ...digestConfig.events];
    const marks = names.map((_, index) => `?${index + 2}`).join(", ");
    const now = Math.floor(nowMs / 1000);
    const today = now - (now % DAY_SECONDS);
    const yesterday = today - DAY_SECONDS;
    const hour = Math.floor((now - today) / 3600);
    const due = hour >= config.nightlyHourUtc ? yesterday : yesterday - DAY_SECONDS;
    let cursor;
    try {
        const row = await retry(() => db.prepare(DIGEST_DAY).first());
        cursor = row?.value ?? yesterday;
    }
    catch (error) {
        console.error(JSON.stringify({ message: "digest_failed", error: String(error) }));
        return false;
    }
    if (cursor > due)
        return false;
    let day = cursor;
    let sentAny = false;
    while (day <= due) {
        const text = isoDay(day);
        let found;
        try {
            const res = await retry(() => db
                .prepare(`SELECT event, SUM(events) AS events, SUM(actors) AS actors FROM events_daily
						 WHERE day = ?1 AND env = 'live' AND event IN (${marks}) GROUP BY event`)
                .bind(text, ...names)
                .all());
            found = res.results ?? [];
        }
        catch (error) {
            console.error(JSON.stringify({ message: "digest_failed", day: text, error: String(error) }));
            return sentAny;
        }
        const rows = new Map(found.map((row) => [row.event, row]));
        const all = rows.get("*");
        if (!all) {
            let rolled;
            try {
                const row = await retry(() => db.prepare(ROLLUP_DAY).first());
                rolled = row?.value ?? null;
            }
            catch (error) {
                console.error(JSON.stringify({ message: "digest_failed", day: text, error: String(error) }));
                return sentAny;
            }
            // The roll-up has passed the day and no live row exists: there is no message to send.
            if (rolled !== null && rolled >= day + DAY_SECONDS) {
                if (!(await saveDigestDay(db, day + DAY_SECONDS, text)))
                    return sentAny;
                console.log(JSON.stringify({ message: "digest", day: text, skipped: "no live rows" }));
                day += DAY_SECONDS;
                continue;
            }
            // The roll-up has not reached the day yet: a later hourly run asks again.
            return sentAny;
        }
        const digestDay = {
            day: text,
            players: Number(all.actors ?? 0),
            rows: Number(all.events ?? 0),
            count: (event) => Number(rows.get(event)?.events ?? 0),
        };
        const lines = [`${digestDay.players} players, ${digestDay.rows} rows`];
        if (digestConfig.events.length > 0) {
            for (const event of digestConfig.events)
                lines.push(`${event} ${digestDay.count(event)}`);
        }
        const said = digestConfig.text ? digestConfig.text(digestDay) : lines.join("\n");
        const ok = await send(config, env, `${config.marks.digest} ${config.game}, ${text}\n${said}`);
        if (!ok) {
            console.error(JSON.stringify({ message: "digest_send_failed", day: text }));
            return sentAny;
        }
        if (!(await saveDigestDay(db, day + DAY_SECONDS, text)))
            return sentAny;
        console.log(JSON.stringify({ message: "digest", day: text, sent: true }));
        sentAny = true;
        day += DAY_SECONDS;
    }
    return sentAny;
}
/**
 * The pipe's own watchdog (`silent`): the one failure the pipe cannot report itself, since a refused
 * post leaves no row to carry a `telemetry_drop` — which is exactly what happened on 2026-10-28 and
 * again on 2026-10-29, hours of silence while the game had its biggest days. One message once no
 * live batch came for `hours`, then no more than one every `every` seconds while it lasts. Off
 * unless the game asks for it. Yields.
 *
 * A table that cannot be read at all is the same silence one level up: the plan's day of reads
 * spent or the database at its size wall, and every read refused. On 2026-10-31 that mute lasted a
 * whole day, this watchdog included, for its own question is a read and its cool-down gate another.
 * The message then goes straight to the chat, once an hourly run while it lasts, past a gate that
 * cannot be asked.
 */
export async function silent(config, env) {
    if (!config.silent)
        return { message: "silent", watched: false };
    let row = null;
    try {
        row = await database(env, config)
            .prepare(`SELECT MAX(received_at) AS last, unixepoch('now') AS now FROM batches WHERE env = 'live'`)
            .first();
    }
    catch (error) {
        // No row can name a refused read, and the gate's table is as unreadable as the batches table,
        // so the chat is written directly: one message an hourly run, the rate a wall that is not
        // lifted has always been allowed (the `telemetry_drop` cool-down is an hour for that reason).
        const why = short(error instanceof Error ? error.message : String(error), 90);
        const said = await send(config, env, `${config.marks.critical} ${config.game}: The batches table cannot be read (${why}); every alert is held with it`);
        return { message: "silent", watched: true, unreadable: true, sent: said ? 1 : 0 };
    }
    const now = row?.now ?? Math.floor(Date.now() / 1000);
    const last = row?.last ?? null;
    const waited = last === null ? null : Math.max(0, now - last);
    if (waited !== null && waited < config.silent.hours * 3600) {
        return { message: "silent", watched: true, last, waited, sent: 0 };
    }
    const text = last === null
        ? "No live batch has ever arrived: the ingest key, the Worker's address or HTTP in the place"
        : `No live batch for ${Math.floor((waited ?? 0) / 3600)} h (last at ${new Date(last * 1000).toISOString()}): the pipe is refused or the game is not posting`;
    const sent = await deliver(config, env, [{ key: "silent", severity: "critical", text, cooldown: config.silent.every }], now);
    return { message: "silent", watched: true, last, waited, sent };
}
