import { check, owner } from "./auth.mjs";
import { local, slot } from "./model.mjs";
const events = "calendar/v3/calendars/" + encodeURIComponent(owner) + "/events";
export function eventId(row) {
  const raw = row[5] || "";
  if (/^[a-v0-9]{5,100}$/.test(raw)) return raw;
  const id =
    row[6]?.match(/event id: *([a-v0-9]+)/i)?.[1] ||
    atob(new URL(raw).searchParams.get("eid")).split(" ")[0];
  check(/^[a-v0-9]{5,100}$/.test(id), "Review Calendar link", 409);
  return id;
}
export async function appointments(api, id, rows) {
  return Promise.all(
    rows
      .filter((r) => r[0] === id && r[4] === "Booked")
      .map(async (r) => {
        const e = await api(events + "/" + eventId(r));
        check(
          e.status === "confirmed" &&
            e.summary === "F/S consultation | " + id + " | " + r[1] &&
            !e.attendees?.length &&
            !e.recurringEventId,
          "Review linked event before continuing",
          409,
        );
        return {
          id: e.id,
          founder: r[1],
          start: local(new Date(e.start.dateTime)),
          end: local(new Date(e.end.dateTime)),
          etag: e.etag,
        };
      }),
  );
}
export async function calendar(
  api,
  id,
  rows,
  schedule,
  action,
  input,
  write,
  store,
) {
  const list = await appointments(api, id, rows);
  const old = list.find((e) => e.id === input.event);
  if (action !== "available") {
    check(input.confirm === true, "Confirm appointment");
    if (action === "book")
      check(
        !list.length && !rows.some((r) => r[0] === id && r[4] === "Book"),
        "Check existing appointment",
        409,
      );
    else
      check(
        old && old.etag === input.etag,
        "Appointment changed. Reload.",
        409,
      );
  }
  const cancel = action === "cancel",
    who = old?.founder || input.founder;
  check(["Rico", "Patrick"].includes(who));
  let start, end;
  if (!cancel) {
    [start, end] = slot(input.start);
    const busy = await api(
      events +
        "?" +
        new URLSearchParams({
          timeMin: start,
          timeMax: end,
          singleEvents: true,
          maxResults: 250,
        }),
    );
    const free =
      !busy.nextPageToken &&
      !busy.items.some(
        (e) =>
          e.id !== old?.id &&
          e.status !== "cancelled" &&
          e.transparency !== "transparent",
      );
    if (action === "available") return { free };
    check(free, "That slot is busy. Refresh availability.", 409);
  }
  const key = "pending:" + id;
  const saved = await store.get(key);
  check(!saved, "Pending Calendar sync. Reload the project.", 409);
  const eid = old?.id || crypto.randomUUID().replaceAll("-", "");
  const body = {
    summary: "F/S consultation | " + id + " | " + who,
    visibility: "private",
    transparency: "opaque",
    reminders: { useDefault: false },
    start: { dateTime: start },
    end: { dateTime: end },
  };
  const i = old
    ? rows.findIndex(
        (r) => r[0] === id && r[4] === "Booked" && eventId(r) === eid,
      )
    : rows.length;
  const j = old
    ? schedule.findIndex((r) => r[0] === id && r[9]?.includes(eid))
    : schedule.length;
  check(i >= 1 && j >= 1, "Check Schedule link", 409);
  const [date, time] = (cancel ? old.start : input.start).split("T"),
    day = date.split("-").reverse().join("/");
  const status = cancel ? "Cancelled" : "Booked";
  const changes = [
    [
      "Consultations!A" + (i + 1),
      [id, who, day, time, status, eid, "Studio event ID: " + eid],
    ],
    [
      "Schedule!A" + (j + 1),
      [
        id,
        "Consultation",
        who,
        day + " " + time,
        day + " " + (cancel ? old.end : local(new Date(end))).slice(11),
        cancel ? "Cancelled" : "Confirmed",
      ],
    ],
    ["Schedule!J" + (j + 1), ["Calendar event ID: " + eid]],
  ];
  await api(
    events + (old ? "/" + eid : "") + "?sendUpdates=none",
    cancel ? "DELETE" : old ? "PATCH" : "POST",
    cancel ? undefined : old ? body : { ...body, id: eid },
    old ? { "If-Match": old.etag } : {},
  );
  await store.put(key, changes);
  await write(changes);
  await store.delete(key);
  return { ok: true };
}
