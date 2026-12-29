import { expect, test } from "bun:test";
import ts from "typescript-5.9";
import { program, SRC } from "../../scripts/functions/source";

// The docs write the default of an option beside its name, limit = 10, from the @defaultValue of
// its comment: here each is held to what the code gives when the option is left out.
interface Said {
  option: string;
  name: string;
  value: string;
}
const files = program
  .getSourceFiles()
  .filter((f) => f.fileName.startsWith(SRC) && !f.fileName.includes("/generated/"));
const said: (Said & { file: string; text: string })[] = [];
const given: { name: string; value: string; file: string }[] = [];
const named = new Map<string, string>();

/** The last name of `options.limit`, or `limit` alone. */
const last = (n: ts.Expression) =>
  ts.isPropertyAccessExpression(n) ? n.name.text : ts.isIdentifier(n) ? n.text : "";
/** A value as the comments write it: 45_000 is 45000, and what a type asks for is not said. */
const plain = (n: ts.Node): string => {
  const inside = ts.isParenthesizedExpression(n) || ts.isAsExpression(n) ? n.expression : undefined;
  return inside ? plain(inside) : n.getText();
};

for (const f of files) {
  const file = f.fileName.slice(SRC.length);
  const visit = (n: ts.Node): void => {
    ts.forEachChild(n, visit);
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer)
      if (/^[A-Z][A-Z_\d]+$/.test(n.name.text)) named.set(n.name.text, plain(n.initializer));
    // function f({ limit = 10 }) and function f(limit = 10)
    if ((ts.isBindingElement(n) || ts.isParameter(n)) && n.initializer) {
      const name = (ts.isBindingElement(n) && n.propertyName) || n.name;
      given.push({ name: name.getText(), value: plain(n.initializer), file });
    }
    if (ts.isBinaryExpression(n)) {
      const by = n.operatorToken.kind;
      if (by === ts.SyntaxKind.QuestionQuestionToken)
        given.push({ name: last(n.left), value: plain(n.right), file });
      // options.strict !== false: on unless it is turned off.
      else if (/^[!=]==$/.test(n.operatorToken.getText()) && n.right.kind === ts.SyntaxKind.FalseKeyword)
        given.push({ name: last(n.left), value: "true", file });
    }
    if (!ts.isPropertySignature(n)) return;
    const tag = ts.getJSDocTags(n).find((t) => t.tagName.text === "defaultValue");
    const text = ts
      .getJSDocCommentsAndTags(n)
      .filter(ts.isJSDoc)
      .map((d) => ts.getTextOfJSDocComment(d.comment) ?? "")
      .join(" ")
      .replace(/\s+/g, " ");
    const of = ts.isInterfaceDeclaration(n.parent) ? n.parent.name.text : "";
    const value = (ts.getTextOfJSDocComment(tag?.comment) ?? "").trim().replace(/^`|`$/g, "");
    const name = n.name.getText();
    if (tag || (n.questionToken && text)) said.push({ option: `${of}.${name}`, name, value, file, text });
  };
  visit(f);
}
/** DAY_MS as its number, and 24 * 60 * 60 * 1000 as what it makes. */
const worth = (value: string): string => {
  const whole = value.replace(/\b[A-Z][A-Z_\d]+\b/g, (n) => named.get(n) ?? n).replace(/(?<=\d)_(?=\d)/g, "");
  const parts = whole.split("*").map((x) => x.trim());
  return parts.every((x) => /^\d+$/.test(x)) ? String(parts.reduce((n, x) => n * Number(x), 1)) : whole;
};
const values = said.filter((s) => s.value);

test("a default said beside an option's name is the one the code gives", () => {
  const READ_BY_HAND = [
    // eq() has the other one in the same file.
    "PartOptions.caseSensitive",
    // Its file gives the one of sync(), another option: batcher.ts gives this one.
    "ExecuteOptions.priority",
    // Compared, options.prefer === "background", which gives nothing.
    "BestImageOptions.prefer",
  ];
  const wrong = values.filter((s) => {
    const all = given.filter((g) => g.name === s.name);
    // Several functions have a limit: the one of the option's own file counts, where it has one.
    const here = all.filter((g) => g.file === s.file);
    // An option that is off is never given false: nothing turns it on.
    if (s.value === "false") return here.some((g) => worth(g.value) === "true");
    return !(here.length ? here : all).some((g) => worth(g.value) === worth(s.value));
  });
  expect(wrong.map((s) => s.option)).toEqual(READ_BY_HAND);
  // An option that one function alone has is given the same wherever the code gives it a value.
  const other = values.filter(
    (s) =>
      said.filter((o) => o.name === s.name).length === 1 &&
      given.some((g) => g.name === s.name && worth(g.value) !== worth(s.value)),
  );
  expect(other.map((s) => s.option)).toEqual([
    // sync() has a step that it can take at once, `now`.
    "LocalLimiterOptions.now",
    // An address left out is an empty text for the message that asks for it.
    "IGDBServerClientOptions.baseUrl",
  ]);
  expect(values.length).toBeGreaterThan(60);
});

test("a default has one place: @defaultValue for a value, « Default: … » for what words alone can say", () => {
  const twice = values.filter((s) => /\bDefaults?\b/.test(s.text));
  expect(twice.map((s) => s.option)).toEqual([]);
  // « Default: 10. » is a value that its place would show better, and « (default) » is easily missed.
  const loose = said.filter(
    (s) =>
      !s.value &&
      (/\bDefaults? (?!: )(?!before)|\(default\b/i.test(s.text) ||
        /Default: (`[^`]+`|[\d_,]+)\./.test(s.text)),
  );
  expect(loose.map((s) => `${s.option}: ${s.text}`)).toEqual([]);
});
