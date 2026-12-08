"use client";

import { Mail } from "lucide-react";
import ComingSoonChannelPage from "@/components/ComingSoonChannelPage";

export default function EmailPage() {
  return (
    <ComingSoonChannelPage
      title="Email"
      description="Shared inbox routing and email replies will be connected here in a later release."
      icon={Mail}
    />
  );
}
