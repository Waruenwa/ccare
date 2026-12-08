"use client";

import { Badge, Box, Flex, HStack, Text, VStack } from "@chakra-ui/react";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import { useAuth } from "@/context/AuthContext";

export default function ComingSoonChannelPage({ title, description, icon: Icon }) {
  return (
    <AuthGuard>
      <ComingSoonContent title={title} description={description} icon={Icon} />
    </AuthGuard>
  );
}

function ComingSoonContent({ title, description, icon: Icon }) {
  const { user, logout } = useAuth();

  return (
    <AppShell user={user} onLogout={logout}>
      <Flex minH="100%" p={{ base: "4", lg: "6" }} align="center" justify="center">
        <Box
          w="100%"
          maxW="720px"
          bg="white"
          borderWidth="1px"
          borderColor="gray.200"
          rounded="md"
          p={{ base: "6", md: "8" }}
        >
          <VStack align="start" gap="4">
            <Flex
              align="center"
              justify="center"
              boxSize="48px"
              rounded="md"
              bg="green.50"
              color="green.700"
            >
              <Icon size={24} />
            </Flex>
            <HStack gap="3" wrap="wrap">
              <Text fontSize="2xl" fontWeight="700" color="gray.900">
                {title}
              </Text>
              <Badge colorPalette="gray" variant="subtle">
                Coming soon
              </Badge>
            </HStack>
            <Text color="gray.600">{description}</Text>
            <Box borderTopWidth="1px" borderColor="gray.100" pt="4" w="100%">
              <Text color="gray.500" fontSize="sm">
                This navigation item is available now so teams can see the planned channel
                structure. Integration work is intentionally out of scope for this release.
              </Text>
            </Box>
          </VStack>
        </Box>
      </Flex>
    </AppShell>
  );
}
