/**
 * Duration scalar attribute.
 *
 * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:DurationAttribute
 */

import { type PropertyLike, } from "../../model/property-like.ts";
import { type AttributeContainer, } from "../attribute-container.ts";
import { type AttributeDefinition, } from "../attribute-definition.ts";
import { AttributeBase, } from "../attribute-base.ts";
import { formatDuration, } from "./duration-formatter.ts";
import { type Duration, temporal, } from "../../time/temporal.ts";

/**
 * Duration scalar attribute.
 *
 * Temporal durations are formatted at the display and TJP boundaries. Numeric
 * parser values remain readable until the parser migration in task 25.7.
 *
 * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:DurationAttribute
 */
export class DurationAttribute extends AttributeBase<Duration> {
  /**
   * Attribute type ID for DurationAttribute.
   */
  static readonly tjpId = "duration";

  /**
   * Converts the value to a string.
   *
   * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:DurationAttribute#to_s
   */
  override to_s(): string {
    const val = this.get() as unknown;
    if (val instanceof temporal.Duration) {
      return formatDuration(val,);
    }
    if (typeof val === "number") {
      return String(val,);
    }
    return val === null || val === undefined ? "" : String(val,);
  }

  /**
   * Converts the value to TJP (TaskJuggler format).
   *
   * @see docs/taskjuggler/lib/taskjuggler/Attributes.rb:DurationAttribute#to_tjp
   */
  override to_tjp(): string {
    const val = this.get() as unknown;
    if (val instanceof temporal.Duration) {
      return `${this.tjpId} ${formatDuration(val,)}`;
    }
    if (typeof val === "number") {
      return `${this.tjpId} ${val}h`;
    }
    return `${this.tjpId} ${val ?? ""}`;
  }
}
