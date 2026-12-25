// The code of the guides, as their files hold it.
import { DEMOS } from "../lib/demos.ts";
import { ENUMS_INTRO } from "../lib/enums.ts";
import { guides, guideText } from "../lib/guides.ts";

/** The blocks of the guides, then that of the page of the enums. */
const blocks = Promise.all((await guides()).map((g) => guideText(g.slug))).then((all) =>
  [...all, ENUMS_INTRO].flatMap((md) =>
    [...md.matchAll(/```ts\n([\s\S]*?)```/g)].map(([, code = ""]) => code),
  ),
);

/** The block that Try it runs under this name. */
export async function guideCode(name: string) {
  const find = DEMOS[name]?.find;
  const code = find && (await blocks).find((b) => b.includes(find));
  if (!code) throw new Error(`No code of a guide holds ${find ?? name}`);
  return code;
}
