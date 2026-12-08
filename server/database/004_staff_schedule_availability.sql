IF OBJECT_ID('dbo.shift_templates', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.shift_templates (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        code NVARCHAR(50) NOT NULL,
        name NVARCHAR(100) NOT NULL,
        start_time NVARCHAR(5) NULL,
        end_time NVARCHAR(5) NULL,
        color NVARCHAR(30) NOT NULL,
        can_receive_work BIT NOT NULL CONSTRAINT DF_shift_templates_can_receive_work DEFAULT 0,
        is_active BIT NOT NULL CONSTRAINT DF_shift_templates_is_active DEFAULT 1,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_shift_templates_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_shift_templates_updated_at DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'shift_templates_code_key'
      AND object_id = OBJECT_ID('dbo.shift_templates')
)
BEGIN
    CREATE UNIQUE INDEX shift_templates_code_key ON dbo.shift_templates(code);
END;

IF OBJECT_ID('dbo.employee_schedules', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.employee_schedules (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        employee_identifier NVARCHAR(100) NOT NULL,
        shift_template_id BIGINT NOT NULL,
        schedule_date DATE NOT NULL,
        created_by NVARCHAR(100) NOT NULL,
        updated_by NVARCHAR(100) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_employee_schedules_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_employee_schedules_updated_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_employee_schedules_shift_templates
            FOREIGN KEY (shift_template_id) REFERENCES dbo.shift_templates(id)
    );
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'UQ_employee_schedules_employee_date'
      AND object_id = OBJECT_ID('dbo.employee_schedules')
)
BEGIN
    CREATE UNIQUE INDEX UQ_employee_schedules_employee_date
    ON dbo.employee_schedules(employee_identifier, schedule_date);
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'idx_employee_schedules_employee'
      AND object_id = OBJECT_ID('dbo.employee_schedules')
)
BEGIN
    CREATE INDEX idx_employee_schedules_employee
    ON dbo.employee_schedules(employee_identifier);
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'idx_employee_schedules_date'
      AND object_id = OBJECT_ID('dbo.employee_schedules')
)
BEGIN
    CREATE INDEX idx_employee_schedules_date
    ON dbo.employee_schedules(schedule_date);
END;

IF OBJECT_ID('dbo.employee_availability', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.employee_availability (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        employee_identifier NVARCHAR(100) NOT NULL,
        status NVARCHAR(20) NOT NULL,
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_employee_availability_updated_at DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'employee_availability_employee_identifier_key'
      AND object_id = OBJECT_ID('dbo.employee_availability')
)
BEGIN
    CREATE UNIQUE INDEX employee_availability_employee_identifier_key
    ON dbo.employee_availability(employee_identifier);
END;

MERGE dbo.shift_templates AS target
USING (
    VALUES
        ('NORMAL', 'Normal Shift', '08:30', '17:30', 'blue', 1),
        ('OT', 'OT Shift', '17:30', '20:00', 'purple', 1),
        ('WEEKEND', 'Weekend Shift', '08:30', '17:30', 'teal', 1),
        ('OFF', 'Day Off', NULL, NULL, 'gray', 0),
        ('SICK_LEAVE', 'Sick Leave', NULL, NULL, 'orange', 0),
        ('PERSONAL_LEAVE', 'Personal Leave', NULL, NULL, 'yellow', 0),
        ('VACATION', 'Vacation', NULL, NULL, 'green', 0)
) AS source (code, name, start_time, end_time, color, can_receive_work)
ON target.code = source.code
WHEN MATCHED THEN
    UPDATE SET
        name = source.name,
        start_time = source.start_time,
        end_time = source.end_time,
        color = source.color,
        can_receive_work = source.can_receive_work,
        is_active = 1,
        updated_at = SYSUTCDATETIME()
WHEN NOT MATCHED THEN
    INSERT (code, name, start_time, end_time, color, can_receive_work, is_active)
    VALUES (source.code, source.name, source.start_time, source.end_time, source.color, source.can_receive_work, 1);
