import "@dyrected/next/styles";
import { AdminClient } from "./admin-client";

export const metadata = {
  title: "Admin | AweStudio",
};

export default function AdminPage() {
  const baseUrl = process.env.NEXT_PUBLIC_DYRECTED_URL;
  const projectId =
    process.env.NEXT_PUBLIC_DYRECTED_PROJECT_ID ||
    process.env.NEXT_PUBLIC_DYRECTED_SITE_ID;
  const publicApiKey = process.env.NEXT_PUBLIC_DYRECTED_API_KEY;

  return <AdminClient baseUrl={baseUrl} apiKey={publicApiKey} projectId={projectId} />;
}
