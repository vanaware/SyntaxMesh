/**
 * Report content registry (phase 14.11).
 *
 * `Report.generateIntermediateFormat` dispatches on `typeSpec` to the matching
 * content class (AccountListRE, TaskListRE, …). To keep the model
 * (`src/model/`) free of imports from `src/reports/` — which would be a cycle —
 * the dispatch goes through a factory registered per type. Content classes
 * register themselves here when they are implemented.
 *
 * @see docs/syntaxmesh/fases/fase-14-relatorios-tarefas.md (14.11)
 * @see docs/taskjuggler/lib/taskjuggler/reports/Report.rb (generateIntermediateFormat)
 */
import type { XMLElementLike, } from "../xml/xml-element-like.ts";

/** Immutable formatting context shared by one report generation. */
export interface ReportFormatContext {
  /** IANA time zone used to render report dates. */
  readonly timeZone: string;
}

/**
 * Structural interface of a report content object.
 *
 * `generateIntermediateFormat` is mandatory: it builds the intermediate
 * representation every other converter reads. The `to_*` converters are
 * optional and detected at runtime, the equivalent of Ruby's `respond_to?`, so
 * a content class only declares the output formats it can actually produce.
 */
export interface ReportContent {
  /** Builds the intermediate format the converters below consume. */
  generateIntermediateFormat(context: ReportFormatContext,): void;

  /** HTML output, as XML elements or as a raw string. */
  to_html?(
    context: ReportFormatContext,
  ): XMLElementLike[] | XMLElementLike | string;
  /** CSV output, as a matrix of cells. */
  to_csv?(context: ReportFormatContext,): unknown[][] | null;
  /** Markdown rendering of the intermediate format (SyntaxMesh extension). */
  to_markdown?(context: ReportFormatContext,): string | null;
  /** JSON rendering of the intermediate format (extension 14C.0.1). */
  toJSON?(context: ReportFormatContext,): string;
  /** TaskJuggler project syntax output. */
  to_tjp?(context: ReportFormatContext,): string;
  /** Microsoft Project XML output. */
  to_mspxml?(context: ReportFormatContext,): string;
  /** Niku report output. */
  to_niku?(context: ReportFormatContext,): string;
  /** iCalendar output. */
  to_iCal?(context: ReportFormatContext,): string;
  /** Ctags output. */
  to_ctags?(context: ReportFormatContext,): string;
}

/** Factory that builds the content object for the report hosting it. */
export type ReportContentFactory = (report: unknown,) => ReportContent;

/**
 * Registry keyed by lower-cased `typeSpec` (`accountreport`, `breakdownreport`,
 * `export`, `ical`, `materialreport`, `niku`, `rdoreport`, `resourcereport`,
 * `tagfile`, `textreport`, `taskreport`, `tracereport`, `statussheet`,
 * `timesheet`). Content classes register here when they are implemented
 * (14.12–14.20; extensions 14C.1–14C.3).
 */
export const contentFactories = new Map<string, ReportContentFactory>();

/**
 * Registers the factory of one `typeSpec`, or removes it when `factory` is
 * `null`.
 *
 * @param typeSpec Report type, matched case-insensitively.
 * @param factory Factory to register, or `null` to unregister.
 */
export function registerContentFactory(
  typeSpec: string,
  factory: ReportContentFactory | null,
): void {
  const key = typeSpec.toLowerCase();
  if (factory) {
    contentFactories.set(key, factory,);
  } else {
    contentFactories.delete(key,);
  }
}
