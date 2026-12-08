const { getPrisma } = require("../config/db");

function serializeCustomerProfile(customerProfile) {
  if (!customerProfile) {
    return null;
  }

  return {
    id: customerProfile.id.toString(),
    firstName: customerProfile.firstName,
    lastName: customerProfile.lastName,
    fullName: `${customerProfile.firstName} ${customerProfile.lastName}`,
    email: customerProfile.email,
  };
}

async function findCustomerProfileByCitizenId(citizenId) {
  const prisma = getPrisma();

  const customerProfile = await prisma.customerProfile.findFirst({
    where: {
      citizenId,
    },
  });

  return serializeCustomerProfile(customerProfile);
}

module.exports = {
  findCustomerProfileByCitizenId,
};
