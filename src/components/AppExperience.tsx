"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { createProject, getProject } from "@/lib/actions/project";
import {
  clearStoredProjectId,
  getStoredProjectId,
  storeProjectId,
} from "@/lib/storage";
import { decideClientProjectPointer } from "@/lib/client-project-pointer";
import { getSalesPhase } from "@/lib/product-preview/actions";
import { AnalysisProgress } from "@/components/brain/AnalysisProgress";
import { InterviewChat } from "@/components/interview/InterviewChat";
import { WelcomeScreen } from "@/components/welcome/WelcomeScreen";
import { ProductPreviewExperience } from "@/components/product-preview/ProductPreviewExperience";
import { CommercialProposalPhase } from "@/components/product-preview/CommercialProposalPhase";
import { CustomerBuildDashboard } from "@/components/product-preview/CustomerBuildDashboard";

type AppPhase =
  | "welcome"
  | "interview"
  | "analysing"
  | "product_preview"
  | "proposal"
  | "building";

export function AppExperience() {
  const [phase, setPhase] = useState<AppPhase>("welcome");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [initialStep, setInitialStep] = useState(0);
  const [isStarting, setIsStarting] = useState(false);
  const [isBooting, setIsBooting] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const storedId = getStoredProjectId();

      try {
        const project = storedId ? await getProject(storedId) : null;
        const decision = decideClientProjectPointer(storedId, project);
        if (decision.clearStorage) {
          clearStoredProjectId();
        }
        if (decision.action !== "hydrate" || cancelled || !project) {
          return;
        }

        setProjectId(decision.projectId);

        if (decision.status === "draft") {
          setInitialStep(project.currentStep);
          setPhase("interview");
          return;
        }

        if (decision.status === "analysing") {
          setPhase("analysing");
          return;
        }

        const sales = await getSalesPhase(project.id);
        if (cancelled) return;
        setPhase(sales.phase);
        if (sales.phase === "interview") {
          setInitialStep(project.currentStep);
        }
      } catch {
        clearStoredProjectId();
      } finally {
        if (!cancelled) setIsBooting(false);
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleStart = useCallback(async () => {
    setIsStarting(true);
    try {
      const project = await createProject();
      storeProjectId(project.id);
      setProjectId(project.id);
      setInitialStep(0);
      setPhase("interview");
    } catch (err) {
      console.error(err);
      setIsStarting(false);
    }
  }, []);

  const handleInterviewComplete = useCallback(() => {
    setPhase("analysing");
  }, []);

  const handleThinkingDone = useCallback(() => {
    setPhase("product_preview");
  }, []);

  if (isBooting) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#05060a]">
        <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#a855f7] shadow-[0_0_12px_#a855f7]" />
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      {phase === "welcome" ? (
        <motion.div
          key="welcome"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          <WelcomeScreen onStart={handleStart} isStarting={isStarting} />
        </motion.div>
      ) : null}

      {phase === "interview" && projectId ? (
        <motion.div
          key="interview"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45 }}
        >
          <InterviewChat
            projectId={projectId}
            initialStep={initialStep}
            onComplete={handleInterviewComplete}
          />
        </motion.div>
      ) : null}

      {phase === "analysing" && projectId ? (
        <motion.div
          key="analysing"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
        >
          <AnalysisProgress
            projectId={projectId}
            onReady={handleThinkingDone}
          />
        </motion.div>
      ) : null}

      {phase === "product_preview" && projectId ? (
        <motion.div
          key="product_preview"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55 }}
        >
          <ProductPreviewExperience
            projectId={projectId}
            onApproved={() => setPhase("proposal")}
          />
        </motion.div>
      ) : null}

      {phase === "proposal" && projectId ? (
        <motion.div
          key="proposal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55 }}
        >
          <CommercialProposalPhase
            projectId={projectId}
            onPaid={() => setPhase("building")}
          />
        </motion.div>
      ) : null}

      {phase === "building" && projectId ? (
        <motion.div
          key="building"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55 }}
        >
          <CustomerBuildDashboard projectId={projectId} />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
