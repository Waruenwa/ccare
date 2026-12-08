"use client";

import { Button, HStack, Textarea } from "@chakra-ui/react";
import { Send } from "lucide-react";
import { useState } from "react";

export default function MessageComposer({ isDisabled, isSending, onSend }) {
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = message.trim();

    if (!trimmed || isSending || isDisabled) {
      return;
    }

    const saved = await onSend(trimmed);
    if (saved !== false) setMessage("");
  }

  return (
    <HStack as="form" onSubmit={handleSubmit} p="3" bg="white" borderTopWidth="1px" borderColor="gray.200" gap="3">
      <Textarea
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        placeholder="พิมพ์ข้อความตอบกลับ"
        minH="44px"
        maxH="120px"
        resize="vertical"
        disabled={isDisabled || isSending}
      />
      <Button
        type="submit"
        colorPalette="green"
        minW="108px"
        size="sm"
        h="44px"
        loading={isSending}
        disabled={isDisabled || !message.trim()}
      >
        <Send size={16} />
        ส่งข้อความ
      </Button>
    </HStack>
  );
}
