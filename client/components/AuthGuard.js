"use client";

import { Center, Spinner, Text, VStack } from "@chakra-ui/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";

export default function AuthGuard({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/inbox")}`);
    }
  }, [isAuthenticated, isLoading, pathname, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <Center minH="100vh" bg="gray.50">
        <VStack gap="3">
          <Spinner color="green.600" size="lg" />
          <Text color="gray.600">กำลังตรวจสอบสิทธิ์การใช้งาน</Text>
        </VStack>
      </Center>
    );
  }

  return children;
}
