"use client";

import { useState } from "react";
import { Avatar, Badge, Box, Flex, HStack, Text, VStack } from "@chakra-ui/react";
import { Building2, Contact, Copy, FileText, IdCard, Mail, MapPin, Phone } from "lucide-react";

const PROFILE_TABS = [
  { id: "contracts", label: "Contracts" },
  { id: "guarantors", label: "Guarantors" },
  { id: "details", label: "Details" },
];

function valueOrDash(value) {
  return value || "-";
}

function contractBadgeLabel(count) {
  return `${count} Contract${count === 1 ? "" : "s"}`;
}

function buildCustomerAccounts({ contracts, customerIds, fallbackCompanyName }) {
  if (contracts.length > 0) {
    return contracts
      .map((contract, index) => ({
        key: contract.id || `${contract.contractNumber}-${index}`,
        customerId: contract.contractNumber,
        companyName: contract.companyName || fallbackCompanyName || "-",
      }))
      .filter((account) => account.customerId);
  }

  return customerIds.map((customerId, index) => ({
    key: `${customerId}-${index}`,
    customerId,
    companyName: fallbackCompanyName || "-",
  }));
}

function getContractType(contract) {
  return (
    contract.productName ||
    contract.product ||
    contract.contractType ||
    contract.productType ||
    contract.type ||
    ""
  );
}

export default function CustomerProfilePanel({ conversation }) {
  const [activeTab, setActiveTab] = useState("contracts");
  const [showAllAccounts, setShowAllAccounts] = useState(false);
  const [copiedCustomerId, setCopiedCustomerId] = useState("");
  const customer = conversation?.customer;
  const profile = customer?.profile;
  const contracts = profile?.contracts || [];
  const guarantors = profile?.guarantors || [];
  const customerIds =
    profile?.customerIds?.length > 0
      ? profile.customerIds
      : contracts.map((contract) => contract.contractNumber).filter(Boolean);
  const displayName =
    profile?.fullName || customer?.lineDisplayName || conversation?.displayName || "LINE User";
  const companyName =
    profile?.companyName || contracts.find((contract) => contract.companyName)?.companyName || "";
  const citizenId =
    profile?.citizenId || (customer?.citizenIdLast4 ? `Ending ${customer.citizenIdLast4}` : "");
  const customerAccounts = buildCustomerAccounts({
    contracts,
    customerIds,
    fallbackCompanyName: companyName,
  });
  const visibleCustomerAccounts = showAllAccounts ? customerAccounts : customerAccounts.slice(0, 3);
  const contractCount = profile?.contractCount ?? contracts.length;

  function copyCustomerId(customerId) {
    if (!customerId || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }

    navigator.clipboard.writeText(customerId).then(() => {
      setCopiedCustomerId(customerId);
      window.setTimeout(() => {
        setCopiedCustomerId((currentValue) => (currentValue === customerId ? "" : currentValue));
      }, 1200);
    });
  }

  return (
    <Box
      w="320px"
      minW="320px"
      maxW="320px"
      h="100%"
      bg="white"
      borderLeftWidth="1px"
      borderColor="gray.200"
      overflowY="auto"
      flexShrink="0"
    >
      <Flex align="center" px="4" h="64px" borderBottomWidth="1px" borderColor="gray.200">
        <HStack gap="2">
          <Contact size={17} />
          <Text fontSize="sm" fontWeight="700" color="gray.900">
            Customer Profile
          </Text>
        </HStack>
      </Flex>

      <VStack align="stretch" gap="4" px="4" py="4">
        <VStack gap="2.5">
          <Avatar.Root boxSize="56px">
            <Avatar.Image src={customer?.pictureUrl || undefined} />
            <Avatar.Fallback name={displayName} />
          </Avatar.Root>
          <Box textAlign="center" maxW="100%">
            <Text fontSize="lg" fontWeight="800" color="gray.900" lineHeight="1.25" truncate>
              {displayName}
            </Text>
          </Box>
          <HStack gap="1.5" wrap="wrap" justify="center">
            <Badge size="sm" colorPalette={customer?.isVerified ? "green" : "gray"} variant="subtle">
              {customer?.isVerified ? "Registered Customer" : "LINE Contact"}
            </Badge>
            <Badge size="sm" colorPalette={contractCount > 1 ? "blue" : "gray"} variant="surface">
              {contractBadgeLabel(contractCount)}
            </Badge>
          </HStack>
        </VStack>

        <CustomerAccountsSection
          accounts={customerAccounts}
          visibleAccounts={visibleCustomerAccounts}
          copiedCustomerId={copiedCustomerId}
          showAllAccounts={showAllAccounts}
          onCopyCustomerId={copyCustomerId}
          onToggleShowAll={() => setShowAllAccounts((currentValue) => !currentValue)}
        />

        <ProfileSection title="QUICK CONTACT">
          <InfoRow icon={<Phone size={16} />} label="Phone" value={profile?.phoneNumber || customer?.phoneLast4} />
          <InfoRow icon={<Mail size={16} />} label="Email" value={profile?.email} />
          <InfoRow icon={<MapPin size={16} />} label="Address" value={profile?.address} multiline />
        </ProfileSection>

        <VStack align="stretch" gap="3">
          <ProfileTabs activeTab={activeTab} onChange={setActiveTab} />
          {activeTab === "contracts" ? <ContractsTab contracts={contracts} /> : null}
          {activeTab === "guarantors" ? <GuarantorsTab guarantors={guarantors} /> : null}
          {activeTab === "details" ? (
            <DetailsTab citizenId={citizenId} companyName={companyName} />
          ) : null}
        </VStack>
      </VStack>
    </Box>
  );
}

function CustomerAccountsSection({
  accounts,
  visibleAccounts,
  copiedCustomerId,
  showAllAccounts,
  onCopyCustomerId,
  onToggleShowAll,
}) {
  return (
    <ProfileSection
      title="CUSTOMER ACCOUNTS"
      action={
        accounts.length > 3 ? (
          <Box
            as="button"
            type="button"
            fontSize="xs"
            fontWeight="700"
            color="blue.700"
            onClick={onToggleShowAll}
            _hover={{ color: "blue.900" }}
          >
            {showAllAccounts ? "Show less" : "View all"}
          </Box>
        ) : null
      }
    >
      {accounts.length > 0 ? (
        <Box borderWidth="1px" borderColor="gray.200" rounded="md" overflow="hidden" bg="white">
          {visibleAccounts.map((account, index) => (
            <HStack
              key={account.key}
              justify="space-between"
              gap="2"
              px="2.5"
              py="2"
              borderBottomWidth={index === visibleAccounts.length - 1 ? "0" : "1px"}
              borderColor="gray.100"
            >
              <Box
                as="button"
                type="button"
                minW="0"
                onClick={() => onCopyCustomerId(account.customerId)}
                aria-label={`Copy customer ID ${account.customerId}`}
              >
                <HStack gap="1.5" minW="0">
                  <Text
                    fontSize="sm"
                    fontWeight="750"
                    color="blue.800"
                    lineHeight="1.2"
                    overflowWrap="anywhere"
                  >
                    {account.customerId}
                  </Text>
                  <Box color={copiedCustomerId === account.customerId ? "green.600" : "gray.400"} flexShrink="0">
                    <Copy size={13} />
                  </Box>
                </HStack>
              </Box>
              <Badge
                size="sm"
                colorPalette={account.companyName === "-" ? "gray" : "blue"}
                variant="surface"
                flexShrink="0"
                maxW="92px"
                whiteSpace="normal"
                overflowWrap="anywhere"
              >
                {account.companyName}
              </Badge>
            </HStack>
          ))}
        </Box>
      ) : (
        <EmptyState>No customer account information</EmptyState>
      )}
    </ProfileSection>
  );
}

function ProfileSection({ title, action, children }) {
  return (
    <VStack align="stretch" gap="2.5">
      <HStack justify="space-between" align="center">
        <Text fontSize="xs" fontWeight="700" color="gray.500">
          {title}
        </Text>
        {action}
      </HStack>
      {children}
    </VStack>
  );
}

function ProfileTabs({ activeTab, onChange }) {
  return (
    <HStack
      gap="1"
      bg="gray.100"
      borderWidth="1px"
      borderColor="gray.200"
      rounded="md"
      p="1"
      role="tablist"
    >
      {PROFILE_TABS.map((tab) => {
        const isActive = activeTab === tab.id;

        return (
          <Box
            key={tab.id}
            as="button"
            type="button"
            role="tab"
            aria-selected={isActive}
            flex="1"
            minH="28px"
            rounded="sm"
            bg={isActive ? "white" : "transparent"}
            color={isActive ? "gray.900" : "gray.600"}
            fontSize="xs"
            fontWeight="750"
            boxShadow={isActive ? "xs" : "none"}
            onClick={() => onChange(tab.id)}
            _hover={{ color: "gray.900" }}
          >
            {tab.label}
          </Box>
        );
      })}
    </HStack>
  );
}

function ContractsTab({ contracts }) {
  if (contracts.length === 0) {
    return <EmptyState>No contract information</EmptyState>;
  }

  return (
    <VStack align="stretch" gap="2.5" role="tabpanel">
      {contracts.map((contract, index) => (
        <ContractItem key={contract.id || `${contract.contractNumber}-${index}`} contract={contract} />
      ))}
    </VStack>
  );
}

function ContractItem({ contract }) {
  const contractType = getContractType(contract);

  return (
    <Box borderWidth="1px" borderColor="gray.200" rounded="md" px="3" py="2.5" bg="white">
      <VStack align="stretch" gap="2">
        <HStack justify="space-between" align="start" gap="2">
          <CompactDetail label="Contract number" value={contract.contractNumber} icon={<FileText size={14} />} />
          {contract.status ? (
            <Badge size="sm" colorPalette="green" variant="subtle" flexShrink="0">
              {contract.status}
            </Badge>
          ) : null}
        </HStack>
        <CompactDetail label="Company" value={contract.companyName} icon={<Building2 size={14} />} />
        {contractType ? (
          <CompactDetail label="Product / Type" value={contractType} icon={<FileText size={14} />} />
        ) : null}
      </VStack>
    </Box>
  );
}

function GuarantorsTab({ guarantors }) {
  if (guarantors.length === 0) {
    return <EmptyState>No guarantor information</EmptyState>;
  }

  return (
    <VStack align="stretch" gap="2.5" role="tabpanel">
      {guarantors.map((guarantor) => (
        <GuarantorCard key={guarantor.id || guarantor.fullName} guarantor={guarantor} />
      ))}
    </VStack>
  );
}

function DetailsTab({ citizenId, companyName }) {
  return (
    <VStack align="stretch" gap="3" role="tabpanel">
      <InfoRow icon={<IdCard size={16} />} label="Citizen ID" value={citizenId} />
      <InfoRow icon={<Building2 size={16} />} label="Primary Company" value={companyName} />
    </VStack>
  );
}

function InfoRow({ icon, label, value, multiline = false }) {
  return (
    <HStack align="start" gap="2.5">
      <Flex
        align="center"
        justify="center"
        boxSize="26px"
        rounded="md"
        bg="blue.50"
        color="blue.700"
        flexShrink="0"
      >
        {icon}
      </Flex>
      <Box minW="0" flex="1">
        <Text fontSize="xs" color="gray.500">
          {label}
        </Text>
        <Text
          fontSize="sm"
          fontWeight="650"
          color="gray.900"
          lineHeight="1.35"
          whiteSpace={multiline ? "pre-wrap" : "normal"}
          wordBreak="break-word"
          overflowWrap="anywhere"
        >
          {valueOrDash(value)}
        </Text>
      </Box>
    </HStack>
  );
}

function GuarantorCard({ guarantor }) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" px="3" py="3">
      <VStack align="stretch" gap="3">
        <Box minW="0">
          <Text fontSize="sm" fontWeight="800" color="gray.900" lineHeight="1.3" overflowWrap="anywhere">
            {guarantor.fullName || "-"}
          </Text>
          <HStack gap="1.5" mt="2" wrap="wrap">
            {guarantor.relationship ? (
              <Badge size="sm" colorPalette="gray" variant="surface">
                {guarantor.relationship}
              </Badge>
            ) : null}
            {guarantor.age ? (
              <Badge size="sm" colorPalette="gray" variant="surface">
                {guarantor.age} years old
              </Badge>
            ) : null}
          </HStack>
        </Box>

        <CompactDetail label="Phone" value={guarantor.phoneNumber} icon={<Phone size={14} />} />
        <CompactDetail label="Address" value={guarantor.address} icon={<MapPin size={14} />} multiline />
      </VStack>
    </Box>
  );
}

function CompactDetail({ icon, label, value, multiline = false }) {
  return (
    <HStack align="start" gap="2">
      <Box color="blue.700" flexShrink="0" pt="0.5">
        {icon}
      </Box>
      <Box minW="0" flex="1">
        <Text fontSize="xs" color="gray.500">
          {label}
        </Text>
        <Text
          fontSize="sm"
          fontWeight="650"
          color="gray.900"
          lineHeight="1.35"
          whiteSpace={multiline ? "pre-wrap" : "normal"}
          wordBreak="break-word"
          overflowWrap="anywhere"
        >
          {valueOrDash(value)}
        </Text>
      </Box>
    </HStack>
  );
}

function EmptyState({ children }) {
  return (
    <Box bg="gray.50" borderWidth="1px" borderColor="gray.200" rounded="md" px="3" py="2.5">
      <Text fontSize="sm" color="gray.500">
        {children}
      </Text>
    </Box>
  );
}
