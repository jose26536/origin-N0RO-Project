import { PrismaClient } from "@prisma/client";
import { runBrainPipeline } from "../src/lib/brain/pipeline";
import { loadBlueprint } from "../src/lib/brain/persist";

const prisma = new PrismaClient();

async function main() {
  const project = await prisma.project.create({
    data: {
      status: "analysing",
      startupName: "Orbitly",
      ideaDescription:
        "AI workspace for startup operators to plan and ship faster.",
      customers: "Startups",
      problem: "Founders lose weeks translating ideas into buildable specs.",
      platform: "SaaS",
      needsAuth: true,
      payments: JSON.stringify(["Stripe", "Subscriptions"]),
      needsAdmin: true,
      needsFileUpload: true,
      aiFeatures: JSON.stringify(["Chat", "LLM"]),
      integrations: JSON.stringify(["Slack", "Notion"]),
      launchDate: "2 Months",
      budget: 45000,
      currentStep: 14,
      completedAt: new Date(),
    },
  });

  console.log("project", project.id);
  await runBrainPipeline(project.id);
  const blueprint = await loadBlueprint(project.id);
  console.log(
    JSON.stringify(
      {
        status: blueprint?.status,
        hasBusiness: Boolean(blueprint?.business),
        hasTechnical: Boolean(blueprint?.technical),
        hasProduct: Boolean(blueprint?.product),
        hasArchitecture: Boolean(blueprint?.architecture),
        hasDatabase: Boolean(blueprint?.database),
        hasApi: Boolean(blueprint?.api),
        hasRoadmap: Boolean(blueprint?.roadmap),
        price: blueprint?.pricing?.estimatedFixedPrice,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
