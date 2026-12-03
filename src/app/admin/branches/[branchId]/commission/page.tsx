"use client";

import { useParams } from "next/navigation";
import CommissionTiersManager from "@/components/CommissionTiersManager";

export default function AdminCommissionPage() {
  const params = useParams();
  return <CommissionTiersManager branchId={params.branchId as string} mode="admin" />;
}