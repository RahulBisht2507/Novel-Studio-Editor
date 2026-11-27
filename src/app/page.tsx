import { getSessionUser } from "@/lib/auth";
import AuthView from "@/components/AuthView";
import NovelStudio from "@/components/NovelStudio";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();

  if (!user) {
    return <AuthView />;
  }

  return <NovelStudio user={user} />;
}
