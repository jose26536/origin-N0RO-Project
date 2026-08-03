import { PrismaClient } from "@prisma/client";
import { ensureProposalFromBlueprint } from "../src/lib/proposal/service";

const prisma = new PrismaClient();

async function main() {
  const project = await prisma.project.findFirst({
    where: { status: "blueprint_ready" },
    orderBy: { updatedAt: "desc" },
  });
  if (!project) {
    throw new Error("No blueprint_ready project found");
  }

  // Reset existing proposals for a clean verify
  await prisma.invoice.deleteMany({ where: { projectId: project.id } });
  await prisma.proposal.deleteMany({ where: { projectId: project.id } });

  const proposal = await ensureProposalFromBlueprint(project.id);
  console.log(
    JSON.stringify(
      {
        id: proposal.id,
        status: proposal.status,
        version: proposal.currentVersion,
        sections: proposal.sections.length,
        total: proposal.pricing.total,
        deposit: proposal.pricing.depositAmount,
        token: proposal.publicToken,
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
