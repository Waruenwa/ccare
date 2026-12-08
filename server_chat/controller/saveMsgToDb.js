const Modelchatuser = require('../model/model');

module.exports.saveMessageToDb = async (data) => {
  try {
    const newMessage = new Modelchatuser(data);
    await newMessage.save();
    return {
      _id: newMessage._id.toString(),
      message: newMessage.message,
      sender: newMessage.sender,
      reciever: newMessage.reciever,
      role: newMessage.role,
      type: newMessage.type,
      status_read: newMessage.status_read,
      id_card: newMessage.id_card,
      status_end: newMessage.status_end,
      status_connect: newMessage.status_connect,
      nameadmin: newMessage.nameadmin,
      createdAt: newMessage.createdAt,
      image: newMessage.image ?? [],
    };
  } catch (error) {
    console.error('Error saving message:', error);
    throw error;
  }
};
