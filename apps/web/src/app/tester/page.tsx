import { LayerTester } from "@/components/LayerTester";
import { PageHeader } from "@/components/ui";

export default function TesterPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Live tester"
        description="See how each layer scores a prompt. It uses your current policy and rules, and nothing you test here is logged."
      />
      <LayerTester />
    </div>
  );
}
