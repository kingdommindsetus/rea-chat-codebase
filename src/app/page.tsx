import { redirect } from "next/navigation";
import Chat from "@/components/Chat";
import { isAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!(await isAuthenticated())) redirect("/login");
  return <Chat />;
}
