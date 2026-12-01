/**
 * Date scalar attribute.
 *
 * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:DateAttribute
 */

import { type PropertyLike, } from "../../model/property-like.ts";
import { type AttributeContainer, } from "../attribute-container.ts";
import { type AttributeDefinition, } from "../attribute-definition.ts";
import { AttributeBase, } from "../attribute-base.ts";
import {
  type PlainDate,
  temporal,
  type ZonedDateTime,
  zonedDateTimeToPlainDate,
} from "../../time/temporal.ts";

/** Canonical values stored by a date attribute. */
export type DateAttributeValue = PlainDate | ZonedDateTime;

/**
 * Date scalar attribute.
 *
 * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:DateAttribute
 */
export class DateAttribute extends AttributeBase<DateAttributeValue> {
  /**
   * Attribute type ID for DateAttribute.
   */
  static readonly tjpId = "date";

  /**
   * Converts the value to a string.
   *
   * Ruby: `v.to_s(query ? query.timeFormat : '%Y-%m-%d')`. The port's `to_s()`
   * does not receive `query` — the `query.timeFormat` formatting already
   * happens in the Query pipeline. Temporal values use their own calendar date;
   * parser-owned strings retain their previous formatting until task 25.7.
   *
   * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:DateAttribute#to_s
   */
  override to_s(): string {
    const val = this.get() as unknown;
    if (val instanceof temporal.PlainDate) {
      return val.toString();
    }
    if (val instanceof temporal.ZonedDateTime) {
      return zonedDateTimeToPlainDate(val,).toString();
    }
    if (val) {
      return String(val,);
    }
    return "Error";
  }

  /**
   * Converts the value to TJP (TaskJuggler format).
   *
   * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:DateAttribute#to_tjp
   */
  override to_tjp(): string {
    const val = this.get();
    return `${this.tjpId} ${val === null ? "" : this.to_s()}`;
  }
}
