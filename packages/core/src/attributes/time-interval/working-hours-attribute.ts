/**
 * Working hours attribute.
 *
 * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:WorkingHoursAttribute
 */

import { type PropertyLike, } from "../../model/property-like.ts";
import { type AttributeContainer, } from "../attribute-container.ts";
import { type AttributeDefinition, } from "../attribute-definition.ts";
import { AttributeBase, } from "../attribute-base.ts";
import { type WorkingHours, } from "../../calendar/working-hours.ts";
import { type PlainTime, temporal, } from "../../time/temporal.ts";

const END_OF_DAY = temporal.PlainTime.from("23:59:59.999999999",);

function workingTimeToS(time: PlainTime,): string {
  if (temporal.PlainTime.compare(time, END_OF_DAY,) === 0) return "24:00";
  return `${time.hour}:${time.minute === 0 ? "00" : time.minute}`;
}

/**
 * Working hours attribute.
 *
 * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:WorkingHoursAttribute
 */
export class WorkingHoursAttribute extends AttributeBase<WorkingHours> {
  /**
   * Attribute type ID for WorkingHoursAttribute.
   */
  static readonly tjpId = "workinghours";

  /**
   * Converts the value to TJP (TaskJuggler format).
   *
   * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:WorkingHoursAttribute#to_tjp
   */
  override to_tjp(): string {
    const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat",];
    let str = "";
    for (let day = 0; day < 7; day++) {
      str += `workinghours ${dayNames[day]} `;
      const whs = this.get()?.getWorkingHours(day,) ?? [];
      if (whs.length === 0) {
        str += "off";
        if (day < 6) str += "\n";
        continue;
      }
      let first = true;
      for (const iv of whs) {
        if (first) {
          first = false;
        } else {
          str += ", ";
        }
        str += `${workingTimeToS(iv[0],)} - ${workingTimeToS(iv[1],)}`;
      }
      if (day < 6) str += "\n";
    }
    return str;
  }

  /**
   * Converts the value to a string.
   *
   * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:WorkingHoursAttribute#to_s
   */
  override to_s(): string {
    const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat",];
    let str = "";
    for (let day = 0; day < 7; day++) {
      const whs = this.get()?.getWorkingHours(day,) ?? [];
      if (whs.length === 0) continue;
      if (str.length > 0) str += "\n";
      str += `${dayNames[day]} `;
      let first = true;
      for (const iv of whs) {
        if (first) {
          first = false;
        } else {
          str += ", ";
        }
        str += `${workingTimeToS(iv[0],)} - ${workingTimeToS(iv[1],)}`;
      }
    }
    return str;
  }
}
