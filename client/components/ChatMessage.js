"use client";

import { Box, HStack, Text, VStack } from "@chakra-ui/react";

function formatTime(value) {
  if (!value) {
    return "";
  }

  return new Intl.DateTimeFormat("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function ChatMessage({ message }) {
  const isOutbound = message.direction === "OUTBOUND";

  return (
    <HStack justify={isOutbound ? "flex-end" : "flex-start"} align="flex-end">
      <VStack align={isOutbound ? "flex-end" : "flex-start"} gap="1" maxW="68%">
        <Box
          px="4"
          py="3"
          bg={isOutbound ? "green.600" : "white"}
          color={isOutbound ? "white" : "gray.900"}
          borderWidth={isOutbound ? "0" : "1px"}
          borderColor="gray.200"
          rounded="lg"
          boxShadow={isOutbound ? "sm" : "none"}
        >
          <Text whiteSpace="pre-wrap">{message.body}</Text>
          {(message.attachments || []).map((file, index) => file.url ? (
            <Box mt="2" key={index}>
              <a href={file.url} target="_blank" rel="noopener noreferrer">
                {/\.(jpe?g|png)$/i.test(file.storageKey || file.filename || '')
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={file.url} alt={file.filename || 'รูปภาพ'} loading="lazy" style={{ maxWidth: '100%', maxHeight: 260 }} />
                  : <Text textDecoration="underline">📎 {file.filename || 'ไฟล์แนบ'}</Text>}
              </a>
            </Box>
          ) : null)}
        </Box>
        <Text fontSize="xs" color="gray.500">
          {message.sentByUserName ? `${message.sentByUserName} · ` : ""}
          {formatTime(message.createdAt)}
          {message.deliveryStatus && message.deliveryStatus !== 'SENT' ? ` · ${message.deliveryStatus === 'FAILED' ? 'ส่งไม่สำเร็จ' : 'รอส่ง'}` : ''}
        </Text>
      </VStack>
    </HStack>
  );
}
