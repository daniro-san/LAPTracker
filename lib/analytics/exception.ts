// What an error says on its way to PostHog, in the browser and on the server alike (D115, 2026-12-05 amendment,
// issue 979). An engine's or a library's message can quote any text, unquoted too ("byName.Bramble is
// undefined", "Can't find variable: Bramble"), so no part of it is sent:
// - the message becomes one fixed description of what failed, from DESCRIPTIONS below, matched against the
//   message but never copying from it; an unknown message is UNLISTED;
// - the type stays when it is a built-in error name or a class name in an error's shape, else "Error";
// - a frame keeps its file, line, column and chunk id only when its file is our own bundle; any other frame
//   keeps only what kind of file it was (PAGE, EXTENSION or OTHER), and a PAGE frame its line and column too,
//   numbers only, so issue 978's fingerprint tells two page-document errors apart (lib/analytics/fingerprint.ts). A function name stays only when the
//   engine wrote it (`global code`), because a function can be named after a key: our own frames get their
//   names back from the source maps;
// - `error_source` says where the error came from (ErrorSource).
// No hash of any of it is sent: names are public and easy to guess, so a hash would give them back.

/** Where an error came from, from its frames: see `sourceOf`. */
export type ErrorSource = "app" | "extension" | "browser" | "other" | "none";

/** A frame in the page document itself: an inline script, or one the browser or an extension added. */
export const PAGE_FILE = "<page>";
/** A frame in a browser extension's script. */
export const EXTENSION_FILE = "<extension>";
/** A frame in any other file: another site's script, a library, the runtime. */
export const OTHER_FILE = "<other>";
/** A frame the engine names but places in no file (`[native code]`). */
const NATIVE_FILE = "<native>";

/** What a message that matches no description becomes. */
export const UNLISTED = "message not on the known list (see the frames)";
/** A message is read up to this; every pattern below is linear on it. */
const READ_CHARS = 500;

/** Function names an engine writes itself: none of them can come from data. */
const ENGINE_FUNCTIONS = new Set(["?", "<anonymous>", "global code", "eval code", "module code"]);
/** The built-in error names, the browser's and Node's, and the ones posthog-js gives a non-error. */
const BUILT_IN_TYPES = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "EvalError",
  "AggregateError",
  "InternalError",
  "DOMException",
  "DOMError",
  "UnhandledRejection",
  "Event",
  "ErrorEvent",
  "CustomEvent",
  "PromiseRejectionEvent",
]);
/** A class name in an error's shape: `ChunkLoadError`, `ZodError`, `NeonDbError`, `AbortError`. */
const ERROR_CLASS = /^[A-Z][A-Za-z]{0,40}(?:Error|Exception)$/;
/** The names a DOMException can have (WHATWG WebIDL's table), kept in its description. */
const DOM_EXCEPTION_NAMES = new Set([
  "AbortError",
  "ConstraintError",
  "DataCloneError",
  "DataError",
  "EncodingError",
  "HierarchyRequestError",
  "IndexSizeError",
  "InvalidAccessError",
  "InvalidCharacterError",
  "InvalidModificationError",
  "InvalidNodeTypeError",
  "InvalidStateError",
  "NamespaceError",
  "NetworkError",
  "NoModificationAllowedError",
  "NotAllowedError",
  "NotFoundError",
  "NotReadableError",
  "NotSupportedError",
  "OperationError",
  "QuotaExceededError",
  "ReadOnlyError",
  "SecurityError",
  "SyntaxError",
  "TimeoutError",
  "TransactionInactiveError",
  "UnknownError",
  "VersionError",
  "WrongDocumentError",
]);
/** Node's socket codes, kept in their description. */
const SOCKET_CODES = [
  "ECONNREFUSED",
  "ECONNRESET",
  "ECONNABORTED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
];

const NIL = "(undefined|null)";
/**
 * Each engine's wording (Chrome/V8, Firefox/SpiderMonkey, Safari/WebKit), Next's, React's, posthog-js's and
 * the server's own, and the fixed text sent for it. First match wins. A test feeds each browser's form.
 */
const DESCRIPTIONS: readonly [RegExp, string][] = [
  [new RegExp(`^Cannot read propert(?:y|ies) of ${NIL}`), "read a property of a missing value"],
  [new RegExp(`^${NIL} is not an object \\(evaluating `), "read a property of a missing value"],
  [new RegExp(`^${NIL} has no properties$`), "read a property of a missing value"],
  [new RegExp(`^can't access property .*, .* is ${NIL}$`), "read a property of a missing value"],
  [new RegExp(`^Cannot set propert(?:y|ies) of ${NIL}`), "set a property of a missing value"],
  [/^can't assign to property /, "set a property of a missing value"],
  [/ is not a function\b/, "called a value that is not a function"],
  [/ is not a constructor\b/, "used new on a value that is not a constructor"],
  [/ is not iterable\b|^Spread syntax requires /, "iterated over a value that is not iterable"],
  [/ is not defined$|^Can't find variable: /, "used a variable that is not defined"],
  [
    /^can't access lexical declaration |^Cannot access .* before initialization$/,
    "used a variable before it was set",
  ],
  [/^Assignment to constant variable\.?$|^invalid assignment to const /, "assigned to a constant"],
  [new RegExp(`^.* is ${NIL}$`), "read a property of a missing value"],
  [/^Maximum call stack size exceeded\.?$|^too much recursion$/, "call stack overflow"],
  [
    /^Minified React error #\d+[;:. ]|^Hydration failed\b|^There was an error while hydrating\b|^Text content does not match server-rendered HTML/,
    "React render or hydration error (see the frames)",
  ],
  [
    /^An error occurred in the Server Components render\b/,
    "server render failed (Next.js hides its message)",
  ],
  [/^Failed to find Server Action\b/, "server action not found (an older deploy's page)"],
  [/^Connection closed\.?$/, "server response stream closed"],
  [
    /^(?:Loading (?:CSS )?chunk .* failed|Failed to load chunk\b|Failed to fetch dynamically imported module\b|error loading dynamically imported module\b|Importing a module script failed\.?$)/,
    "a script chunk failed to load",
  ],
  [
    /^(?:Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed|The network connection was lost\.?|The Internet connection appears to be offline\.?|Network request failed|fetch failed)$/,
    "network request failed",
  ],
  [
    /^(?:The operation was aborted\.?|This operation was aborted|signal is aborted without reason|The user aborted a request\.?|Fetch is aborted|AbortError\b.*)$/,
    "request aborted",
  ],
  [
    /^(?:The operation timed out\.?|signal timed out|The operation was aborted due to timeout)$/,
    "request timed out",
  ],
  [/^Script error\.?$/, "script error from another origin (the browser hides its details)"],
  [/^ResizeObserver loop\b/, "ResizeObserver loop"],
  [/^Database query failed: /, "database query failed"],
  [/^Failed query: /, "database query failed"],
  [/^(?:Invalid time value|Invalid Date|date value out of bounds)$/, "invalid date"],
  [/^(?:Invalid time zone specified|invalid time zone)\b/i, "invalid time zone"],
  [
    /^(?:Incorrect locale information provided|invalid language tag|Invalid language tag)\b/,
    "invalid locale",
  ],
  [/^Invalid array length$/, "invalid array length"],
  [
    /\b(?:toFixed|toPrecision|toString)\(\) (?:digits|radix|argument)\b|precision .* out of range/,
    "number formatting out of range",
  ],
  [
    /\bInvalid URL\b|is not a valid URL\.?$|^The string did not match the expected pattern\.?$/,
    "invalid URL or pattern",
  ],
  [
    /\bJSON\b|^Unexpected token\b|^Unexpected end of (?:JSON )?input$|^unexpected character\b|^Unexpected identifier\b|^expected expression\b/,
    "parse failed (JSON or script)",
  ],
  [
    /^The quota has been exceeded\.?$|\bQuotaExceededError\b|exceeded the quota\b/,
    "storage quota exceeded",
  ],
  [
    /^Failed to read the '(?:localStorage|sessionStorage|cookie)' property|^The operation is insecure\.?$|^SecurityError\b/,
    "storage or cookie access denied",
  ],
  [
    /^(?:The request is not allowed by the user agent or the platform in the current context|Write permission denied|Document is not focused)\.?/,
    "the browser refused permission",
  ],
  [
    /^Non-Error promise rejection captured with value: /,
    "a promise was rejected with a non-error value",
  ],
  [/^Primitive value captured as exception: /, "a non-error value was thrown"],
  [
    / captured as exception(?: with keys: | with message: |$)/,
    "an object that is not an error was thrown",
  ],
  [/^Unknown error$/, "unknown error"],
];

/** `type` when it is a built-in error name or a class name in an error's shape; otherwise "Error". */
export function safeType(type: unknown): string {
  return typeof type === "string" && (BUILT_IN_TYPES.has(type) || ERROR_CLASS.test(type))
    ? type
    : "Error";
}

/** One fixed description of what failed, for an exception's `type` and message (see the header). */
export function describeMessage(type: unknown, message: unknown): string {
  const text = typeof message === "string" ? message.slice(0, READ_CHARS) : "";
  if (!text) return "no message";
  // posthog-js writes a DOMException as "Name: message"; Node, a socket error as "connect ECONNREFUSED …".
  const dom = /^(\w{1,40})(?::|$)/.exec(text)?.[1];
  if (type === "DOMException" && dom && DOM_EXCEPTION_NAMES.has(dom)) return `DOMException ${dom}`;
  const socket = SOCKET_CODES.find((code) => new RegExp(`^(?:\\w+ )?${code}\\b`).test(text));
  if (socket) return `socket error ${socket}`;
  if (type === "ZodError") return "input validation failed";
  return DESCRIPTIONS.find(([pattern]) => pattern.test(text))?.[1] ?? UNLISTED;
}

/** The fields of a PostHog raw stack frame this module reads. */
export interface RawFrame {
  platform?: unknown;
  filename?: unknown;
  function?: unknown;
  lineno?: unknown;
  colno?: unknown;
  chunk_id?: unknown;
  [key: string]: unknown;
}

/** Whether a frame's file is our own bundle: the browser's and the server's rules differ. */
export type IsOwn = (frame: RawFrame, file: string) => boolean;

/** The URL or path without its query string and hash. */
const fileOf = (frame: RawFrame) =>
  typeof frame.filename === "string" ? (frame.filename.split(/[?#]/, 1)[0] ?? "") : "";

/** An extension's script: Chrome's, Firefox's, Safari's (`webkit-masked-url://hidden/` hides which one). */
const EXTENSION =
  /^(?:chrome-extension|moz-extension|safari-extension|safari-web-extension|ms-browser-extension|webkit-masked-url):/;

/** Where a frame's file is: our bundle, the page itself, an extension, the engine, or anything else. */
function kindOf(frame: RawFrame, file: string, page: string, isOwn: IsOwn): string {
  if (file && isOwn(frame, file)) return "own";
  if (EXTENSION.test(file)) return EXTENSION_FILE;
  if (file && file === page) return PAGE_FILE;
  if (!file || file === "[native code]" || file === "native" || file === "<anonymous>") {
    return NATIVE_FILE;
  }
  return OTHER_FILE;
}

/**
 * The frames with only what is safe to send: our own frames' file (no query string), line, column and chunk
 * id; a page-document frame's kind of file, line and column; every other frame's kind of file. `page` is the page's URL without query string, "" on the server.
 */
export function cleanFrames(frames: RawFrame[], page: string, isOwn: IsOwn): RawFrame[] {
  return frames.map((frame) => {
    const file = fileOf(frame);
    const kind = kindOf(frame, file, page, isOwn);
    const fn =
      typeof frame.function === "string" && ENGINE_FUNCTIONS.has(frame.function)
        ? frame.function
        : "?";
    const base = { platform: frame.platform, function: fn };
    const place = {
      ...(typeof frame.lineno === "number" && { lineno: frame.lineno }),
      ...(typeof frame.colno === "number" && { colno: frame.colno }),
    };
    if (kind === PAGE_FILE) return { ...base, filename: kind, ...place, in_app: false };
    if (kind !== "own") return { ...base, filename: kind, in_app: false };
    return {
      ...base,
      filename: file,
      ...place,
      ...(typeof frame.chunk_id === "string" && { chunk_id: frame.chunk_id }),
      in_app: true,
    };
  });
}

/**
 * Where an error came from, from its cleaned frames: `app` when any frame is ours; else `extension` when any
 * is an extension's; else `browser` when every frame is the page itself or the engine's; else `other`
 * (another script, a library, the runtime); `none` without frames (`Script error.`, a thrown non-error).
 */
export function sourceOf(frames: RawFrame[]): ErrorSource {
  if (frames.length === 0) return "none";
  const files = frames.map((f) => f.filename);
  if (frames.some((f) => f.in_app === true)) return "app";
  if (files.includes(EXTENSION_FILE)) return "extension";
  if (files.every((f) => f === PAGE_FILE || f === NATIVE_FILE)) return "browser";
  return "other";
}
