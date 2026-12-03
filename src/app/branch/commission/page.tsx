"use client";

import { useEffect, useState } from "react";
import { getUser } from "@/lib/client-auth";
import CommissionTiersManager from "@/components/CommissionTiersManager";

export default function ManagerCommissionPage() {
  const [branchId, setBranchId] = useState<string | null>(null);

  useEffect(() => {
    setBranchId(getUser()?.branchId ?? null);
  }, []);

  if (!branchId) return null;
  return <CommissionTiersManager branchId={branchId} mode="manager" />;
}