// Writes functions.md, which ships with the package: every function of igdb-kit in a
// line, by what it is for, then its enums. The guides show the main ones; an assistant
// that reads node_modules, or a reader on GitHub, finds the others here.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { topicEntries, topicModules } from "./functions/entry";
import { enums } from "./functions/enums";
import { functions } from "./functions/read";
import { TOPICS, type Topic } from "./functions/topics";

export function functionsMarkdown() {
  const all = functions();
  const section = (topic: Topic) => {
    const { main, others } = topicModules(topic, all);
    const from = main && `${others ? "Mostly from" : "From"} \`${main}\`${others ? `, ${others}` : ""}.`;
    const lines = topicEntries(topic, all).map(
      (e) =>
        `- ${e.code ? `\`${e.title}\`` : e.title}${e.fields ? `, with \`${e.fields.join("()`, `")}()\`` : ""}: ${e.text}`,
    );
    return `### ${topic.title}\n\n${[topic.lead, from].filter(Boolean).join(" ")}\n\n${lines.join("\n")}`;
  };
  return `# Functions

Every function of igdb-kit in a line, by what it is for. The options, what a call gives and an example are in its comment, in \`dist/*.d.ts\`, which an editor shows on hover. The [guides](llms.txt) show the main ones at work.

${TOPICS.map((group) => `## ${group.label}\n\n${group.topics.map(section).join("\n\n")}`).join("\n\n")}

## Enums

The ids of IGDB's fixed values, by name, one enum for each table. From \`igdb-kit\`.

${enums()
  .map((e) => `- \`${e.name}\`: \`${e.table}\`, as \`${e.name}.${e.value}\``)
  .join("\n")}
`;
}

if (import.meta.main) writeFileSync(join(import.meta.dir, "../functions.md"), functionsMarkdown());
