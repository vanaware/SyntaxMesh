/**
 * Formats a Temporal duration into the TaskJuggler format.
 *
 * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:DurationAttribute
 */

import { TjArgumentError, } from "../../model/errors.ts";
import {
  type Duration,
  durationTotal,
  temporal,
} from "../../time/temporal.ts";

/**
 * Converts a Temporal duration into a readable string.
 *
 * Format: `<n>h` for whole hours, `<n>m` for minutes, `<n>s` for seconds, or
 * combinations such as `1h30m`. A zero value returns `0s`.
 */
export function formatDuration(duration: Duration,): string {
  if (!(duration instanceof temporal.Duration)) {
    throw new TjArgumentError("Expected a Temporal.Duration",);
  }
  const seconds = durationTotal(duration, "seconds",);
  if (!Number.isFinite(seconds,)) {
    return "0s";
  }
  const total = Math.round(seconds,);
  if (total === 0) {
    return "0s";
  }
  const sign = total < 0 ? "-" : "";
  const abs = Math.abs(total,);
  const hours = Math.floor(abs / 3600,);
  const minutes = Math.floor((abs % 3600) / 60,);
  const secs = abs % 60;
  const parts: string[] = [];
  if (hours > 0) {
    parts.push(`${hours}h`,);
  }
  if (minutes > 0) {
    parts.push(`${minutes}m`,);
  }
  if (secs > 0 || parts.length === 0) {
    parts.push(`${secs}s`,);
  }
  return sign + parts.join("",);
}
