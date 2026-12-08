IF OBJECT_ID('dbo.messages', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.messages (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        conversation_id BIGINT NOT NULL,
        direction NVARCHAR(20) NOT NULL,
        sender_type NVARCHAR(20) NOT NULL,
        body NVARCHAR(MAX) NOT NULL,
        line_message_id NVARCHAR(100) NULL,
        line_event_id NVARCHAR(100) NULL,
        sent_by_user_id NVARCHAR(100) NULL,
        sent_by_user_name NVARCHAR(255) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_messages_created_at DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID('dbo.conversations', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.conversations (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        channel NVARCHAR(30) NOT NULL CONSTRAINT DF_conversations_channel DEFAULT 'LINE',
        line_contact_id BIGINT NOT NULL,
        status NVARCHAR(30) NOT NULL CONSTRAINT DF_conversations_status DEFAULT 'OPEN',
        assigned_user_id NVARCHAR(100) NULL,
        assigned_user_name NVARCHAR(255) NULL,
        assigned_at DATETIME2 NULL,
        last_message_at DATETIME2 NOT NULL CONSTRAINT DF_conversations_last_message_at DEFAULT SYSUTCDATETIME(),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_conversations_created_at DEFAULT SYSUTCDATETIME(),
        closed_at DATETIME2 NULL
    );
END;

IF OBJECT_ID('dbo.line_contacts', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.line_contacts (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        line_user_id NVARCHAR(100) NOT NULL,
        customer_profile_id BIGINT NULL,
        display_name NVARCHAR(255) NULL,
        picture_url NVARCHAR(1000) NULL,
        is_verified BIT NOT NULL CONSTRAINT DF_line_contacts_is_verified DEFAULT 0,
        citizen_id_last4 NVARCHAR(4) NULL,
        phone_last4 NVARCHAR(4) NULL,
        verified_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_line_contacts_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_line_contacts_updated_at DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID('dbo.customer_profiles', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.customer_profiles (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        citizen_id NVARCHAR(13) NOT NULL,
        first_name NVARCHAR(100) NOT NULL,
        last_name NVARCHAR(100) NOT NULL,
        phone_number NVARCHAR(20) NOT NULL,
        email NVARCHAR(255) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_customer_profiles_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_customer_profiles_updated_at DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'customer_profile_id'
      AND object_id = OBJECT_ID('dbo.line_contacts')
)
BEGIN
    ALTER TABLE dbo.line_contacts ADD customer_profile_id BIGINT NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'is_verified'
      AND object_id = OBJECT_ID('dbo.line_contacts')
)
BEGIN
    ALTER TABLE dbo.line_contacts
    ADD is_verified BIT NOT NULL
        CONSTRAINT DF_line_contacts_is_verified DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'citizen_id_last4'
      AND object_id = OBJECT_ID('dbo.line_contacts')
)
BEGIN
    ALTER TABLE dbo.line_contacts ADD citizen_id_last4 NVARCHAR(4) NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'phone_last4'
      AND object_id = OBJECT_ID('dbo.line_contacts')
)
BEGIN
    ALTER TABLE dbo.line_contacts ADD phone_last4 NVARCHAR(4) NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'verified_at'
      AND object_id = OBJECT_ID('dbo.line_contacts')
)
BEGIN
    ALTER TABLE dbo.line_contacts ADD verified_at DATETIME2 NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'assigned_user_id'
      AND object_id = OBJECT_ID('dbo.conversations')
)
BEGIN
    ALTER TABLE dbo.conversations ADD assigned_user_id NVARCHAR(100) NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'assigned_user_name'
      AND object_id = OBJECT_ID('dbo.conversations')
)
BEGIN
    ALTER TABLE dbo.conversations ADD assigned_user_name NVARCHAR(255) NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'assigned_at'
      AND object_id = OBJECT_ID('dbo.conversations')
)
BEGIN
    ALTER TABLE dbo.conversations ADD assigned_at DATETIME2 NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'sent_by_user_id'
      AND object_id = OBJECT_ID('dbo.messages')
)
BEGIN
    ALTER TABLE dbo.messages ADD sent_by_user_id NVARCHAR(100) NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'sent_by_user_name'
      AND object_id = OBJECT_ID('dbo.messages')
)
BEGIN
    ALTER TABLE dbo.messages ADD sent_by_user_name NVARCHAR(255) NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_line_contacts_line_user_id'
      AND object_id = OBJECT_ID('dbo.line_contacts')
)
BEGIN
    CREATE UNIQUE INDEX UQ_line_contacts_line_user_id
    ON dbo.line_contacts(line_user_id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_customer_profiles_citizen_id'
      AND object_id = OBJECT_ID('dbo.customer_profiles')
)
BEGIN
    CREATE UNIQUE INDEX UQ_customer_profiles_citizen_id
    ON dbo.customer_profiles(citizen_id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'idx_customer_profiles_citizen_phone'
      AND object_id = OBJECT_ID('dbo.customer_profiles')
)
BEGIN
    CREATE INDEX idx_customer_profiles_citizen_phone
    ON dbo.customer_profiles(citizen_id, phone_number);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'idx_line_contacts_customer_profile_id'
      AND object_id = OBJECT_ID('dbo.line_contacts')
)
BEGIN
    CREATE INDEX idx_line_contacts_customer_profile_id
    ON dbo.line_contacts(customer_profile_id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_line_contacts_customer_profiles'
)
BEGIN
    ALTER TABLE dbo.line_contacts
    ADD CONSTRAINT FK_line_contacts_customer_profiles
    FOREIGN KEY (customer_profile_id) REFERENCES dbo.customer_profiles(id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_conversations_line_contacts'
)
BEGIN
    ALTER TABLE dbo.conversations
    ADD CONSTRAINT FK_conversations_line_contacts
    FOREIGN KEY (line_contact_id) REFERENCES dbo.line_contacts(id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_messages_conversations'
)
BEGIN
    ALTER TABLE dbo.messages
    ADD CONSTRAINT FK_messages_conversations
    FOREIGN KEY (conversation_id) REFERENCES dbo.conversations(id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'idx_conversations_line_contact_status'
      AND object_id = OBJECT_ID('dbo.conversations')
)
BEGIN
    CREATE INDEX idx_conversations_line_contact_status
    ON dbo.conversations(line_contact_id, status);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'idx_conversations_last_message_at'
      AND object_id = OBJECT_ID('dbo.conversations')
)
BEGIN
    CREATE INDEX idx_conversations_last_message_at
    ON dbo.conversations(last_message_at DESC);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'idx_messages_conversation_created_at'
      AND object_id = OBJECT_ID('dbo.messages')
)
BEGIN
    CREATE INDEX idx_messages_conversation_created_at
    ON dbo.messages(conversation_id, created_at);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_messages_line_message_id'
      AND object_id = OBJECT_ID('dbo.messages')
)
BEGIN
    CREATE UNIQUE INDEX UQ_messages_line_message_id
    ON dbo.messages(line_message_id)
    WHERE line_message_id IS NOT NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_messages_line_event_id'
      AND object_id = OBJECT_ID('dbo.messages')
)
BEGIN
    CREATE UNIQUE INDEX UQ_messages_line_event_id
    ON dbo.messages(line_event_id)
    WHERE line_event_id IS NOT NULL;
END;
