/** What is wrong with a field, under it. */
export const ErrorLine = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <p className="err-line" id={id} role="alert">
    {children}
  </p>
);

/** Ties a field to that line, for a reader who hears one without seeing the other. */
export const saidBy = (id: string | undefined) =>
  id ? ({ "aria-invalid": true, "aria-describedby": id } as const) : {};
