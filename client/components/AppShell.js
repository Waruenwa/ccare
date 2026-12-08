"use client";

import { Badge, Box, Button, Center, Flex, HStack, Text, VStack } from "@chakra-ui/react";
import {
  CalendarClock,
  CalendarDays,
  ClipboardList,
  FileText,
  Headphones,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Search,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { getCallCenterRole, isCallCenterAgent, isCallCenterHead, isCollector } from "@/lib/roles";

export default function AppShell({ user, onLogout, children, contentProps = {} }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  function closeSidebar() {
    setIsSidebarOpen(false);
  }

  return (
    <Flex minH="100vh" bg="#f0f4f3">
      <Box display={{ base: "none", lg: "block" }} flexShrink="0">
        <SidebarContent user={user} onLogout={onLogout} onNavigate={closeSidebar} />
      </Box>

      {isSidebarOpen ? (
        <Box
          position="fixed"
          inset="0"
          bg="blackAlpha.500"
          zIndex="overlay"
          display={{ base: "block", lg: "none" }}
          onClick={closeSidebar}
        >
          <Box onClick={(event) => event.stopPropagation()}>
            <SidebarContent user={user} onLogout={onLogout} onNavigate={closeSidebar} />
          </Box>
        </Box>
      ) : null}

      <Flex direction="column" flex="1" minW="0" minH="100vh">
        <Flex
          display={{ base: "flex", lg: "none" }}
          align="center"
          justify="space-between"
          px="4"
          h="56px"
          bg="#0e3734"
          color="white"
          flexShrink="0"
        >
          <Text fontWeight="900" color="#ff8c00" letterSpacing="wide">
            CCARE
          </Text>
          <Button
            aria-label="Open navigation"
            variant="ghost"
            size="sm"
            px="2"
            color="white"
            _hover={{ bg: "whiteAlpha.200" }}
            onClick={() => setIsSidebarOpen(true)}
          >
            <Menu size={20} />
          </Button>
        </Flex>

        <Box as="main" flex="1" minH="0" minW="0" {...contentProps}>
          {children}
        </Box>
      </Flex>
    </Flex>
  );
}

function SidebarContent({ user, onLogout, onNavigate }) {
  const pathname = usePathname();
  const router = useRouter();
  const callCenterRole = getCallCenterRole(user);
  const isHead = isCallCenterHead(user);
  const isAgent = isCallCenterAgent(user);
  const isCollectorStaff = isCollector(user);
  const isLineRoute =
    pathname === "/inbox" || pathname === "/customers" || pathname.startsWith("/line");

  function goTo(path) {
    router.push(path);
    onNavigate?.();
  }

  const userInitial = (user?.displayName || user?.username || "A").charAt(0).toUpperCase();

  return (
    <Flex direction="column" w="240px" h="100vh" bg="#0e3734" color="white">
      <Flex align="center" justify="space-between" px="5" pt="6" pb="4">
        <Box minW="0">
          <Text fontSize="2xl" fontWeight="900" color="#ff8c00" letterSpacing="wide" lineHeight="1.1">
            CCARE
          </Text>
          <Text fontSize="xs" color="gray.300" fontWeight="500" mt="0.5">
            Call Center
          </Text>
        </Box>
        <Button
          display={{ base: "inline-flex", lg: "none" }}
          aria-label="Close navigation"
          variant="ghost"
          size="sm"
          px="2"
          color="white"
          _hover={{ bg: "whiteAlpha.200" }}
          onClick={onNavigate}
        >
          <X size={18} />
        </Button>
      </Flex>

      <VStack as="nav" align="stretch" gap="1.5" px="3" py="3" flex="1">
        {isHead ? (
          <>
            <NavButton
              icon={<Users size={18} />}
              label="ภาพรวมวันนี้"
              active={pathname === "/team-dashboard"}
              onClick={() => goTo("/team-dashboard")}
            />
            <NavButton
              icon={<Search size={18} />}
              label="ค้นหางาน"
              active={pathname === "/search"}
              onClick={() => goTo("/search")}
            />
            <NavButton
              icon={<MessageCircle size={18} />}
              label="LINE Customers"
              active={pathname === "/customers"}
              onClick={() => goTo("/customers")}
            />
            <NavButton
              icon={<CalendarDays size={18} />}
              label="จัดตารางเวร"
              active={pathname === "/staff-schedule"}
              onClick={() => goTo("/staff-schedule")}
            />
            <NavButton
              icon={<FileText size={18} />}
              label="สรุปส่ง HR"
              active={pathname === "/hr-report"}
              onClick={() => goTo("/hr-report")}
            />
          </>
        ) : isAgent ? (
          <>
            <NavButton
              icon={<LayoutDashboard size={18} />}
              label="งานของฉัน"
              active={pathname === "/my-work"}
              onClick={() => goTo("/my-work")}
            />
            <NavButton
              icon={<CalendarClock size={18} />}
              label="ตารางของฉัน"
              active={pathname === "/my-schedule"}
              onClick={() => goTo("/my-schedule")}
            />
            <NavButton
              icon={<MessageCircle size={18} />}
              label="LINE"
              active={isLineRoute}
              onClick={() => goTo("/line-chat")}
            />
            {isLineRoute ? (
              <VStack align="stretch" gap="1" pl="6" pr="0.5" pb="1.5">
                <SubNavButton label="กล่องข้อความ" active={pathname === '/line-chat'} onClick={() => goTo('/line-chat')} />
                <SubNavButton
                  label="Inbox"
                  active={pathname === "/inbox"}
                  onClick={() => goTo("/inbox")}
                />
              </VStack>
            ) : null}
            <NavButton
              icon={<Smartphone size={18} />}
              label="ARMA"
              active={pathname === "/arma"}
              onClick={() => goTo("/arma")}
            />
            <NavButton
              icon={<Headphones size={18} />}
              label="3CX (เร็ว ๆ นี้)"
              active={false}
              disabled
            />
            <NavButton
              icon={<Mail size={18} />}
              label="Email (เร็ว ๆ นี้)"
              active={false}
              disabled
            />
            <NavButton
              icon={<Search size={18} />}
              label="Search"
              active={pathname === "/search"}
              onClick={() => goTo("/search")}
            />
          </>
        ) : isCollectorStaff ? (
          <>
            <NavButton
              icon={<ClipboardList size={18} />}
              label="งานที่ส่งมา"
              active={pathname === "/collector-work"}
              onClick={() => goTo("/collector-work")}
            />
            <NavButton
              icon={<Search size={18} />}
              label="Search"
              active={pathname === "/search"}
              onClick={() => goTo("/search")}
            />
          </>
        ) : (
          <NavButton
            icon={<LayoutDashboard size={18} />}
            label="Dashboard"
            active={pathname === "/dashboard"}
            onClick={() => goTo("/dashboard")}
          />
        )}
      </VStack>

      <Box px="3" py="4" borderTopWidth="1px" borderColor="whiteAlpha.200">
        <VStack align="stretch" gap="3">
          <HStack gap="2.5" minW="0">
            <Center
              w="36px"
              h="36px"
              rounded="full"
              border="2px solid"
              borderColor="whiteAlpha.400"
              bg="#092523"
              color="white"
              fontWeight="800"
              fontSize="sm"
              flexShrink="0"
            >
              {userInitial}
            </Center>
            <Box minW="0" flex="1">
              <Text fontSize="sm" fontWeight="700" color="white" truncate>
                {user?.displayName || user?.username || "Staff"}
              </Text>
              <HStack gap="1" mt="0.5" wrap="wrap">
                <Badge bg="#15803d" color="white" size="xs" px="1.5" borderRadius="sm">
                  {user?.role || "ADMIN"}
                </Badge>
                {callCenterRole ? (
                  <Badge bg="#e53e3e" color="white" size="xs" px="1.5" borderRadius="sm">
                    CCARE: {callCenterRole}
                  </Badge>
                ) : (
                  <Badge bg="orange.500" color="white" size="xs" px="1.5" borderRadius="sm">
                    no access
                  </Badge>
                )}
              </HStack>
            </Box>
          </HStack>
          <Button
            variant="ghost"
            size="sm"
            h="36px"
            color="gray.300"
            justifyContent="flex-start"
            px="2"
            _hover={{ bg: "whiteAlpha.200", color: "white" }}
            onClick={onLogout}
          >
            <LogOut size={16} />
            <Text fontSize="sm" fontWeight="500" ml="1">
              ออกจากระบบ
            </Text>
          </Button>
        </VStack>
      </Box>
    </Flex>
  );
}

function NavButton({ icon, label, active, onClick, disabled = false }) {
  return (
    <Button
      variant="ghost"
      justifyContent="flex-start"
      fontWeight={active ? "700" : "500"}
      h="42px"
      px="3.5"
      borderRadius="lg"
      fontSize="sm"
      bg={active ? "#e53e3e" : "transparent"}
      color={active ? "white" : "gray.200"}
      _hover={active ? { bg: "#dc2626" } : { bg: "#134e48", color: "white" }}
      onClick={onClick}
      disabled={disabled}
    >
      <HStack gap="3" minW="0">
        {icon}
        <Text truncate>{label}</Text>
      </HStack>
    </Button>
  );
}

function SubNavButton({ label, active, onClick }) {
  return (
    <Button
      variant="ghost"
      justifyContent="flex-start"
      h="34px"
      px="3"
      borderRadius="md"
      fontSize="sm"
      fontWeight={active ? "700" : "600"}
      bg={active ? "#e53e3e" : "transparent"}
      color={active ? "white" : "gray.300"}
      _hover={active ? { bg: "#dc2626" } : { bg: "#134e48", color: "white" }}
      onClick={onClick}
    >
      <Text truncate>{label}</Text>
    </Button>
  );
}
