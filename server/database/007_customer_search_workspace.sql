IF COL_LENGTH('dbo.customer_profiles', 'customer_code') IS NULL
BEGIN
  ALTER TABLE dbo.customer_profiles ADD customer_code NVARCHAR(50) NULL;
END;

IF COL_LENGTH('dbo.customer_profiles', 'age') IS NULL
BEGIN
  ALTER TABLE dbo.customer_profiles ADD age INT NULL;
END;

IF COL_LENGTH('dbo.customer_profiles', 'occupation') IS NULL
BEGIN
  ALTER TABLE dbo.customer_profiles ADD occupation NVARCHAR(255) NULL;
END;

IF COL_LENGTH('dbo.customer_profiles', 'status') IS NULL
BEGIN
  ALTER TABLE dbo.customer_profiles
  ADD status NVARCHAR(30) NOT NULL
      CONSTRAINT DF_customer_profiles_status DEFAULT 'ACTIVE';
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'UQ_customer_profiles_customer_code'
    AND object_id = OBJECT_ID('dbo.customer_profiles')
)
BEGIN
  CREATE UNIQUE INDEX UQ_customer_profiles_customer_code
  ON dbo.customer_profiles(customer_code)
  WHERE customer_code IS NOT NULL;
END;

IF COL_LENGTH('dbo.customer_contracts', 'product_name') IS NULL
BEGIN
  ALTER TABLE dbo.customer_contracts ADD product_name NVARCHAR(255) NULL;
END;

IF COL_LENGTH('dbo.customer_contracts', 'start_date') IS NULL
BEGIN
  ALTER TABLE dbo.customer_contracts ADD start_date DATE NULL;
END;

IF COL_LENGTH('dbo.customer_contracts', 'installment_current') IS NULL
BEGIN
  ALTER TABLE dbo.customer_contracts ADD installment_current INT NULL;
END;

IF COL_LENGTH('dbo.customer_contracts', 'installment_total') IS NULL
BEGIN
  ALTER TABLE dbo.customer_contracts ADD installment_total INT NULL;
END;

IF COL_LENGTH('dbo.customer_contracts', 'outstanding_balance') IS NULL
BEGIN
  ALTER TABLE dbo.customer_contracts ADD outstanding_balance DECIMAL(18, 2) NULL;
END;

IF COL_LENGTH('dbo.customer_contracts', 'overdue_amount') IS NULL
BEGIN
  ALTER TABLE dbo.customer_contracts ADD overdue_amount DECIMAL(18, 2) NULL;
END;

IF COL_LENGTH('dbo.customer_contracts', 'days_past_due') IS NULL
BEGIN
  ALTER TABLE dbo.customer_contracts ADD days_past_due INT NULL;
END;

IF COL_LENGTH('dbo.customer_contracts', 'next_due_date') IS NULL
BEGIN
  ALTER TABLE dbo.customer_contracts ADD next_due_date DATE NULL;
END;

IF COL_LENGTH('dbo.customer_contracts', 'risk_level') IS NULL
BEGIN
  ALTER TABLE dbo.customer_contracts ADD risk_level NVARCHAR(30) NULL;
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'idx_customer_contracts_contract_number'
    AND object_id = OBJECT_ID('dbo.customer_contracts')
)
BEGIN
  CREATE INDEX idx_customer_contracts_contract_number
  ON dbo.customer_contracts(contract_number);
END;

IF OBJECT_ID('dbo.customer_vehicles', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.customer_vehicles (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    customer_profile_id BIGINT NOT NULL,
    contract_id BIGINT NULL,
    registration_no NVARCHAR(50) NOT NULL,
    province NVARCHAR(100) NULL,
    brand NVARCHAR(100) NULL,
    model NVARCHAR(100) NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT DF_customer_vehicles_created_at DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_customer_vehicles_updated_at DEFAULT SYSUTCDATETIME()
  );
END;

IF OBJECT_ID('dbo.customer_payments', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.customer_payments (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    customer_profile_id BIGINT NOT NULL,
    contract_id BIGINT NULL,
    payment_date DATE NOT NULL,
    amount DECIMAL(18, 2) NOT NULL,
    channel NVARCHAR(100) NULL,
    receipt_number NVARCHAR(100) NULL,
    status NVARCHAR(50) NULL,
    remaining_balance DECIMAL(18, 2) NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT DF_customer_payments_created_at DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_customer_payments_updated_at DEFAULT SYSUTCDATETIME()
  );
END;

IF OBJECT_ID('dbo.customer_contact_logs', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.customer_contact_logs (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    customer_profile_id BIGINT NOT NULL,
    contract_id BIGINT NULL,
    contacted_at DATETIME2 NOT NULL,
    contacted_by NVARCHAR(255) NULL,
    channel NVARCHAR(50) NULL,
    result NVARCHAR(100) NULL,
    detail NVARCHAR(1000) NULL,
    promise_to_pay_date DATE NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT DF_customer_contact_logs_created_at DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_customer_contact_logs_updated_at DEFAULT SYSUTCDATETIME()
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_customer_vehicles_registration_no' AND object_id = OBJECT_ID('dbo.customer_vehicles'))
BEGIN
  CREATE INDEX idx_customer_vehicles_registration_no ON dbo.customer_vehicles(registration_no);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_customer_vehicles_customer_profile_id' AND object_id = OBJECT_ID('dbo.customer_vehicles'))
BEGIN
  CREATE INDEX idx_customer_vehicles_customer_profile_id ON dbo.customer_vehicles(customer_profile_id);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_customer_vehicles_contract_id' AND object_id = OBJECT_ID('dbo.customer_vehicles'))
BEGIN
  CREATE INDEX idx_customer_vehicles_contract_id ON dbo.customer_vehicles(contract_id);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_customer_payments_profile_date' AND object_id = OBJECT_ID('dbo.customer_payments'))
BEGIN
  CREATE INDEX idx_customer_payments_profile_date ON dbo.customer_payments(customer_profile_id, payment_date DESC);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_customer_payments_contract_id' AND object_id = OBJECT_ID('dbo.customer_payments'))
BEGIN
  CREATE INDEX idx_customer_payments_contract_id ON dbo.customer_payments(contract_id);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_customer_contact_logs_profile_date' AND object_id = OBJECT_ID('dbo.customer_contact_logs'))
BEGIN
  CREATE INDEX idx_customer_contact_logs_profile_date ON dbo.customer_contact_logs(customer_profile_id, contacted_at DESC);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_customer_contact_logs_contract_id' AND object_id = OBJECT_ID('dbo.customer_contact_logs'))
BEGIN
  CREATE INDEX idx_customer_contact_logs_contract_id ON dbo.customer_contact_logs(contract_id);
END;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_customer_vehicles_customer_profiles')
BEGIN
  ALTER TABLE dbo.customer_vehicles
  ADD CONSTRAINT FK_customer_vehicles_customer_profiles
  FOREIGN KEY (customer_profile_id) REFERENCES dbo.customer_profiles(id)
  ON DELETE CASCADE;
END;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_customer_vehicles_customer_contracts')
BEGIN
  ALTER TABLE dbo.customer_vehicles
  ADD CONSTRAINT FK_customer_vehicles_customer_contracts
  FOREIGN KEY (contract_id) REFERENCES dbo.customer_contracts(id);
END;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_customer_payments_customer_profiles')
BEGIN
  ALTER TABLE dbo.customer_payments
  ADD CONSTRAINT FK_customer_payments_customer_profiles
  FOREIGN KEY (customer_profile_id) REFERENCES dbo.customer_profiles(id)
  ON DELETE CASCADE;
END;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_customer_payments_customer_contracts')
BEGIN
  ALTER TABLE dbo.customer_payments
  ADD CONSTRAINT FK_customer_payments_customer_contracts
  FOREIGN KEY (contract_id) REFERENCES dbo.customer_contracts(id);
END;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_customer_contact_logs_customer_profiles')
BEGIN
  ALTER TABLE dbo.customer_contact_logs
  ADD CONSTRAINT FK_customer_contact_logs_customer_profiles
  FOREIGN KEY (customer_profile_id) REFERENCES dbo.customer_profiles(id)
  ON DELETE CASCADE;
END;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_customer_contact_logs_customer_contracts')
BEGIN
  ALTER TABLE dbo.customer_contact_logs
  ADD CONSTRAINT FK_customer_contact_logs_customer_contracts
  FOREIGN KEY (contract_id) REFERENCES dbo.customer_contracts(id);
END;
