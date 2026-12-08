"use client";

import { Badge, Box, Button, Flex, HStack, Text } from "@chakra-ui/react";
import { LogOut, MessageCircle } from "lucide-react";

export default function AppHeader({ user, onLogout }) {
  return (
    <Flex
      align="center"
      justify="space-between"
      h="64px"
      px="6"
      borderBottomWidth="1px"
      borderColor="gray.200"
      bg="white"
      flexShrink="0"
    >
      <HStack gap="3">
        <Box color="green.600">
          <MessageCircle size={24} />
        </Box>
        <Text fontSize="xl" fontWeight="700" color="gray.900">
          Call Center
        </Text>
      </HStack>

      <HStack gap="4">
        <Box textAlign="right">
          <Text fontWeight="600" color="gray.900">
            {user?.displayName || user?.username || "Staff"}
          </Text>
          <Badge colorPalette="green" variant="subtle">
            {user?.role || "AGENT"}
          </Badge>
        </Box>
        <Button variant="outline" size="sm" onClick={onLogout}>
          <LogOut size={16} />
          Logout
        </Button>
      </HStack>
    </Flex>
  );
}
