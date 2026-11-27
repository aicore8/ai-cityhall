import {
  aiLog,
  aiLogChannels,
  definitions,
  onClientCallback,
  resourceExport,
} from "@aicore8/lib/server";
import { fail } from "@aicore8/lib/shared";
import { EVENTS } from "common/hall";
import { atHall, content, oneText, twoTexts } from "./content";

/** The hall counter: what a hall offers and taking one of its jobs. */

const core = resourceExport("ai-core");
aiLogChannels({ cityhall: {} });

/** An offered job's label from ai-core's definitions (lib `definitions`); a job missing from ai-core is not offered. */
const label = (job: string): string | undefined => definitions.job(job)?.label;

/** Jobs other scripts offer at run time (`AddCityJob`), by job name. */
export const extraJobs = new Map<string, { grade: number; owner: string }>();

/** The panel's jobs, then the ones scripts added that the panel does not list. */
function offers(): Array<{ job: string; grade: number }> {
  const list = [...content.settings.jobs];
  for (const [job, extra] of extraJobs)
    if (!list.some((j) => j.job === job))
      list.push({ job, grade: extra.grade });
  return list;
}

onClientCallback(EVENTS.offer, { args: oneText }, (source, id) => {
  if (!atHall(source, id)) return fail("HALL_ERR_FAR");
  return {
    ok: true,
    jobs: offers().flatMap((j) => {
      const name = label(j.job);
      return name === undefined ? [] : [{ job: j.job, label: name }];
    }),
    documents: content.settings.documents,
  };
});

export function takeJob(source: number, id: string, job: string) {
  if (!atHall(source, id)) return fail("HALL_ERR_FAR");
  const offer = offers().find((j) => j.job === job);
  if (!offer || label(job) === undefined) return fail("HALL_ERR_GONE");
  if (!core.SetJob(source, job, offer.grade)) return fail("HALL_ERR_JOB");
  aiLog("cityhall", `took the job ${job}`, { source, metadata: { job } });
  return { ok: true };
}

onClientCallback(EVENTS.takeJob, { args: twoTexts, lock: true }, takeJob);
