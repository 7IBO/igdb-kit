import { Breaks } from "./breaks";
import { CopyNames } from "./client/copy-names";

export type Value = {
  /** As igdb-kit writes it: PlayStation5. */
  key: string;
  id: number;
  /** As a reader says it: PlayStation 5. */
  label: string;
};

/**
 * The values of an enum: the constant to write, which a click copies whole,
 * its name and its id. The same table on the page of the enums and on the
 * page of each table.
 */
export function Values({ of, rows, anchors }: { of: string; rows: Value[]; anchors?: boolean }) {
  return (
    <CopyNames>
      <table className="values">
        <thead>
          <tr>
            <th>Constant</th>
            <th>Name</th>
            <th>Id</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v.id} id={anchors ? `const-${v.key}` : undefined}>
              <td>
                <button type="button" data-copy={`${of}.${v.key}`} aria-label={`Copy ${of}.${v.key}`}>
                  <code>
                    <Breaks>{v.key}</Breaks>
                  </code>
                </button>
              </td>
              <td>
                <Breaks>{v.label}</Breaks>
              </td>
              <td>{v.id}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </CopyNames>
  );
}
