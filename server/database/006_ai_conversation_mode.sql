IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'conversation_mode'
      AND object_id = OBJECT_ID('dbo.conversations')
)
BEGIN
    ALTER TABLE dbo.conversations
    ADD conversation_mode NVARCHAR(20) NOT NULL
        CONSTRAINT DF_conversations_conversation_mode DEFAULT 'AI';
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'idx_conversations_mode_queue'
      AND object_id = OBJECT_ID('dbo.conversations')
)
BEGIN
    CREATE INDEX idx_conversations_mode_queue
    ON dbo.conversations(conversation_mode, status, assigned_user_id, last_message_at DESC);
END;
