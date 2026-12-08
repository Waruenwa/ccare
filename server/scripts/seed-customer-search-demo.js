const { connectDatabase, disconnectDatabase, getPrisma } = require("../config/db");

function date(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

function dateTime(value) {
  return new Date(value);
}

const customers = [
  {
    customerCode: "CUS-2025-001234",
    citizenId: "1234567890123",
    firstName: "สมชาย",
    lastName: "ใจดี",
    phoneNumber: "0881234567",
    email: "somchai@example.com",
    companyName: "RWAY",
    address: "123/45 หมู่ 3 ต.สุขุมวิท อ.บางเมือง จ.สมุทรปราการ 10270",
    age: 32,
    occupation: "พนักงานบริษัท",
    status: "ACTIVE",
    lineContact: {
      lineUserId: "Udemo-search-somchai",
      displayName: "Somchai JD",
    },
    contracts: [
      {
        contractNumber: "CON-2025-0001",
        productName: "สินเชื่อเงินสด",
        companyName: "RWAY",
        status: "ACTIVE",
        startDate: date("2025-01-15"),
        installmentCurrent: 12,
        installmentTotal: 24,
        outstandingBalance: "10250.00",
        overdueAmount: "0.00",
        daysPastDue: 0,
        nextDueDate: date("2025-06-25"),
        riskLevel: "LOW",
        vehicle: null,
      },
      {
        contractNumber: "CON-2024-0089",
        productName: "สินเชื่อโทรศัพท์",
        companyName: "RWAY",
        status: "ACTIVE",
        startDate: date("2024-11-01"),
        installmentCurrent: 8,
        installmentTotal: 12,
        outstandingBalance: "0.00",
        overdueAmount: "0.00",
        daysPastDue: 0,
        nextDueDate: date("2025-06-25"),
        riskLevel: "LOW",
        vehicle: null,
      },
      {
        contractNumber: "CON-2024-0065",
        productName: "บัตรกดเงินสด",
        companyName: "RWAY",
        status: "OVERDUE",
        startDate: date("2024-08-20"),
        installmentCurrent: 5,
        installmentTotal: 12,
        outstandingBalance: "15500.00",
        overdueAmount: "2500.00",
        daysPastDue: 45,
        nextDueDate: date("2025-05-25"),
        riskLevel: "HIGH",
        vehicle: {
          registrationNo: "กข-1234",
          province: "กรุงเทพมหานคร",
          brand: "Honda",
          model: "City",
        },
      },
    ],
    guarantors: [
      {
        fullName: "สาววิไล ใจดี",
        citizenId: "3123456789012",
        phoneNumber: "0899876543",
        relationship: "มารดา",
        age: 58,
        address: "45/6 หมู่ 1 ต.บางเมือง อ.เมืองสมุทรปราการ จ.สมุทรปราการ 10270",
        companyName: "ค้าขาย",
      },
      {
        fullName: "ธนพล ใจดี",
        citizenId: "1987654321098",
        phoneNumber: "0611237890",
        relationship: "น้องชาย",
        age: 28,
        address: "99/99 หมู่ 2 ถ.บางเมือง จ.สมุทรปราการ",
        companyName: "พนักงานบริษัท",
      },
    ],
    payments: [
      ["2025-05-15", "2500.00", "โอนธนาคาร", "TRX250515001", "PAID", "25750.00"],
      ["2025-04-15", "2500.00", "โอนธนาคาร", "TRX250415002", "PAID", "28250.00"],
      ["2025-03-15", "0.00", "-", "-", "OVERDUE", "30750.00"],
      ["2025-02-15", "2500.00", "จ่ายที่สาขา", "RC250215003", "PAID", "30750.00"],
    ],
    contactLogs: [
      ["2025-05-20T14:30:00.000+07:00", "Agent A", "โทรศัพท์", "PROMISED", "ลูกค้ารับสาย แจ้งจะชำระวันที่ 25/05/2025", "2025-05-25"],
      ["2025-05-18T10:15:00.000+07:00", "System", "SMS", "SENT", "แจ้งเตือนค้างชำระ", null],
      ["2025-05-15T09:00:00.000+07:00", "Agent B", "โทรศัพท์", "NO_ANSWER", "โทรไม่ติด", null],
      ["2025-05-10T16:45:00.000+07:00", "Agent B", "LINE", "SPOKE", "ลูกค้าขอเลื่อนชำระ", null],
    ],
  },
  {
    customerCode: "CUS-2025-001235",
    citizenId: "9876543210987",
    firstName: "มณีรัตน์",
    lastName: "ศรีสุข",
    phoneNumber: "0812345678",
    email: "maneerat@example.com",
    companyName: "RW Leasing",
    address: "88/12 ถ.รัชดา แขวงดินแดง เขตดินแดง กรุงเทพฯ 10400",
    age: 41,
    occupation: "เจ้าของกิจการ",
    status: "ACTIVE",
    lineContact: {
      lineUserId: "Udemo-search-maneerat",
      displayName: "Maneerat S.",
    },
    contracts: [
      {
        contractNumber: "CON-2025-0108",
        productName: "สินเชื่อรถยนต์",
        companyName: "RW Leasing",
        status: "ACTIVE",
        startDate: date("2025-02-01"),
        installmentCurrent: 4,
        installmentTotal: 36,
        outstandingBalance: "385000.00",
        overdueAmount: "0.00",
        daysPastDue: 0,
        nextDueDate: date("2025-06-30"),
        riskLevel: "LOW",
        vehicle: {
          registrationNo: "ขค-7788",
          province: "กรุงเทพมหานคร",
          brand: "Toyota",
          model: "Yaris Ativ",
        },
      },
      {
        contractNumber: "CON-2023-0777",
        productName: "สินเชื่อส่วนบุคคล",
        companyName: "RWAY",
        status: "ACTIVE",
        startDate: date("2023-09-10"),
        installmentCurrent: 20,
        installmentTotal: 24,
        outstandingBalance: "18750.00",
        overdueAmount: "1200.00",
        daysPastDue: 12,
        nextDueDate: date("2025-06-18"),
        riskLevel: "MEDIUM",
        vehicle: null,
      },
    ],
    guarantors: [
      {
        fullName: "อนันต์ ศรีสุข",
        citizenId: "1456789012345",
        phoneNumber: "0862223344",
        relationship: "สามี",
        age: 43,
        address: "88/12 ถ.รัชดา แขวงดินแดง เขตดินแดง กรุงเทพฯ 10400",
        companyName: "เจ้าของกิจการ",
      },
    ],
    payments: [
      ["2025-05-30", "12500.00", "Mobile Banking", "MB250530044", "PAID", "385000.00"],
      ["2025-04-30", "12500.00", "Mobile Banking", "MB250430038", "PAID", "397500.00"],
      ["2025-03-30", "12500.00", "โอนธนาคาร", "TRX250330777", "PAID", "410000.00"],
    ],
    contactLogs: [
      ["2025-05-22T11:00:00.000+07:00", "Agent C", "โทรศัพท์", "SPOKE", "สอบถามยอดคงเหลือและวันครบกำหนด", null],
      ["2025-05-19T15:20:00.000+07:00", "System", "SMS", "SENT", "ส่งแจ้งเตือนกำหนดชำระ", null],
    ],
  },
  {
    customerCode: "CUS-2025-001236",
    citizenId: "1390100000369",
    firstName: "รจนา",
    lastName: "หวานแก้ว",
    phoneNumber: "0828211055",
    email: "rojana@example.com",
    companyName: "CFAM",
    address: "77/9 ถ.พระราม 9 แขวงห้วยขวาง เขตห้วยขวาง กรุงเทพฯ 10310",
    age: 36,
    occupation: "พนักงานเอกชน",
    status: "ACTIVE",
    lineContact: {
      lineUserId: "Udemo-search-rojana",
      displayName: "Rojana W.",
    },
    contracts: [
      {
        contractNumber: "00077359710",
        productName: "DigiPL",
        companyName: "CFAM",
        status: "ACTIVE",
        startDate: date("2025-04-05"),
        installmentCurrent: 2,
        installmentTotal: 12,
        outstandingBalance: "48200.00",
        overdueAmount: "0.00",
        daysPastDue: 0,
        nextDueDate: date("2025-06-05"),
        riskLevel: "LOW",
        vehicle: {
          registrationNo: "7กฮ-4321",
          province: "กรุงเทพมหานคร",
          brand: "Nissan",
          model: "Almera",
        },
      },
    ],
    guarantors: [
      {
        fullName: "มนตรี หวานแก้ว",
        citizenId: "1101700123456",
        phoneNumber: "0892221111",
        relationship: "บิดา",
        age: 61,
        address: "77/9 ถ.พระราม 9 แขวงห้วยขวาง เขตห้วยขวาง กรุงเทพฯ 10310",
        companyName: "เกษียณ",
      },
    ],
    payments: [
      ["2025-05-05", "4300.00", "KLINE", "TRX250505888", "PAID", "48200.00"],
      ["2025-04-05", "4300.00", "KLINE", "TRX250405887", "PAID", "52500.00"],
    ],
    contactLogs: [
      ["2025-05-24T09:20:00.000+07:00", "O187", "โทรศัพท์", "SPOKE", "ลูกค้าสอบถามยอดชำระงวดถัดไป", null],
    ],
  },
];

async function seedCustomer(tx, input) {
  const customer = await tx.customerProfile.upsert({
    where: { citizenId: input.citizenId },
    update: {
      customerCode: input.customerCode,
      firstName: input.firstName,
      lastName: input.lastName,
      phoneNumber: input.phoneNumber,
      email: input.email,
      companyName: input.companyName,
      address: input.address,
      age: input.age,
      occupation: input.occupation,
      status: input.status,
    },
    create: {
      customerCode: input.customerCode,
      citizenId: input.citizenId,
      firstName: input.firstName,
      lastName: input.lastName,
      phoneNumber: input.phoneNumber,
      email: input.email,
      companyName: input.companyName,
      address: input.address,
      age: input.age,
      occupation: input.occupation,
      status: input.status,
    },
  });

  await tx.customerVehicle.deleteMany({ where: { customerProfileId: customer.id } });
  await tx.customerPayment.deleteMany({ where: { customerProfileId: customer.id } });
  await tx.customerContactLog.deleteMany({ where: { customerProfileId: customer.id } });
  await tx.customerGuarantor.deleteMany({ where: { customerProfileId: customer.id } });

  const contractsByNumber = new Map();

  for (const contractInput of input.contracts) {
    const contract = await tx.customerContract.upsert({
      where: {
        customerProfileId_contractNumber: {
          customerProfileId: customer.id,
          contractNumber: contractInput.contractNumber,
        },
      },
      update: {
        productName: contractInput.productName,
        companyName: contractInput.companyName,
        status: contractInput.status,
        startDate: contractInput.startDate,
        installmentCurrent: contractInput.installmentCurrent,
        installmentTotal: contractInput.installmentTotal,
        outstandingBalance: contractInput.outstandingBalance,
        overdueAmount: contractInput.overdueAmount,
        daysPastDue: contractInput.daysPastDue,
        nextDueDate: contractInput.nextDueDate,
        riskLevel: contractInput.riskLevel,
      },
      create: {
        customerProfileId: customer.id,
        contractNumber: contractInput.contractNumber,
        productName: contractInput.productName,
        companyName: contractInput.companyName,
        status: contractInput.status,
        startDate: contractInput.startDate,
        installmentCurrent: contractInput.installmentCurrent,
        installmentTotal: contractInput.installmentTotal,
        outstandingBalance: contractInput.outstandingBalance,
        overdueAmount: contractInput.overdueAmount,
        daysPastDue: contractInput.daysPastDue,
        nextDueDate: contractInput.nextDueDate,
        riskLevel: contractInput.riskLevel,
      },
    });

    contractsByNumber.set(contract.contractNumber, contract);

    if (contractInput.vehicle) {
      await tx.customerVehicle.create({
        data: {
          customerProfileId: customer.id,
          contractId: contract.id,
          ...contractInput.vehicle,
        },
      });
    }
  }

  const primaryContract = contractsByNumber.get(input.contracts[0].contractNumber);

  await tx.customerGuarantor.createMany({
    data: input.guarantors.map((guarantor) => ({
      customerProfileId: customer.id,
      contractId: primaryContract?.id || null,
      ...guarantor,
    })),
  });

  await tx.customerPayment.createMany({
    data: input.payments.map(([paymentDate, amount, channel, receiptNumber, status, remainingBalance]) => ({
      customerProfileId: customer.id,
      contractId: primaryContract?.id || null,
      paymentDate: date(paymentDate),
      amount,
      channel,
      receiptNumber,
      status,
      remainingBalance,
    })),
  });

  await tx.customerContactLog.createMany({
    data: input.contactLogs.map(([contactedAt, contactedBy, channel, result, detail, promiseToPayDate]) => ({
      customerProfileId: customer.id,
      contractId: primaryContract?.id || null,
      contactedAt: dateTime(contactedAt),
      contactedBy,
      channel,
      result,
      detail,
      promiseToPayDate: promiseToPayDate ? date(promiseToPayDate) : null,
    })),
  });

  await tx.lineContact.upsert({
    where: { lineUserId: input.lineContact.lineUserId },
    update: {
      customerProfileId: customer.id,
      displayName: input.lineContact.displayName,
      isVerified: true,
      citizenIdLast4: input.citizenId.slice(-4),
      phoneLast4: input.phoneNumber.slice(-4),
      verifiedAt: new Date(),
    },
    create: {
      lineUserId: input.lineContact.lineUserId,
      customerProfileId: customer.id,
      displayName: input.lineContact.displayName,
      isVerified: true,
      citizenIdLast4: input.citizenId.slice(-4),
      phoneLast4: input.phoneNumber.slice(-4),
      verifiedAt: new Date(),
    },
  });

  return customer;
}

async function main() {
  await connectDatabase();
  const prisma = getPrisma();

  const seeded = await prisma.$transaction(async (tx) => {
    const results = [];

    for (const customer of customers) {
      results.push(await seedCustomer(tx, customer));
    }

    return results;
  });

  console.log(
    `Seeded ${seeded.length} customer search demo profiles: ${seeded
      .map((customer) => customer.customerCode)
      .join(", ")}`
  );
}

main()
  .catch((error) => {
    console.error("Failed to seed customer search demo data", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
