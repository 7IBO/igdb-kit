import { OlderPage, olderMeta } from "@/components/older";
import { olderParams } from "@/lib/older";

type Props = { params: Promise<{ version: string; page?: string[] }> };
const at = async ({ params }: Props) => {
  const { version, page = [] } = await params;
  return { version, page: ["functions", ...page] };
};

export const dynamicParams = false;
export const generateStaticParams = () => olderParams("functions");
export const generateMetadata = async (props: Props) => olderMeta(await at(props));

export default async function Page(props: Props) {
  return <OlderPage {...(await at(props))} />;
}
