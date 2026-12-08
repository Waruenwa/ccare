IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'company_name'
      AND object_id = OBJECT_ID('dbo.customer_profiles')
)
BEGIN
    ALTER TABLE dbo.customer_profiles ADD company_name NVARCHAR(255) NULL;
END;

IF OBJECT_ID('dbo.customer_contracts', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.customer_contracts (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        customer_profile_id BIGINT NOT NULL,
        contract_number NVARCHAR(100) NOT NULL,
        company_name NVARCHAR(255) NULL,
        status NVARCHAR(50) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_customer_contracts_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_customer_contracts_updated_at DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID('dbo.customer_guarantors', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.customer_guarantors (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        customer_profile_id BIGINT NOT NULL,
        contract_id BIGINT NULL,
        full_name NVARCHAR(255) NOT NULL,
        citizen_id NVARCHAR(13) NULL,
        phone_number NVARCHAR(20) NULL,
        relationship NVARCHAR(100) NULL,
        company_name NVARCHAR(255) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_customer_guarantors_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_customer_guarantors_updated_at DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_customer_contracts_profile_contract'
      AND object_id = OBJECT_ID('dbo.customer_contracts')
)
BEGIN
    CREATE UNIQUE INDEX UQ_customer_contracts_profile_contract
    ON dbo.customer_contracts(customer_profile_id, contract_number);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'idx_customer_contracts_customer_profile_id'
      AND object_id = OBJECT_ID('dbo.customer_contracts')
)
BEGIN
    CREATE INDEX idx_customer_contracts_customer_profile_id
    ON dbo.customer_contracts(customer_profile_id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'idx_customer_guarantors_customer_profile_id'
      AND object_id = OBJECT_ID('dbo.customer_guarantors')
)
BEGIN
    CREATE INDEX idx_customer_guarantors_customer_profile_id
    ON dbo.customer_guarantors(customer_profile_id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'idx_customer_guarantors_contract_id'
      AND object_id = OBJECT_ID('dbo.customer_guarantors')
)
BEGIN
    CREATE INDEX idx_customer_guarantors_contract_id
    ON dbo.customer_guarantors(contract_id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_customer_contracts_customer_profiles'
)
BEGIN
    ALTER TABLE dbo.customer_contracts
    ADD CONSTRAINT FK_customer_contracts_customer_profiles
    FOREIGN KEY (customer_profile_id) REFERENCES dbo.customer_profiles(id)
    ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_customer_guarantors_customer_profiles'
)
BEGIN
    ALTER TABLE dbo.customer_guarantors
    ADD CONSTRAINT FK_customer_guarantors_customer_profiles
    FOREIGN KEY (customer_profile_id) REFERENCES dbo.customer_profiles(id)
    ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_customer_guarantors_customer_contracts'
)
BEGIN
    ALTER TABLE dbo.customer_guarantors
    ADD CONSTRAINT FK_customer_guarantors_customer_contracts
    FOREIGN KEY (contract_id) REFERENCES dbo.customer_contracts(id);
END;
