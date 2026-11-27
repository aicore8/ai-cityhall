import {
  aiLog,
  definitions,
  inventory,
  isNear,
  onCharacter,
  onClientEvent,
  online,
  registerExport,
  resourceExport,
} from "@aicore8/lib/server";
import { readText, sleep } from "@aicore8/lib/shared";
import type { Hall } from "common/hall";
import { content } from "./content";
import { buyDocument, holderMetadata } from "./documents";
import { extraJobs, takeJob } from "./counter";

/**
 * Starter documents, jobs other scripts add at run time and qb-cityhall's server events. Ideas from kora_cityhall
 * (starter items, AddCityJob, qb-cityhall compat; GPL-3.0).
 */
const core = resourceExport("ai-core");

/** Character metadata key set once a character got its starter documents. */
const STARTER_META = "cityhall_starter";
/** Characters waiting out the 5 s: a quick unload / load of the same character runs `loaded` twice. */
const giving = new Set<number>();

// A new character (or one from before the switch was turned on) gets every panel document once, free. The
// inventory loads with the character, so wait a moment; a full inventory leaves the mark off for the next login.
onCharacter({
  loaded: async (source, character) => {
    if (!content.settings.starterDocuments) return;
    if (core.GetMeta(source, STARTER_META) === true || giving.has(character.id))
      return;
    giving.add(character.id);
    try {
      // Spread over 5-8 s: a start with the switch on replays `loaded` for everyone online.
      await sleep(5000 + Math.random() * 3000);
      if (online.character(source)?.id !== character.id) return;
      if (core.GetMeta(source, STARTER_META) === true) return;
      const metadata = holderMetadata(character);
      const docs = content.settings.documents;
      if (
        !docs.length ||
        !docs.every((d) => inventory.canCarryItem(source, d.item, 1, metadata))
      )
        return;
      // The mark goes first: nothing can give them a second time.
      core.SetMeta(source, STARTER_META, true);
      for (const d of docs) inventory.addItem(source, d.item, 1, metadata);
    } finally {
      giving.delete(character.id);
    }
    aiLog("cityhall", "starter documents given", { source });
  },
});

/** (job, grade = 0): offers a job at every job center until the calling script stops. */
registerExport("AddCityJob", (job: unknown, grade: unknown) => {
  if (typeof job !== "string" || !definitions.job(job)) return false;
  extraJobs.set(job, {
    grade: typeof grade === "number" ? Math.max(0, Math.floor(grade)) : 0,
    owner: GetInvokingResource() ?? "unknown",
  });
  return true;
});
on("onResourceStop", (resource: string) => {
  for (const [job, extra] of extraJobs)
    if (extra.owner === resource) extraJobs.delete(job);
});

/** qb-cityhall names no hall: the hall the player stands at. */
function hallOf(source: number): Hall | null {
  for (const hall of content.halls.values())
    if (isNear(source, hall, hall.radius + 2)) return hall;
  return null;
}

onClientEvent(
  "qb-cityhall:server:ApplyJob",
  {
    args: ([job]) => (readText(job, 32) === null ? null : [job as string]),
    lock: true,
  },
  (source, job) => {
    const hall = hallOf(source);
    if (hall) takeJob(source, hall.id, job);
  },
);

onClientEvent(
  "qb-cityhall:server:requestId",
  {
    args: ([item]) => (readText(item, 48) === null ? null : [item as string]),
    lock: true,
  },
  (source, item) => {
    const hall = hallOf(source);
    if (hall) buyDocument(source, hall.id, item);
  },
);
