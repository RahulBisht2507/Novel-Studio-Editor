import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import SettingsPageClient from "@/components/studio/SettingsPageClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/");
  }

  const params = await searchParams;
  const initialTab = params.tab === "ai" ? "ai" : "user";

  return <SettingsPageClient initialUser={user} initialTab={initialTab} />;
}
