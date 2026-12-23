import Link from "next/link";
import { Breaks } from "@/components/breaks";
import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { Trail } from "@/components/trail";
import { ENUMS_INTRO, enums } from "@/lib/enums";
import { guides } from "@/lib/guides";
import { render } from "@/lib/md";
import { ENUMS } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/reference/enums", ENUMS.title, ENUMS.description);

/** The enums, a line each: their values are on the page of their table, where the search leads too. */
export default async function Page() {
  const all = await enums();
  return (
    <div className="lay">
      <Trail
        of={[
          ["API reference", "/reference"],
          ["Enums", "/reference/enums"],
        ]}
      />
      <Sidebar kind="reference" active="enums" guides={await guides()} />
      <main className="main" id="main">
        <Doc crumb="API reference" path="/reference/enums" html={await render(ENUMS_INTRO)} toc={[]}>
          <table className="values enums">
            <thead>
              <tr>
                <th>Enum</th>
                <th>What it names</th>
                <th>Values</th>
              </tr>
            </thead>
            <tbody>
              {all.map((e) => (
                <tr key={e.name} id={e.name}>
                  <td>
                    <Link className="mono" href={`/reference/${e.table}`}>
                      <Breaks>{e.name}</Breaks>
                    </Link>
                  </td>
                  <td>{e.about}</td>
                  <td>{e.values.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Doc>
      </main>
    </div>
  );
}
