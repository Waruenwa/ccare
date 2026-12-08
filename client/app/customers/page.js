"use client";

import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Center,
  Flex,
  HStack,
  Input,
  NativeSelect,
  Separator,
  SimpleGrid,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import {
  Building2,
  Clock,
  Eye,
  MessageCircle,
  Search,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

const verificationFilters = [
  { value: "all", label: "ทุกสถานะ" },
  { value: "verified", label: "ยืนยันแล้ว" },
  { value: "unverified", label: "ยังไม่ยืนยัน" },
];

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getCustomerName(customer) {
  return customer?.customer?.fullName || customer?.lineDisplayName || "LINE User";
}

function getSearchText(customer) {
  return [
    customer.lineDisplayName,
    customer.lineUserId,
    customer.citizenIdLast4,
    customer.phoneLast4,
    customer.customer?.fullName,
    customer.customer?.phoneNumber,
    customer.customer?.email,
    customer.customer?.companyName,
    ...(customer.customer?.customerIds || []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function getVerificationBadge(customer) {
  return customer.isVerified
    ? { label: "Verified", palette: "green" }
    : { label: "Unverified", palette: "orange" };
}

export default function CustomersPage() {
  return (
    <AuthGuard>
      <CustomersContent />
    </AuthGuard>
  );
}

function CustomersContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const [customers, setCustomers] = useState([]);
  const [selectedLineUserId, setSelectedLineUserId] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const callCenterRole = getCallCenterRole(user);
  const canAccess = callCenterRole === "head";

  const loadCustomers = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const result = await api.customers({
        onUnauthorized: handleUnauthorized,
      });
      const nextCustomers = result.customers || [];
      setCustomers(nextCustomers);
      setSelectedLineUserId((current) => current || nextCustomers[0]?.lineUserId || "");
    } catch (requestError) {
      setError(
        requestError.status === 403
          ? "LINE Customers เปิดให้ Call Center Head ดูเท่านั้น"
          : requestError.message || "โหลดข้อมูล LINE Customers ไม่สำเร็จ"
      );
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    if (!user) {
      return;
    }

    if (callCenterRole === "callcenter") {
      router.replace("/my-work");
      return;
    }

    if (!canAccess) {
      router.replace(getRoleHomePath(user));
      return;
    }

    loadCustomers();
  }, [callCenterRole, canAccess, loadCustomers, router, user]);

  const filteredCustomers = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return customers.filter((customer) => {
      const matchesStatus =
        verificationFilter === "all" ||
        (verificationFilter === "verified" && customer.isVerified) ||
        (verificationFilter === "unverified" && !customer.isVerified);
      const matchesSearch =
        !normalizedSearch || getSearchText(customer).includes(normalizedSearch);

      return matchesStatus && matchesSearch;
    });
  }, [customers, searchTerm, verificationFilter]);

  const selectedCustomer =
    filteredCustomers.find((customer) => customer.lineUserId === selectedLineUserId) ||
    filteredCustomers[0] ||
    null;

  const verifiedCount = customers.filter((customer) => customer.isVerified).length;
  const unverifiedCount = customers.length - verifiedCount;

  function openReadOnlyHistory(customer) {
    if (!customer?.lineUserId || customer.conversationCount === 0) {
      return;
    }

    router.push(`/case-monitor?lineUserId=${encodeURIComponent(customer.lineUserId)}`);
  }

  if (!canAccess) {
    return (
      <AppShell user={user} onLogout={logout}>
        <Center minH="100vh">
          <VStack gap="3">
            <Text fontSize="lg" fontWeight="700" color="gray.900">
              Access denied
            </Text>
            <Text color="gray.500">LINE Customers is available to Call Center heads only.</Text>
          </VStack>
        </Center>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} onLogout={logout}>
      <Box p={{ base: "4", lg: "6" }}>
        <VStack align="stretch" gap="5">
          <Flex justify="space-between" gap="4" direction={{ base: "column", xl: "row" }}>
            <Box>
              <HStack gap="2.5">
                <MessageCircle size={26} />
                <Text fontSize="2xl" fontWeight="800" color="gray.900">
                  LINE Customers
                </Text>
              </HStack>
              <Text color="gray.600" mt="1">
                ดูข้อมูลผู้สมัครและลูกค้า LINE แบบ read-only สำหรับ Head
              </Text>
            </Box>

            <SimpleGrid columns={{ base: 1, sm: 3 }} gap="3" minW={{ xl: "420px" }}>
              <MetricCard label="ทั้งหมด" value={customers.length} />
              <MetricCard label="ยืนยันแล้ว" value={verifiedCount} palette="green" />
              <MetricCard label="ยังไม่ยืนยัน" value={unverifiedCount} palette="orange" />
            </SimpleGrid>
          </Flex>

          {error ? (
            <Alert.Root status="error">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{error}</Alert.Title>
              </Alert.Content>
            </Alert.Root>
          ) : null}

          <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md">
            <Flex
              align={{ base: "stretch", lg: "center" }}
              justify="space-between"
              gap="3"
              p="4"
              borderBottomWidth="1px"
              direction={{ base: "column", lg: "row" }}
            >
              <HStack
                flex="1"
                maxW={{ lg: "520px" }}
                h="40px"
                px="3"
                borderWidth="1px"
                borderColor="gray.200"
                rounded="md"
                bg="white"
              >
                <Search size={17} color="#6b7280" />
                <Input
                  border="0"
                  px="0"
                  h="38px"
                  placeholder="ค้นหาชื่อ LINE, ชื่อลูกค้า, เบอร์โทร, contract"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  _focusVisible={{ outline: "none", boxShadow: "none" }}
                />
              </HStack>

              <NativeSelect.Root w={{ base: "100%", lg: "220px" }}>
                <NativeSelect.Field
                  value={verificationFilter}
                  onChange={(event) => setVerificationFilter(event.target.value)}
                >
                  {verificationFilters.map((filter) => (
                    <option key={filter.value} value={filter.value}>
                      {filter.label}
                    </option>
                  ))}
                </NativeSelect.Field>
              </NativeSelect.Root>
            </Flex>

            {isLoading ? (
              <Center h="360px">
                <HStack color="gray.500">
                  <Spinner size="sm" />
                  <Text>กำลังโหลด LINE Customers</Text>
                </HStack>
              </Center>
            ) : customers.length === 0 ? (
              <EmptyState title="ยังไม่มี LINE Customers" description="เมื่อลูกค้าเริ่มติดต่อหรือสมัครผ่าน LINE รายชื่อจะแสดงที่นี่" />
            ) : filteredCustomers.length === 0 ? (
              <EmptyState title="ไม่พบข้อมูลตามเงื่อนไข" description="ลองเปลี่ยนคำค้นหาหรือสถานะการยืนยัน" />
            ) : (
              <Flex direction={{ base: "column", "2xl": "row" }} minH="560px">
                <CustomerList
                  customers={filteredCustomers}
                  selectedLineUserId={selectedCustomer?.lineUserId}
                  onSelect={setSelectedLineUserId}
                />

                <CustomerProfile
                  customer={selectedCustomer}
                  onOpenHistory={() => openReadOnlyHistory(selectedCustomer)}
                />
              </Flex>
            )}
          </Box>
        </VStack>
      </Box>
    </AppShell>
  );
}

function MetricCard({ label, value, palette = "gray" }) {
  return (
    <Box borderWidth="1px" borderColor="gray.200" rounded="md" px="4" py="3" bg="white">
      <Text fontSize="xs" fontWeight="700" color="gray.500" textTransform="uppercase">
        {label}
      </Text>
      <Text fontSize="2xl" fontWeight="800" color={`${palette}.700`}>
        {value}
      </Text>
    </Box>
  );
}

function EmptyState({ title, description }) {
  return (
    <Center h="360px">
      <VStack gap="3" color="gray.500" textAlign="center">
        <Users size={42} />
        <Text fontWeight="800" color="gray.800">
          {title}
        </Text>
        <Text>{description}</Text>
      </VStack>
    </Center>
  );
}

function CustomerList({ customers, selectedLineUserId, onSelect }) {
  return (
    <Box
      w={{ base: "100%", "2xl": "460px" }}
      borderRightWidth={{ base: "0", "2xl": "1px" }}
      borderBottomWidth={{ base: "1px", "2xl": "0" }}
      borderColor="gray.200"
      maxH={{ base: "420px", "2xl": "none" }}
      overflowY="auto"
    >
      <VStack align="stretch" gap="0">
        {customers.map((customer) => {
          const badge = getVerificationBadge(customer);
          const isSelected = selectedLineUserId === customer.lineUserId;

          return (
            <Box
              key={customer.lineUserId}
              as="button"
              type="button"
              textAlign="left"
              w="100%"
              p="4"
              bg={isSelected ? "green.50" : "white"}
              borderLeftWidth="4px"
              borderLeftColor={isSelected ? "green.500" : "transparent"}
              borderBottomWidth="1px"
              borderColor="gray.100"
              _hover={{ bg: isSelected ? "green.50" : "gray.50" }}
              onClick={() => onSelect(customer.lineUserId)}
            >
              <HStack align="start" gap="3">
                <Avatar.Root size="md">
                  <Avatar.Image src={customer.pictureUrl || undefined} />
                  <Avatar.Fallback name={getCustomerName(customer)} />
                </Avatar.Root>

                <Box flex="1" minW="0">
                  <HStack gap="2" mb="1">
                    <Text fontWeight="800" color="gray.900" truncate>
                      {getCustomerName(customer)}
                    </Text>
                    <Badge colorPalette={badge.palette} size="sm">
                      {badge.label}
                    </Badge>
                  </HStack>

                  <Text fontSize="sm" color="gray.600" truncate>
                    LINE: {customer.lineDisplayName || "-"}
                  </Text>
                  <Text fontSize="xs" color="gray.500" truncate>
                    Latest contact: {formatDate(customer.latestContactAt)}
                  </Text>

                  <HStack gap="2" mt="2" wrap="wrap">
                    <Badge variant="subtle" colorPalette="blue">
                      {customer.conversationCount || 0} history
                    </Badge>
                    {customer.openConversationCount > 0 ? (
                      <Badge variant="subtle" colorPalette="orange">
                        {customer.openConversationCount} open
                      </Badge>
                    ) : null}
                  </HStack>
                </Box>
              </HStack>
            </Box>
          );
        })}
      </VStack>
    </Box>
  );
}

function CustomerProfile({ customer, onOpenHistory }) {
  if (!customer) {
    return null;
  }

  const badge = getVerificationBadge(customer);
  const contracts = customer.customer?.contracts || [];
  const history = customer.conversationHistory || [];

  return (
    <Box flex="1" minW="0" p={{ base: "4", lg: "5" }}>
      <VStack align="stretch" gap="5">
        <Flex justify="space-between" gap="4" direction={{ base: "column", lg: "row" }}>
          <HStack align="center" gap="4" minW="0">
            <Avatar.Root size="xl">
              <Avatar.Image src={customer.pictureUrl || undefined} />
              <Avatar.Fallback name={getCustomerName(customer)} />
            </Avatar.Root>
            <Box minW="0">
              <HStack gap="2" wrap="wrap">
                <Text fontSize="xl" fontWeight="800" color="gray.900" truncate>
                  {getCustomerName(customer)}
                </Text>
                <Badge colorPalette={badge.palette}>{badge.label}</Badge>
              </HStack>
              <Text color="gray.600" truncate>
                LINE display name: {customer.lineDisplayName || "-"}
              </Text>
              <Text fontSize="sm" color="gray.500" truncate>
                LINE Customer ID: {customer.lineUserId}
              </Text>
            </Box>
          </HStack>

          <Button
            alignSelf={{ base: "stretch", lg: "flex-start" }}
            variant="outline"
            disabled={(customer.conversationCount || 0) === 0}
            onClick={onOpenHistory}
          >
            <Eye size={17} />
            Open read-only history
          </Button>
        </Flex>

        <SimpleGrid columns={{ base: 1, lg: 3 }} gap="3">
          <InfoTile
            icon={<ShieldCheck size={18} />}
            label="LINE verification"
            value={customer.isVerified ? `ยืนยันเมื่อ ${formatDate(customer.verifiedAt)}` : "ยังไม่ยืนยันตัวตน"}
          />
          <InfoTile
            icon={<Clock size={18} />}
            label="Latest contact"
            value={formatDate(customer.latestContactAt)}
          />
          <InfoTile
            icon={<MessageCircle size={18} />}
            label="Conversation history"
            value={`${customer.conversationCount || 0} รายการ`}
          />
        </SimpleGrid>

        <Separator />

        <SimpleGrid columns={{ base: 1, xl: 2 }} gap="5">
          <Section title="Customer Information" icon={<UserRound size={18} />}>
            <Field label="ชื่อ-นามสกุล" value={customer.customer?.fullName || "-"} />
            <Field label="เบอร์โทรศัพท์" value={customer.customer?.phoneNumber || customer.phoneLast4 || "-"} />
            <Field label="Email" value={customer.customer?.email || "-"} />
            <Field label="เลขบัตรประชาชน" value={customer.customer?.citizenId || customer.citizenIdLast4 || "-"} />
            <Field label="ที่อยู่" value={customer.customer?.address || "-"} />
          </Section>

          <Section title="Company / Contract Summary" icon={<Building2 size={18} />}>
            <Field label="บริษัท" value={customer.customer?.companyName || "-"} />
            <Field
              label="Customer / Contract ID"
              value={(customer.customer?.customerIds || []).join(", ") || "-"}
            />
            <Field label="จำนวนสัญญา" value={`${customer.customer?.contractCount || 0} สัญญา`} />
            <Field label="มีผู้ค้ำ" value={customer.customer?.hasGuarantor ? "มี" : "ไม่มีข้อมูล"} />

            {contracts.length > 0 ? (
              <VStack align="stretch" gap="2" mt="2">
                {contracts.slice(0, 3).map((contract) => (
                  <Box key={contract.id} borderWidth="1px" borderColor="gray.200" rounded="md" p="3">
                    <Text fontWeight="700" color="gray.900">
                      {contract.contractNumber || "Contract"}
                    </Text>
                    <Text fontSize="sm" color="gray.600">
                      {contract.companyName || "-"} | {contract.status || "-"}
                    </Text>
                  </Box>
                ))}
              </VStack>
            ) : null}
          </Section>
        </SimpleGrid>

        <Section title="Contact / Conversation History" icon={<MessageCircle size={18} />}>
          {history.length === 0 ? (
            <Text color="gray.500">ยังไม่มีประวัติการสนทนา</Text>
          ) : (
            <VStack align="stretch" gap="3">
              {history.map((item) => (
                <Box key={item.conversationId} borderWidth="1px" borderColor="gray.200" rounded="md" p="3">
                  <Flex justify="space-between" gap="3" direction={{ base: "column", md: "row" }}>
                    <Box minW="0">
                      <HStack gap="2" wrap="wrap">
                        <Text fontWeight="800" color="gray.900">
                          {item.caseNumber || "Case"}
                        </Text>
                        <Badge colorPalette={item.status === "OPEN" ? "orange" : "gray"}>
                          {item.status}
                        </Badge>
                      </HStack>
                      <Text fontSize="sm" color="gray.600" truncate>
                        {item.topic || "General"} | Assigned: {item.assignedUserName || "Unassigned"}
                      </Text>
                    </Box>
                    <Text fontSize="sm" color="gray.500" flexShrink="0">
                      {formatDate(item.lastMessageAt)}
                    </Text>
                  </Flex>
                  <Text mt="2" fontSize="sm" color="gray.700" lineClamp={2}>
                    {item.lastMessagePreview || "ไม่มีข้อความล่าสุด"}
                  </Text>
                </Box>
              ))}
            </VStack>
          )}
        </Section>
      </VStack>
    </Box>
  );
}

function InfoTile({ icon, label, value }) {
  return (
    <Box borderWidth="1px" borderColor="gray.200" rounded="md" p="3">
      <HStack color="gray.500" gap="2">
        {icon}
        <Text fontSize="xs" fontWeight="800" textTransform="uppercase">
          {label}
        </Text>
      </HStack>
      <Text mt="2" fontWeight="700" color="gray.900">
        {value}
      </Text>
    </Box>
  );
}

function Section({ title, icon, children }) {
  return (
    <Box>
      <HStack gap="2" mb="3" color="gray.900">
        {icon}
        <Text fontWeight="800">{title}</Text>
      </HStack>
      <VStack align="stretch" gap="2">
        {children}
      </VStack>
    </Box>
  );
}

function Field({ label, value }) {
  return (
    <Flex justify="space-between" gap="4" borderBottomWidth="1px" borderColor="gray.100" py="2">
      <Text color="gray.500" fontSize="sm" flexShrink="0">
        {label}
      </Text>
      <Text color="gray.900" fontWeight="600" textAlign="right" minW="0" wordBreak="break-word">
        {value}
      </Text>
    </Flex>
  );
}
