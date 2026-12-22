import { InstallGuide } from "@/components/pwa/InstallGuide";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata = { title: "Get the app - FinScope" };

export default function InstallPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Get the app"
        description="Add FinScope to your home screen. It opens full screen like any other app, and updates itself. No app store needed."
      />
      <InstallGuide />
    </div>
  );
}
