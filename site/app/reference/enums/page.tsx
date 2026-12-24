import { Breaks } from "@/components/breaks";
import { PageLink } from "@/components/client/page-link";
import { Doc } from "@/components/doc";
import { Trail } from "@/components/trail";
import { ENUMS_INTRO, enums } from "@/lib/enums";
import { render } from "@/lib/md";
import { ENUMS } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/reference/enums", ENUMS.title, ENUMS.description);

/** The enums, a line each: their values are on the page of their table, where the search leads too. */
export default async function Page() {
  const all = await enums();
  return (
    <>
      <Trail
        of={[
          ["API reference", "/reference"],
          ["Enums", "/reference/enums"],
        ]}
      />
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
                    <PageLink className="mono" href={`/reference/${e.table}`}>
                      <Breaks>{e.name}</Breaks>
                    </PageLink>
                  </td>
                  <td>{e.about}</td>
                  <td>{e.values.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Doc>
      </main>
    </>
  );
}
