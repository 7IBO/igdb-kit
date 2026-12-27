import { Frame } from "@/components/sidebar";
import { olderOf } from "@/lib/older";

type Props = { params: Promise<{ version: string }>; children: React.ReactNode };

export default async function Layout({ params, children }: Props) {
  return (
    <Frame kind="functions" older={await olderOf((await params).version)}>
      {children}
    </Frame>
  );
}
