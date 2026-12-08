IF COL_LENGTH('employee_schedules', 'start_time') IS NULL
BEGIN
  ALTER TABLE employee_schedules ADD start_time NVARCHAR(5) NULL;
END;

IF COL_LENGTH('employee_schedules', 'end_time') IS NULL
BEGIN
  ALTER TABLE employee_schedules ADD end_time NVARCHAR(5) NULL;
END;

IF COL_LENGTH('employee_schedules', 'note') IS NULL
BEGIN
  ALTER TABLE employee_schedules ADD note NVARCHAR(1000) NULL;
END;

IF COL_LENGTH('employee_schedules', 'replacement_for_schedule_id') IS NULL
BEGIN
  ALTER TABLE employee_schedules ADD replacement_for_schedule_id BIGINT NULL;
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'idx_employee_schedules_replacement_for'
    AND object_id = OBJECT_ID('employee_schedules')
)
BEGIN
  CREATE INDEX idx_employee_schedules_replacement_for
    ON employee_schedules(replacement_for_schedule_id);
END;

IF OBJECT_ID('schedule_weeks', 'U') IS NULL
BEGIN
  CREATE TABLE schedule_weeks (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    week_start_date DATE NOT NULL,
    status NVARCHAR(20) NOT NULL CONSTRAINT DF_schedule_weeks_status DEFAULT 'DRAFT',
    approved_by NVARCHAR(100) NULL,
    approved_at DATETIME2 NULL,
    locked_by NVARCHAR(100) NULL,
    locked_at DATETIME2 NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT DF_schedule_weeks_created_at DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_schedule_weeks_updated_at DEFAULT SYSUTCDATETIME()
  );

  CREATE UNIQUE INDEX UQ_schedule_weeks_week_start_date
    ON schedule_weeks(week_start_date);
END;
