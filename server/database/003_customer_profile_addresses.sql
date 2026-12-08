IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'address'
      AND object_id = OBJECT_ID('dbo.customer_profiles')
)
BEGIN
    ALTER TABLE dbo.customer_profiles ADD address NVARCHAR(MAX) NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'age'
      AND object_id = OBJECT_ID('dbo.customer_guarantors')
)
BEGIN
    ALTER TABLE dbo.customer_guarantors ADD age INT NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE name = 'address'
      AND object_id = OBJECT_ID('dbo.customer_guarantors')
)
BEGIN
    ALTER TABLE dbo.customer_guarantors ADD address NVARCHAR(MAX) NULL;
END;
