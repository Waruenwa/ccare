"use client";

import {
  Alert,
  Badge,
  Box,
  Button,
  Center,
  Flex,
  HStack,
  Input,
  NativeSelect,
  SimpleGrid,
  Table,
  Text,
  VStack,
} from "@chakra-ui/react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Send,
} from "lucide-react";
import { useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import { useAuth } from "@/context/AuthContext";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

const summaryRows = [
  {
    employeeName: "Sutida S.",
    employeeId: "sutida.s",
    normalDays: 17,
    otCount: 5,
    otHours: 12.5,
    saturday: 2,
    sunday: 1,
    leave: 1,
    sick: 0,
    off: 4,
    replacements: 1,
    status: "READY_TO_SEND",
  },
  {
    employeeName: "Narin C.",
    employeeId: "narin.c",
    normalDays: 15,
    otCount: 4,
    otHours: 10,
    saturday: 1,
    sunday: 1,
    leave: 2,
    sick: 1,
    off: 5,
    replacements: 0,
    status: "NOT_SENT",
  },
  {
    employeeName: "Panya F.",
    employeeId: "panya.f",
    normalDays: 18,
    otCount: 3,
    otHours: 7.5,
    saturday: 2,
    sunday: 2,
    leave: 0,
    sick: 0,
    off: 3,
    replacements: 2,
    status: "SENT_TO_HR",
  },
];

const detailRows = [
  { date: "2026-08-03", day: "Mon", type: "NORMAL", start: "08:30", end: "17:30", ot: 0, replacement: "-", note: "-", weekStatus: "APPROVED" },
  { date: "2026-08-04", day: "Tue", type: "OT", start: "08:30", end: "20:00", ot: 2.5, replacement: "-", note: "Outbound campaign support", weekStatus: "APPROVED" },
  { date: "2026-08-08", day: "Sat", type: "WEEKEND", start: "08:30", end: "17:30", ot: 0, replacement: "Covering narin.c", note: "Weekend coverage", weekStatus: "LOCKED" },
  { date: "2026-08-10", day: "Mon", type: "SICK", start: "-", end: "-", ot: 0, replacement: "Covered by panya.f", note: "Medical certificate pending", weekStatus: "APPROVED" },
  { date: "2026-08-15", day: "Sat", type: "WEEKEND", start: "09:00", end: "16:00", ot: 0, replacement: "-", note: "-", weekStatus: "APPROVED" },
];

const statusMeta = {
  NOT_SENT: { label: "Not Sent", color: "gray" },
  READY_TO_SEND: { label: "Ready", color: "blue" },
  SENT_TO_HR: { label: "Sent to HR", color: "green" },
};

function getMonthLabel(month) {
  return new Intl.DateTimeFormat("en-US", { month: "long" }).format(
    new Date(2026, Number(month) - 1, 1)
  );
}

export default function HrReportPage() {
  return (
    <AuthGuard>
      <HrReportContent />
    </AuthGuard>
  );
}

function HrReportContent() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [month, setMonth] = useState("08");
  const [year, setYear] = useState("2026");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedEmployee, setSelectedEmployee] = useState(summaryRows[0]);
  const callCenterRole = getCallCenterRole(user);
  const canAccess = callCenterRole === "head";

  useEffect(() => {
    if (!user) {
      return;
    }

    if (!canAccess) {
      router.replace(getRoleHomePath(user));
    }
  }, [canAccess, router, user]);

  const filteredRows = useMemo(
    () =>
      summaryRows.filter((row) => {
        const matchesEmployee =
          !employeeFilter ||
          `${row.employeeName} ${row.employeeId}`.toLowerCase().includes(employeeFilter.toLowerCase());
        const matchesStatus = statusFilter === "ALL" || row.status === statusFilter;

        return matchesEmployee && matchesStatus;
      }),
    [employeeFilter, statusFilter]
  );

  const totals = useMemo(
    () =>
      filteredRows.reduce(
        (accumulator, row) => ({
          employees: accumulator.employees + 1,
          otHours: accumulator.otHours + row.otHours,
          weekend: accumulator.weekend + row.saturday + row.sunday,
          leaveSick: accumulator.leaveSick + row.leave + row.sick,
        }),
        { employees: 0, otHours: 0, weekend: 0, leaveSick: 0 }
      ),
    [filteredRows]
  );

  if (!canAccess) {
    return (
      <AppShell user={user} onLogout={logout}>
        <Center minH="100vh">
          <VStack gap="3">
            <Text fontSize="lg" fontWeight="700" color="gray.900">
              Access denied
            </Text>
            <Text color="gray.500">HR Report is available to Call Center heads only.</Text>
          </VStack>
        </Center>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} onLogout={logout}>
      <Box p={{ base: "4", lg: "6" }}>
        <VStack align="stretch" gap="5" maxW="1540px" mx="auto">
          <Flex justify="space-between" align={{ base: "stretch", lg: "center" }} gap="4" wrap="wrap">
            <Box>
              <HStack gap="2">
                <FileSpreadsheet size={25} />
                <Text fontSize="2xl" fontWeight="850" color="gray.900">
                  สรุปส่ง HR
                </Text>
                <Badge colorPalette="purple" variant="subtle">Mockup</Badge>
              </HStack>
              <Text color="gray.600" mt="1">
                Monthly OT, weekend shift, leave, and payroll export review
              </Text>
            </Box>
            <HStack gap="2" wrap="wrap">
              <Button size="sm" variant="outline">
                <Download size={16} />
                Export CSV
              </Button>
              <Button size="sm" colorPalette="green">
                <Download size={16} />
                Export Excel
              </Button>
              <Button size="sm" colorPalette="blue">
                <Send size={16} />
                Mark Sent to HR
              </Button>
            </HStack>
          </Flex>

          <Alert.Root status="warning">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Payroll correction required</Alert.Title>
              <Alert.Description>
                One approved schedule was edited after this monthly report was sent. Head should review and re-export.
              </Alert.Description>
            </Alert.Content>
          </Alert.Root>

          <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" px="4" py="3">
            <SimpleGrid columns={{ base: 1, md: 2, xl: 5 }} gap="3">
              <Box>
                <Text fontSize="xs" fontWeight="800" color="gray.500" mb="1">Month</Text>
                <NativeSelect.Root>
                  <NativeSelect.Field value={month} onChange={(event) => setMonth(event.target.value)}>
                    <option value="08">August</option>
                    <option value="09">September</option>
                    <option value="10">October</option>
                  </NativeSelect.Field>
                </NativeSelect.Root>
              </Box>
              <Box>
                <Text fontSize="xs" fontWeight="800" color="gray.500" mb="1">Year</Text>
                <Input value={year} onChange={(event) => setYear(event.target.value)} />
              </Box>
              <Box>
                <Text fontSize="xs" fontWeight="800" color="gray.500" mb="1">Employee</Text>
                <Input placeholder="Employee ID or name" value={employeeFilter} onChange={(event) => setEmployeeFilter(event.target.value)} />
              </Box>
              <Box>
                <Text fontSize="xs" fontWeight="800" color="gray.500" mb="1">Report Status</Text>
                <NativeSelect.Root>
                  <NativeSelect.Field value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option value="ALL">All</option>
                    <option value="NOT_SENT">Not Sent</option>
                    <option value="READY_TO_SEND">Ready to Send</option>
                    <option value="SENT_TO_HR">Sent to HR</option>
                  </NativeSelect.Field>
                </NativeSelect.Root>
              </Box>
              <Flex align="end">
                <Button w="100%" variant="outline">
                  <CalendarDays size={16} />
                  Load Report
                </Button>
              </Flex>
            </SimpleGrid>
          </Box>

          <SimpleGrid columns={{ base: 1, md: 4 }} gap="3">
            <SummaryCard label="Employees" value={totals.employees} />
            <SummaryCard label="Total OT Hours" value={totals.otHours.toFixed(1)} />
            <SummaryCard label="Weekend Shifts" value={totals.weekend} />
            <SummaryCard label="Leave / Sick" value={totals.leaveSick} />
          </SimpleGrid>

          <Flex gap="4" align="start" direction={{ base: "column", "2xl": "row" }}>
            <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" overflowX="auto" flex="1" w="100%">
              <Flex px="4" py="3" borderBottomWidth="1px" justify="space-between" align="center">
                <Box>
                  <Text fontWeight="850" color="gray.900">
                    Monthly Summary: {getMonthLabel(month)} {year}
                  </Text>
                  <Text fontSize="sm" color="gray.600">Only APPROVED and LOCKED schedule weeks are counted.</Text>
                </Box>
                <Badge colorPalette="blue" variant="subtle">READY_TO_SEND</Badge>
              </Flex>
              <Table.Root size="sm" minW="1180px">
                <Table.Header>
                  <Table.Row bg="gray.50">
                    {[
                      "Employee",
                      "Normal",
                      "OT Count",
                      "OT Hours",
                      "Sat",
                      "Sun",
                      "Weekend",
                      "Leave",
                      "Sick",
                      "Off",
                      "Replace",
                      "Status",
                      "Action",
                    ].map((header) => (
                      <Table.ColumnHeader key={header}>{header}</Table.ColumnHeader>
                    ))}
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {filteredRows.map((row) => (
                    <Table.Row key={row.employeeId}>
                      <Table.Cell>
                        <Box>
                          <Text fontWeight="750">{row.employeeName}</Text>
                          <Text fontSize="xs" color="gray.500">{row.employeeId}</Text>
                        </Box>
                      </Table.Cell>
                      <Table.Cell>{row.normalDays}</Table.Cell>
                      <Table.Cell>{row.otCount}</Table.Cell>
                      <Table.Cell>{row.otHours.toFixed(1)}</Table.Cell>
                      <Table.Cell>{row.saturday}</Table.Cell>
                      <Table.Cell>{row.sunday}</Table.Cell>
                      <Table.Cell>{row.saturday + row.sunday}</Table.Cell>
                      <Table.Cell>{row.leave}</Table.Cell>
                      <Table.Cell>{row.sick}</Table.Cell>
                      <Table.Cell>{row.off}</Table.Cell>
                      <Table.Cell>{row.replacements}</Table.Cell>
                      <Table.Cell>
                        <Badge colorPalette={statusMeta[row.status]?.color || "gray"} variant="subtle">
                          {statusMeta[row.status]?.label || row.status}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell>
                        <Button size="xs" variant="outline" onClick={() => setSelectedEmployee(row)}>
                          <Eye size={14} />
                          Detail
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </Box>

            <EmployeeDetail employee={selectedEmployee} month={month} year={year} />
          </Flex>
        </VStack>
      </Box>
    </AppShell>
  );
}

function SummaryCard({ label, value }) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" px="4" py="3">
      <Text fontSize="xs" fontWeight="800" color="gray.500">{label}</Text>
      <Text fontSize="2xl" fontWeight="900" color="gray.900">{value}</Text>
    </Box>
  );
}

function EmployeeDetail({ employee, month, year }) {
  if (!employee) {
    return null;
  }

  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" w={{ base: "100%", "2xl": "430px" }} flexShrink="0">
      <Flex px="4" py="3" borderBottomWidth="1px" justify="space-between" align="start" gap="3">
        <Box>
          <Text fontWeight="850" color="gray.900">{employee.employeeName}</Text>
          <Text fontSize="sm" color="gray.600">{employee.employeeId} / {getMonthLabel(month)} {year}</Text>
        </Box>
        <Badge colorPalette="green" variant="subtle">APPROVED DATA</Badge>
      </Flex>
      <SimpleGrid columns={3} gap="2" px="4" py="3" borderBottomWidth="1px">
        <MiniTotal label="OT" value={`${employee.otHours.toFixed(1)}h`} />
        <MiniTotal label="Weekend" value={employee.saturday + employee.sunday} />
        <MiniTotal label="Leave/Sick" value={employee.leave + employee.sick} />
      </SimpleGrid>
      <Box maxH="520px" overflowY="auto">
        {detailRows.map((row) => (
          <Box key={`${employee.employeeId}-${row.date}`} px="4" py="3" borderBottomWidth="1px" borderColor="gray.100">
            <Flex justify="space-between" gap="3">
              <Box>
                <HStack gap="2">
                  <Text fontWeight="800" fontSize="sm">{row.date}</Text>
                  <Badge colorPalette={row.type === "OT" ? "purple" : row.type === "SICK" ? "red" : row.type === "WEEKEND" ? "teal" : "blue"} variant="subtle">
                    {row.type}
                  </Badge>
                </HStack>
                <Text fontSize="xs" color="gray.500">{row.day} / {row.start}-{row.end}</Text>
              </Box>
              <Text fontSize="sm" fontWeight="800">{row.ot}h</Text>
            </Flex>
            {row.replacement !== "-" ? (
              <HStack mt="2" color="orange.700">
                <AlertTriangle size={14} />
                <Text fontSize="xs">{row.replacement}</Text>
              </HStack>
            ) : null}
            <Flex mt="2" justify="space-between" gap="2">
              <Text fontSize="xs" color="gray.600" lineClamp={1}>{row.note}</Text>
              <HStack fontSize="xs" color="green.700">
                <CheckCircle2 size={13} />
                <Text>{row.weekStatus}</Text>
              </HStack>
            </Flex>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function MiniTotal({ label, value }) {
  return (
    <Box bg="gray.50" borderWidth="1px" borderColor="gray.200" rounded="md" px="3" py="2">
      <Text fontSize="xs" color="gray.500" fontWeight="800">{label}</Text>
      <Text fontWeight="900" color="gray.900">{value}</Text>
    </Box>
  );
}
