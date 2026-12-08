"use client";

import {
  Alert,
  Badge,
  Box,
  Button,
  Center,
  Flex,
  Grid,
  HStack,
  Input,
  Separator,
  SimpleGrid,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  IdCard,
  Mail,
  MapPin,
  Phone,
  Search,
  UserRound,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getRoleHomePath, isCallCenterStaff } from "@/lib/roles";

const initialFilters = {
  citizenId: "",
  contractNumber: "",
  firstName: "",
  lastName: "",
  phoneNumber: "",
  vehicleRegistration: "",
};

const riskMeta = {
  HIGH: { label: "สูง", palette: "red" },
  MEDIUM: { label: "กลาง", palette: "orange" },
  LOW: { label: "ต่ำ", palette: "green" },
};

function hasAnyFilter(filters) {
  return Object.values(filters).some((value) => String(value || "").trim());
}

function formatMoney(value) {
  return new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));
}

function formatDateTime(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));
}

export default function SearchPage() {
  return (
    <AuthGuard>
      <SearchContent />
    </AuthGuard>
  );
}

function SearchContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [customers, setCustomers] = useState([]);
  const [selectedContractKey, setSelectedContractKey] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const canAccess = isCallCenterStaff(user);

  const contractResults = useMemo(() => flattenContractResults(customers), [customers]);
  const selectedContractIndex = useMemo(
    () => contractResults.findIndex((result) => result.key === selectedContractKey),
    [contractResults, selectedContractKey]
  );
  const selectedContractResult = useMemo(
    () =>
      contractResults.find((result) => result.key === selectedContractKey) ||
      (contractResults.length === 1 ? contractResults[0] : null),
    [contractResults, selectedContractKey]
  );

  useEffect(() => {
    if (user && !canAccess) {
      router.replace(getRoleHomePath(user));
    }
  }, [canAccess, router, user]);

  if (!canAccess) return null;

  function updateFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function clearSearch() {
    setFilters(initialFilters);
    setCustomers([]);
    setSelectedContractKey("");
    setHasSearched(false);
    setError("");
  }

  async function searchCustomers() {
    setHasSearched(true);
    setError("");

    if (!hasAnyFilter(filters)) {
      setCustomers([]);
      setSelectedContractKey("");
      return;
    }

    setIsLoading(true);

    try {
      const result = await api.customerSearch(filters, {
        onUnauthorized: handleUnauthorized,
      });
      const nextCustomers = result.customers || [];
      const nextContractResults = flattenContractResults(nextCustomers);
      setCustomers(nextCustomers);
      setSelectedContractKey(nextContractResults.length === 1 ? nextContractResults[0].key : "");
    } catch (requestError) {
      setError(requestError.message || "ค้นหาลูกค้าไม่สำเร็จ");
      setCustomers([]);
      setSelectedContractKey("");
    } finally {
      setIsLoading(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter") {
      searchCustomers();
    }
  }

  function goToPreviousContract() {
    if (selectedContractIndex <= 0) {
      return;
    }

    setSelectedContractKey(contractResults[selectedContractIndex - 1].key);
  }

  function goToNextContract() {
    if (selectedContractIndex < 0 || selectedContractIndex >= contractResults.length - 1) {
      return;
    }

    setSelectedContractKey(contractResults[selectedContractIndex + 1].key);
  }

  return (
    <AppShell user={user} onLogout={logout} contentProps={{ bg: "#f5f6fa" }}>
      <Box px={{ base: "4", xl: "5" }} py="7">
        <VStack align="stretch" gap="4">
          <SearchPanel
            filters={filters}
            contractResults={
              contractResults.length > 1 && !selectedContractResult
                ? contractResults
                : []
            }
            isLoading={isLoading}
            onFilterChange={updateFilter}
            onKeyDown={handleKeyDown}
            onClear={clearSearch}
            onSearch={searchCustomers}
            onViewContract={(result) => setSelectedContractKey(result.key)}
          />

          {error ? (
            <Alert.Root status="error" borderRadius="md">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{error}</Alert.Title>
              </Alert.Content>
            </Alert.Root>
          ) : null}

          {isLoading ? (
            <Center minH="520px" bg="white" borderWidth="1px" borderColor="gray.200" rounded="md">
              <HStack color="gray.500">
                <Spinner size="sm" />
                <Text>กำลังค้นหาลูกค้า</Text>
              </HStack>
            </Center>
          ) : !hasSearched ? (
            <EmptyState title="ค้นหาข้อมูลลูกค้าจากด้านบน" />
          ) : contractResults.length === 0 ? (
            <EmptyState title="ไม่พบข้อมูลลูกค้า" />
          ) : !selectedContractResult ? (
            null
          ) : (
            <CustomerResult
              customer={selectedContractResult.customer}
              selectedContract={selectedContractResult.contract}
              contractPosition={selectedContractIndex + 1}
              contractTotal={contractResults.length}
              onPreviousContract={goToPreviousContract}
              onNextContract={goToNextContract}
              onBack={
                contractResults.length > 1
                  ? () => setSelectedContractKey("")
                  : undefined
              }
            />
          )}
        </VStack>
      </Box>
    </AppShell>
  );
}

function SearchPanel({
  filters,
  contractResults,
  isLoading,
  onFilterChange,
  onKeyDown,
  onClear,
  onSearch,
  onViewContract,
}) {
  return (
    <Box bg="white" minH={contractResults.length ? "auto" : "220px"} px={{ base: "3", xl: "4" }} py="4">
      <HStack align="flex-start" gap="3">
        <SimpleGrid columns={{ base: 1, md: 2, xl: 3, "2xl": 6 }} gap="3" flex="1">
          <SearchInput icon={<Search size={18} />} placeholder="บัตรประชาชน" value={filters.citizenId} onChange={(value) => onFilterChange("citizenId", value)} onKeyDown={onKeyDown} />
          <SearchInput icon={<Search size={18} />} placeholder="เลขที่สัญญา" value={filters.contractNumber} onChange={(value) => onFilterChange("contractNumber", value)} onKeyDown={onKeyDown} />
          <SearchInput icon={<Search size={18} />} placeholder="ค้นหาชื่อ" value={filters.firstName} onChange={(value) => onFilterChange("firstName", value)} onKeyDown={onKeyDown} />
          <SearchInput icon={<Search size={18} />} placeholder="ค้นหานามสกุล" value={filters.lastName} onChange={(value) => onFilterChange("lastName", value)} onKeyDown={onKeyDown} />
          <SearchInput icon={<Search size={18} />} placeholder="ค้นหาเบอร์โทรศัพท์" value={filters.phoneNumber} onChange={(value) => onFilterChange("phoneNumber", value)} onKeyDown={onKeyDown} />
          <SearchInput icon={<Search size={18} />} placeholder="ค้นหาทะเบียนรถ" value={filters.vehicleRegistration} onChange={(value) => onFilterChange("vehicleRegistration", value)} onKeyDown={onKeyDown} />
        </SimpleGrid>
        <HStack gap="2" flexShrink="0">
          <Button colorPalette="teal" h="40px" minW="104px" onClick={onSearch} loading={isLoading}>
            <Search size={18} />
            ค้นหา
          </Button>
          <Button variant="outline" h="40px" minW="104px" onClick={onClear}>
            ล้างข้อมูล
          </Button>
        </HStack>
      </HStack>

      {contractResults.length ? (
        <Box mt="4">
          <ContractSelectionTable results={contractResults} onView={onViewContract} />
        </Box>
      ) : null}
    </Box>
  );
}

function SearchInput({ icon, placeholder, value, onChange, onKeyDown }) {
  return (
    <HStack h="40px" px="3" borderWidth="1px" borderColor="gray.200" rounded="md" bg="white">
      <Box color="teal.700" flexShrink="0">
        {icon}
      </Box>
      <Input
        border="0"
        h="38px"
        px="0"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        _focusVisible={{ outline: "none", boxShadow: "none" }}
      />
    </HStack>
  );
}

function flattenContractResults(customers) {
  return customers.flatMap((customer) =>
    (customer.contracts || []).map((contract) => ({
      key: `${customer.id}:${contract.id}`,
      customer,
      contract,
    }))
  );
}

function ContractSelectionTable({ results, onView }) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" overflowX="auto">
      <Box minW="1220px">
        <Grid
          templateColumns="116px 98px 98px 182px 148px 152px 132px 122px 112px 136px 192px 92px"
          bg="teal.800"
          color="white"
          roundedTop="md"
        >
          {[
            "Company",
            "Product",
            "ByFrom",
            "เลขบัตรประชาชน",
            "ชื่อ-สกุล",
            "เลขที่สัญญา",
            "accountid",
            "ประเภท",
            "Collector",
            "ColName",
            "extno",
            "",
          ].map((column) => (
            <Box key={column} px="3" py="2.5">
              <Text fontSize="sm" fontWeight="800">
                {column}
              </Text>
            </Box>
          ))}
        </Grid>

        {results.map((result) => (
          <Grid
            key={result.key}
            w="100%"
            textAlign="left"
            role="button"
            tabIndex={0}
            templateColumns="116px 98px 98px 182px 148px 152px 132px 122px 112px 136px 192px 92px"
            borderBottomWidth="1px"
            borderColor="gray.100"
            alignItems="center"
            cursor="pointer"
            onClick={() => onView(result)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onView(result);
              }
            }}
            _hover={{ bg: "teal.50" }}
            _focusVisible={{ outline: "2px solid", outlineColor: "teal.500", outlineOffset: "-2px" }}
          >
            <TableCell>{result.contract.companyName || result.customer.companyName || "-"}</TableCell>
            <TableCell>{result.contract.productName || "-"}</TableCell>
            <TableCell>KLINE</TableCell>
            <TableCell>{result.customer.citizenId}</TableCell>
            <TableCell>{result.customer.fullName}</TableCell>
            <TableCell>{result.contract.contractNumber}</TableCell>
            <TableCell>{result.customer.customerCode || result.customer.id}</TableCell>
            <Box px="3" py="3">
              <Badge colorPalette="teal" variant="subtle" px="2" py="1">
                <HStack gap="1">
                  <Users size={14} />
                  <Text>ลูกหนี้</Text>
                </HStack>
              </Badge>
            </Box>
            <TableCell>O187</TableCell>
            <TableCell>แผนกเร่งรัด</TableCell>
            <TableCell>5107:02-821-1055</TableCell>
            <Box px="3" py="2">
              <Button
                aria-label="View contract"
                size="sm"
                w="68px"
                h="40px"
                px="2"
                colorPalette="teal"
                variant="subtle"
                onClick={(event) => {
                  event.stopPropagation();
                  onView(result);
                }}
              >
                <Eye size={18} />
                View
              </Button>
            </Box>
          </Grid>
        ))}
      </Box>
    </Box>
  );
}

function TableCell({ children }) {
  return (
    <Box px="3" py="3" minW="0">
      <Text fontSize="sm" color="gray.800" truncate>
        {children}
      </Text>
    </Box>
  );
}

function EmptyState({ title }) {
  return (
    <Center minH="520px" bg="white" borderWidth="1px" borderColor="gray.200" rounded="md">
      <VStack gap="2" color="gray.500">
        <Search size={42} />
        <Text fontWeight="800" color="gray.800">
          {title}
        </Text>
      </VStack>
    </Center>
  );
}

function CustomerResult({
  customer,
  selectedContract,
  contractPosition,
  contractTotal,
  onPreviousContract,
  onNextContract,
  onBack,
}) {
  const contractSummary = getSelectedContractSummary(selectedContract);
  const risk = riskMeta[contractSummary.riskLevel] || riskMeta.LOW;
  const contractGuarantors = filterByContract(customer.guarantors, selectedContract.id);
  const contractPayments = filterByContract(customer.payments, selectedContract.id);
  const contractContactLogs = filterByContract(customer.contactLogs, selectedContract.id);

  return (
    <VStack align="stretch" gap="3">
      <HStack gap="2" fontSize="sm" color="gray.600">
        <Text>หน้าหลัก</Text>
        <Text>›</Text>
        <Text>ข้อมูลลูกค้า</Text>
        <Text>›</Text>
        <Text fontWeight="800" color="gray.900">
          {customer.customerCode || customer.id}
        </Text>
      </HStack>

      <Grid templateColumns={{ base: "1fr", xl: "350px minmax(0, 1fr)" }} gap="5" alignItems="start">
        <ProfilePanel customer={customer} />

        <VStack align="stretch" gap="3">
          {Number(contractSummary.maxDaysPastDue || 0) > 0 ? (
            <Alert.Root status="error" borderRadius="sm" bg="red.50" borderWidth="1px" borderColor="red.100">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title fontSize="sm">
                  ค้างชำระ: {contractSummary.maxDaysPastDue} วัน | ระดับความเสี่ยง: {risk.label} | ห้ามติดต่อลูกค้าหลัง 20:00 น.
                </Alert.Title>
              </Alert.Content>
            </Alert.Root>
          ) : null}

          <Section title="1. สัญญา (Contract Summary)" icon={<FileText size={17} />}>
            <ContractSwitcher
              contractNumber={selectedContract.contractNumber}
              position={contractPosition}
              total={contractTotal}
              onPrevious={onPreviousContract}
              onNext={onNextContract}
              onBack={onBack}
            />
            <SimpleGrid columns={{ base: 1, md: 2, "2xl": 4 }} gap="3">
              <MetricCard label="เลขที่สัญญา" value={selectedContract.contractNumber} subLabel="contract" palette="blue" />
              <MetricCard label="สถานะ" value={getStatusLabel(selectedContract.status)} subLabel="status" palette="green" />
              <MetricCard label="ค้างชำระ" value={Number(selectedContract.overdueAmount || 0) > 0 ? "1" : "0"} subLabel="สัญญา" palette="red" />
              <MetricCard label="ยอดค้างชำระ" value={formatMoney(selectedContract.overdueAmount)} subLabel="บาท" palette="orange" />
            </SimpleGrid>
            <DataGrid
              columns={["เลขที่สัญญา", "ผลิตภัณฑ์", "วันที่ทำสัญญา", "งวดชำระ", "ยอดคงเหลือ", "สถานะ"]}
              rows={[
                [
                  selectedContract.contractNumber,
                  selectedContract.productName || "-",
                  formatDate(selectedContract.startDate),
                  `${selectedContract.installmentCurrent || "-"} / ${selectedContract.installmentTotal || "-"}`,
                  formatMoney(selectedContract.outstandingBalance),
                  <StatusBadge key={selectedContract.id} status={selectedContract.status} />,
                ],
              ]}
            />
          </Section>

          <Section title="2. คนค้ำ (Guarantors)" icon={<Users size={17} />}>
            <SimpleGrid columns={{ base: 1, lg: 2 }} gap="3">
              {contractGuarantors.map((guarantor) => (
                <GuarantorCard key={guarantor.id} guarantor={guarantor} />
              ))}
            </SimpleGrid>
          </Section>

          <Section title="3. ประวัติการชำระเงิน (Payment History)" icon={<CalendarDays size={17} />}>
            <DataGrid
              columns={["วันที่ชำระ", "จำนวนเงิน", "ช่องทางชำระ", "เลขที่ใบเสร็จ", "สถานะ", "ยอดคงเหลือหลังชำระ"]}
              rows={contractPayments.map((payment) => [
                formatDate(payment.paymentDate),
                formatMoney(payment.amount),
                payment.channel || "-",
                payment.receiptNumber || "-",
                <StatusBadge key={payment.id} status={payment.status} />,
                formatMoney(payment.remainingBalance),
              ])}
            />
          </Section>

          <Section title="4. ประวัติการติดต่อ (Contact History)" icon={<Phone size={17} />}>
            <DataGrid
              columns={["วันที่ / เวลา", "ผู้ติดต่อ", "ช่องทาง", "ผลการติดต่อ", "รายละเอียด"]}
              rows={contractContactLogs.map((contactLog) => [
                formatDateTime(contactLog.contactedAt),
                contactLog.contactedBy || "-",
                contactLog.channel || "-",
                <StatusBadge key={contactLog.id} status={contactLog.result} />,
                contactLog.detail || "-",
              ])}
            />
          </Section>
        </VStack>
      </Grid>
    </VStack>
  );
}

function filterByContract(items = [], contractId) {
  const matched = items.filter((item) => item.contractId === contractId);
  return matched.length ? matched : items;
}

function getSelectedContractSummary(contract) {
  return {
    maxDaysPastDue: Number(contract?.daysPastDue || 0),
    riskLevel: contract?.riskLevel || "LOW",
  };
}

function getStatusLabel(status) {
  const normalized = String(status || "").toUpperCase();
  return {
    ACTIVE: "ปกติ",
    OVERDUE: "ค้างชำระ",
  }[normalized] || status || "-";
}

function ContractSwitcher({
  contractNumber,
  position,
  total,
  onPrevious,
  onNext,
  onBack,
}) {
  const canMove = total > 1;
  const canGoPrevious = canMove && position > 1;
  const canGoNext = canMove && position < total;

  return (
    <Flex
      align={{ base: "stretch", lg: "center" }}
      justify="space-between"
      gap="3"
      direction={{ base: "column", lg: "row" }}
    >
      <HStack gap="2" minW="0">
        <Button
          aria-label="Previous contract"
          size="sm"
          w="36px"
          h="36px"
          px="0"
          variant="outline"
          disabled={!canGoPrevious}
          onClick={onPrevious}
        >
          <ChevronLeft size={18} />
        </Button>
        <Box
          minW={{ base: "0", md: "260px" }}
          px="3"
          py="2"
          borderWidth="1px"
          borderColor="blue.100"
          rounded="md"
          bg="blue.50"
        >
          <Text fontSize="xs" fontWeight="800" color="blue.700">
            เลขที่สัญญา
          </Text>
          <Text fontSize="lg" fontWeight="900" color="blue.800" truncate>
            {contractNumber}
          </Text>
        </Box>
        <Button
          aria-label="Next contract"
          size="sm"
          w="36px"
          h="36px"
          px="0"
          variant="outline"
          disabled={!canGoNext}
          onClick={onNext}
        >
          <ChevronRight size={18} />
        </Button>
        <Badge colorPalette="blue" variant="subtle" px="2.5" py="1">
          {position || 1} / {total || 1}
        </Badge>
      </HStack>

      {onBack ? (
        <Button size="sm" variant="outline" onClick={onBack}>
          กลับไปเลือกสัญญา
        </Button>
      ) : null}
    </Flex>
  );
}

function ProfilePanel({ customer }) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" p="4">
      <VStack align="stretch" gap="4">
        <Center>
          <Center w="112px" h="112px" rounded="full" bg="gray.200" color="gray.500">
            <UserRound size={64} />
          </Center>
        </Center>
        <Box textAlign="center">
          <Text fontSize="xl" fontWeight="900" color="gray.900">
            {customer.fullName}
          </Text>
          <Text fontSize="sm" color="gray.600">
            รหัสลูกค้า: {customer.customerCode || customer.id}
          </Text>
          <Badge mt="2" colorPalette="green" variant="subtle">
            {customer.status || "ACTIVE"}
          </Badge>
        </Box>
        <Separator />
        <VStack align="stretch" gap="3">
          <InfoRow icon={<UserRound size={16} />} label="อายุ" value={customer.age ? `${customer.age} ปี` : "-"} />
          <InfoRow icon={<Phone size={16} />} label="เบอร์โทร" value={customer.phoneNumber} />
          <InfoRow icon={<Mail size={16} />} label="อีเมล" value={customer.email} />
          <InfoRow icon={<MapPin size={16} />} label="ที่อยู่" value={customer.address} />
          <InfoRow icon={<Building2 size={16} />} label="อาชีพ" value={customer.occupation || customer.companyName} />
          <InfoRow icon={<IdCard size={16} />} label="เลขบัตรประชาชน" value={customer.citizenId} />
        </VStack>
      </VStack>
    </Box>
  );
}

function Section({ title, icon, children }) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" p="3">
      <VStack align="stretch" gap="3">
        <HStack gap="2" color="gray.900">
          <Box color="blue.700">{icon}</Box>
          <Text fontWeight="900" fontSize="sm">
            {title}
          </Text>
        </HStack>
        {children}
      </VStack>
    </Box>
  );
}

function MetricCard({ label, value, subLabel, palette }) {
  return (
    <Box bg={`${palette}.50`} borderWidth="1px" borderColor={`${palette}.100`} rounded="sm" p="3" textAlign="center">
      <Text fontSize="sm" fontWeight="800" color="gray.700">
        {label}
      </Text>
      <Text fontSize="2xl" fontWeight="900" color={`${palette}.700`}>
        {value}
      </Text>
      <Text fontSize="xs" color="gray.600">
        {subLabel}
      </Text>
    </Box>
  );
}

function DataGrid({ columns, rows }) {
  return (
    <Box borderWidth="1px" borderColor="gray.200" rounded="sm" overflowX="auto">
      <Box minW="760px">
        <SimpleGrid columns={columns.length} bg="gray.50" borderBottomWidth="1px">
          {columns.map((column) => (
            <Box key={column} px="3" py="2">
              <Text fontSize="xs" fontWeight="900" color="gray.600">
                {column}
              </Text>
            </Box>
          ))}
        </SimpleGrid>
        {rows.length ? (
          rows.map((row, rowIndex) => (
            <SimpleGrid key={rowIndex} columns={columns.length} borderBottomWidth={rowIndex === rows.length - 1 ? "0" : "1px"}>
              {row.map((cell, cellIndex) => (
                <Box key={cellIndex} px="3" py="2" minW="0">
                  {typeof cell === "string" || typeof cell === "number" ? (
                    <Text fontSize="sm" color="gray.800" truncate>
                      {cell}
                    </Text>
                  ) : (
                    cell
                  )}
                </Box>
              ))}
            </SimpleGrid>
          ))
        ) : (
          <Box px="3" py="8" textAlign="center">
            <Text color="gray.500">ไม่มีข้อมูล</Text>
          </Box>
        )}
      </Box>
    </Box>
  );
}

function GuarantorCard({ guarantor }) {
  return (
    <Box borderWidth="1px" borderColor="gray.200" rounded="md" p="3">
      <HStack gap="3" align="flex-start">
        <Center w="48px" h="48px" rounded="full" bg="gray.200" color="gray.500" flexShrink="0">
          <UserRound size={28} />
        </Center>
        <Box minW="0" flex="1">
          <HStack justify="space-between" gap="2">
            <Text fontWeight="900" color="gray.900" truncate>
              {guarantor.fullName}
            </Text>
            <Badge colorPalette="green" variant="subtle">
              {guarantor.relationship || "ผู้ค้ำ"}
            </Badge>
          </HStack>
          <SimpleGrid columns={{ base: 1, md: 2 }} gap="1" mt="2">
            <Text fontSize="sm">อายุ {guarantor.age || "-"} ปี</Text>
            <Text fontSize="sm">อาชีพ {guarantor.companyName || "-"}</Text>
            <Text fontSize="sm">เบอร์โทร {guarantor.phoneNumber || "-"}</Text>
            <Text fontSize="sm">เลขบัตร {guarantor.citizenId || "-"}</Text>
          </SimpleGrid>
          <Text mt="1" fontSize="sm" color="gray.600" truncate>
            ที่อยู่ {guarantor.address || "-"}
          </Text>
        </Box>
      </HStack>
    </Box>
  );
}

function StatusBadge({ status }) {
  const normalized = String(status || "").toUpperCase();
  const palette =
    normalized === "PAID" || normalized === "ACTIVE" || normalized === "SPOKE" || normalized === "PROMISED"
      ? "green"
      : normalized === "OVERDUE" || normalized === "NO_ANSWER"
        ? "red"
        : normalized === "SENT"
          ? "blue"
          : "gray";

  const labelMap = {
    ACTIVE: "ปกติ",
    OVERDUE: "ค้างชำระ",
    PAID: "ชำระแล้ว",
    PROMISED: "พูดคุยแล้ว",
    SPOKE: "พูดคุยแล้ว",
    SENT: "ส่งสำเร็จ",
    NO_ANSWER: "ไม่รับสาย",
  };

  return (
    <Badge colorPalette={palette} variant="subtle">
      {labelMap[normalized] || status || "-"}
    </Badge>
  );
}

function InfoRow({ icon, label, value }) {
  return (
    <HStack align="flex-start" gap="3">
      <Box color="gray.500" mt="0.5">
        {icon}
      </Box>
      <Box minW="0">
        <Text fontSize="xs" color="gray.500">
          {label}
        </Text>
        <Text fontSize="sm" fontWeight="800" color="gray.900">
          {value || "-"}
        </Text>
      </Box>
    </HStack>
  );
}
