"use client";

import { Suspense } from "react";
import CadastroWorkspace from "./components/CadastroWorkspace";

export default function CadastroPage() {
  // useSearchParams exige um limite de Suspense
  return (
    <Suspense fallback={null}>
      <CadastroWorkspace />
    </Suspense>
  );
}
